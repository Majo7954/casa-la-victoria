
-- ============================================================
-- CASA LA VICTORIA
-- MIGRACIÓN 008: INTEGRIDAD Y PROTECCIÓN DE EXISTENCIAS
-- Objetivo 4.4
-- ============================================================

BEGIN;


-- ============================================================
-- 1. PROTECCIÓN DE REGISTROS HISTÓRICOS
-- ============================================================

CREATE OR REPLACE FUNCTION
    public.fn_proteger_registro_historico()

RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''

AS $function$
BEGIN

    RAISE EXCEPTION
        'Los registros históricos de % no pueden modificarse ni eliminarse.',
        TG_TABLE_NAME
        USING ERRCODE = '23514';

    RETURN NULL;

END;
$function$;


-- Proteger recepciones confirmadas.

CREATE TRIGGER trg_proteger_recepcion

BEFORE UPDATE OR DELETE
ON public.recepciones

FOR EACH ROW

EXECUTE FUNCTION
    public.fn_proteger_registro_historico();


-- Proteger información económica de adquisición.

CREATE TRIGGER trg_proteger_detalle_recepcion

BEFORE UPDATE OR DELETE
ON public.detalles_recepcion

FOR EACH ROW

EXECUTE FUNCTION
    public.fn_proteger_registro_historico();


-- Proteger movimientos de existencias.

CREATE TRIGGER trg_proteger_movimiento_existencias

BEFORE UPDATE OR DELETE
ON public.movimientos_existencias

FOR EACH ROW

EXECUTE FUNCTION
    public.fn_proteger_registro_historico();


-- Proteger ajustes confirmados.

CREATE TRIGGER trg_proteger_ajuste_existencias

BEFORE UPDATE OR DELETE
ON public.ajustes_existencias

FOR EACH ROW

EXECUTE FUNCTION
    public.fn_proteger_registro_historico();


-- Proteger descartes confirmados.

CREATE TRIGGER trg_proteger_descarte

BEFORE UPDATE OR DELETE
ON public.descartes

FOR EACH ROW

EXECUTE FUNCTION
    public.fn_proteger_registro_historico();


-- Conservar los motivos utilizados en descartes.

CREATE TRIGGER trg_proteger_motivo_descarte

BEFORE UPDATE OR DELETE
ON public.motivos_descarte

FOR EACH ROW

EXECUTE FUNCTION
    public.fn_proteger_registro_historico();


-- ============================================================
-- 2. PROTECCIÓN DE LOS DATOS ORIGINALES DEL ROLLO
-- ============================================================

CREATE OR REPLACE FUNCTION
    public.fn_proteger_datos_rollo()

RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''

AS $function$
BEGIN

    IF TG_OP = 'DELETE' THEN

        RAISE EXCEPTION
            'Los rollos no pueden eliminarse físicamente.'
            USING ERRCODE = '23514';

    END IF;


    IF NEW.id_rollo IS DISTINCT FROM OLD.id_rollo

       OR NEW.id_detalle_recepcion IS DISTINCT FROM
          OLD.id_detalle_recepcion

       OR NEW.id_sucursal IS DISTINCT FROM
          OLD.id_sucursal

       OR NEW.id_tela IS DISTINCT FROM
          OLD.id_tela

       OR NEW.referencia_proveedor IS DISTINCT FROM
          OLD.referencia_proveedor

       OR NEW.metros_iniciales IS DISTINCT FROM
          OLD.metros_iniciales THEN

        RAISE EXCEPTION
            'Los datos originales del rollo no pueden modificarse.'
            USING ERRCODE = '23514';

    END IF;


    -- El código del rollo es una columna generada.
    -- No es necesario modificarlo ni compararlo
    -- dentro de un trigger BEFORE UPDATE.

    RETURN NEW;

END;
$function$;


CREATE TRIGGER trg_proteger_datos_rollo

BEFORE UPDATE OR DELETE
ON public.rollos

FOR EACH ROW

EXECUTE FUNCTION
    public.fn_proteger_datos_rollo();


-- ============================================================
-- 3. VALIDAR ENTIDADES ACTIVAS EN UNA RECEPCIÓN
-- ============================================================

CREATE OR REPLACE FUNCTION
    public.fn_validar_entidades_recepcion()

RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''

AS $function$

DECLARE

    v_proveedor_activo boolean;
    v_sucursal_activa boolean;
    v_usuario_activo boolean;

BEGIN

    -- Validar al usuario responsable.

    SELECT u.activo

    INTO v_usuario_activo

    FROM public.usuarios AS u

    WHERE u.id_usuario = NEW.id_usuario

    FOR SHARE;


    IF v_usuario_activo IS DISTINCT FROM true THEN

        RAISE EXCEPTION
            'El usuario responsable no existe o está inactivo.'
            USING ERRCODE = '23514';

    END IF;


    -- Validar al proveedor.

    SELECT p.activo

    INTO v_proveedor_activo

    FROM public.proveedores AS p

    WHERE p.id_proveedor = NEW.id_proveedor

    FOR SHARE;


    IF v_proveedor_activo IS DISTINCT FROM true THEN

        RAISE EXCEPTION
            'El proveedor no existe o está inactivo.'
            USING ERRCODE = '23514';

    END IF;


    -- Validar la sucursal.

    SELECT s.activo

    INTO v_sucursal_activa

    FROM public.sucursales AS s

    WHERE s.id_sucursal = NEW.id_sucursal

    FOR SHARE;


    IF v_sucursal_activa IS DISTINCT FROM true THEN

        RAISE EXCEPTION
            'La sucursal no existe o está inactiva.'
            USING ERRCODE = '23514';

    END IF;


    RETURN NEW;

END;
$function$;


CREATE TRIGGER trg_validar_entidades_recepcion

BEFORE INSERT
ON public.recepciones

FOR EACH ROW

EXECUTE FUNCTION
    public.fn_validar_entidades_recepcion();


-- ============================================================
-- 4. VALIDACIÓN DE EXISTENCIAS DEL ROLLO
-- ============================================================

CREATE OR REPLACE FUNCTION
    public.fn_validar_existencias_rollo()

RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''

AS $function$

DECLARE

    v_tela_activa boolean;
    v_sucursal_activa boolean;
    v_asociacion_activa boolean;

BEGIN

    -- El saldo inicial debe coincidir
    -- con el metraje recibido.

    IF TG_OP = 'INSERT' THEN

        IF NEW.metros_disponibles IS DISTINCT FROM
           NEW.metros_iniciales THEN

            RAISE EXCEPTION
                'El saldo inicial debe coincidir con el metraje inicial del rollo.'
                USING ERRCODE = '23514';

        END IF;

    ELSIF TG_OP = 'UPDATE' THEN

        -- Si el saldo no cambia, no se requieren
        -- nuevamente las validaciones de existencias.

        IF NEW.metros_disponibles IS NOT DISTINCT FROM
           OLD.metros_disponibles THEN

            RETURN NEW;

        END IF;

    END IF;


    -- Validar y bloquear la tela.

    SELECT t.activo

    INTO v_tela_activa

    FROM public.telas AS t

    WHERE t.id_tela = NEW.id_tela

    FOR SHARE;


    IF v_tela_activa IS DISTINCT FROM true THEN

        RAISE EXCEPTION
            'La tela no existe o está inactiva.'
            USING ERRCODE = '23514';

    END IF;


    -- Validar y bloquear la sucursal.

    SELECT s.activo

    INTO v_sucursal_activa

    FROM public.sucursales AS s

    WHERE s.id_sucursal = NEW.id_sucursal

    FOR SHARE;


    IF v_sucursal_activa IS DISTINCT FROM true THEN

        RAISE EXCEPTION
            'La sucursal no existe o está inactiva.'
            USING ERRCODE = '23514';

    END IF;


    -- Validar y bloquear la asociación.

    SELECT e.activo

    INTO v_asociacion_activa

    FROM public.existencias_sucursal AS e

    WHERE e.id_sucursal = NEW.id_sucursal

      AND e.id_tela = NEW.id_tela

    FOR SHARE;


    IF v_asociacion_activa IS DISTINCT FROM true THEN

        RAISE EXCEPTION
            'La asociación entre tela y sucursal no existe o está inactiva.'
            USING ERRCODE = '23514';

    END IF;


    RETURN NEW;

END;
$function$;


CREATE TRIGGER trg_validar_existencias_rollo

BEFORE INSERT
OR UPDATE OF metros_disponibles

ON public.rollos

FOR EACH ROW

EXECUTE FUNCTION
    public.fn_validar_existencias_rollo();


-- ============================================================
-- 5. IMPEDIR DESACTIVACIÓN DE SUCURSALES CON STOCK
-- ============================================================

CREATE OR REPLACE FUNCTION
    public.fn_validar_stock_desactivacion_sucursal()

RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''

AS $function$
BEGIN

    IF OLD.activo = true
       AND NEW.activo = false THEN

        IF EXISTS (

            SELECT 1

            FROM public.rollos AS r

            WHERE r.id_sucursal = OLD.id_sucursal

              AND r.metros_disponibles > 0

        ) THEN

            RAISE EXCEPTION
                'La sucursal tiene existencias disponibles.'
                USING ERRCODE = '23514';

        END IF;

    END IF;


    RETURN NEW;

END;
$function$;


CREATE TRIGGER trg_validar_stock_desactivacion_sucursal

BEFORE UPDATE OF activo
ON public.sucursales

FOR EACH ROW

EXECUTE FUNCTION
    public.fn_validar_stock_desactivacion_sucursal();


-- ============================================================
-- 6. IMPEDIR DESACTIVACIÓN DE TELAS CON STOCK
-- ============================================================

CREATE OR REPLACE FUNCTION
    public.fn_validar_desactivacion_tela()

RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''

AS $function$
BEGIN

    IF OLD.activo = true
       AND NEW.activo = false THEN

        IF EXISTS (

            SELECT 1

            FROM public.rollos AS r

            WHERE r.id_tela = OLD.id_tela

              AND r.metros_disponibles > 0

        ) THEN

            RAISE EXCEPTION
                'La tela tiene existencias disponibles en una o más sucursales.'
                USING ERRCODE = '23514';

        END IF;

    END IF;


    RETURN NEW;

END;
$function$;


CREATE TRIGGER trg_validar_desactivacion_tela

BEFORE UPDATE OF activo
ON public.telas

FOR EACH ROW

EXECUTE FUNCTION
    public.fn_validar_desactivacion_tela();


-- ============================================================
-- 7. IMPEDIR DESACTIVACIÓN DE ASOCIACIONES CON STOCK
-- ============================================================

CREATE OR REPLACE FUNCTION
    public.fn_validar_desactivacion_existencia_sucursal()

RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''

AS $function$
BEGIN

    IF OLD.activo = true
       AND NEW.activo = false THEN

        IF EXISTS (

            SELECT 1

            FROM public.rollos AS r

            WHERE r.id_sucursal = OLD.id_sucursal

              AND r.id_tela = OLD.id_tela

              AND r.metros_disponibles > 0

        ) THEN

            RAISE EXCEPTION
                'No se puede desactivar una asociación con existencias disponibles.'
                USING ERRCODE = '23514';

        END IF;

    END IF;


    RETURN NEW;

END;
$function$;


CREATE TRIGGER trg_validar_desactivacion_existencia_sucursal

BEFORE UPDATE OF activo
ON public.existencias_sucursal

FOR EACH ROW

EXECUTE FUNCTION
    public.fn_validar_desactivacion_existencia_sucursal();


-- ============================================================
-- 8. ÍNDICE COMPLEMENTARIO PARA VALIDACIONES DE STOCK
-- ============================================================

-- Facilitar la comprobación de existencias positivas
-- de una tela en cualquier sucursal.

CREATE INDEX idx_rollos_tela_disponibles

ON public.rollos (id_tela)

WHERE metros_disponibles > 0;


-- ============================================================
-- 9. RESTRINGIR EJECUCIÓN DE FUNCIONES INTERNAS
-- ============================================================

REVOKE EXECUTE

ON FUNCTION

    public.fn_proteger_registro_historico(),

    public.fn_proteger_datos_rollo(),

    public.fn_validar_entidades_recepcion(),

    public.fn_validar_existencias_rollo(),

    public.fn_validar_stock_desactivacion_sucursal(),

    public.fn_validar_desactivacion_tela(),

    public.fn_validar_desactivacion_existencia_sucursal()

FROM PUBLIC, anon, authenticated;


GRANT EXECUTE

ON FUNCTION

    public.fn_proteger_registro_historico(),

    public.fn_proteger_datos_rollo(),

    public.fn_validar_entidades_recepcion(),

    public.fn_validar_existencias_rollo(),

    public.fn_validar_stock_desactivacion_sucursal(),

    public.fn_validar_desactivacion_tela(),

    public.fn_validar_desactivacion_existencia_sucursal()

TO service_role;


-- ============================================================
-- 10. CONSERVAR PRIVILEGIOS DE SOLO LECTURA
-- ============================================================

-- Las operaciones de escritura todavía no se habilitan.
-- Se incorporarán mediante las funciones transaccionales
-- de la migración 009.

REVOKE INSERT, UPDATE, DELETE, TRUNCATE

ON TABLE

    public.recepciones,

    public.detalles_recepcion,

    public.rollos,

    public.movimientos_existencias,

    public.ajustes_existencias,

    public.descartes,

    public.motivos_descarte

FROM service_role;


COMMIT;

-- ============================================================
-- FIN DE LA MIGRACIÓN 008
-- ============================================================
