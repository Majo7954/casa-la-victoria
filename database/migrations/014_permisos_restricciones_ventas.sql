
-- ============================================================
-- CASA LA VICTORIA
-- MIGRACION 014: PERMISOS Y RESTRICCIONES DE CAJA Y VENTAS
-- ============================================================

BEGIN;

-- ============================================================
-- 1. REGISTRAR PERMISOS DE CAJA
-- ============================================================

INSERT INTO public.permisos (codigo, descripcion)
VALUES
    (
        'CAJAS_ABRIR',
        'Registrar la apertura de caja'
    ),
    (
        'CAJAS_CONSULTAR_ESTADO',
        'Consultar el estado actual de caja'
    ),
    (
        'CAJAS_CONSULTAR_RESUMEN',
        'Consultar los importes acumulados de caja'
    ),
    (
        'CAJAS_CERRAR',
        'Registrar el cierre de caja'
    ),
    (
        'CAJAS_CONSULTAR_HISTORIAL',
        'Consultar el historial y detalle de cajas'
    )
ON CONFLICT (codigo) DO NOTHING;


-- ============================================================
-- 2. ASIGNAR PERMISOS AL ADMINISTRADOR Y ENCARGADO
-- ============================================================

INSERT INTO public.roles_permisos (
    id_rol,
    id_permiso
)
SELECT
    r.id_rol,
    p.id_permiso
FROM public.roles r
CROSS JOIN public.permisos p
WHERE r.codigo IN (
    'ADMINISTRADOR',
    'ENCARGADO'
)
AND p.codigo IN (
    'CAJAS_ABRIR',
    'CAJAS_CONSULTAR_ESTADO',
    'CAJAS_CONSULTAR_RESUMEN',
    'CAJAS_CERRAR',
    'CAJAS_CONSULTAR_HISTORIAL'
)
ON CONFLICT (id_rol, id_permiso) DO NOTHING;


-- ============================================================
-- 3. ASIGNAR CONSULTA DE ESTADO AL VENDEDOR
-- ============================================================

INSERT INTO public.roles_permisos (
    id_rol,
    id_permiso
)
SELECT
    r.id_rol,
    p.id_permiso
FROM public.roles r
CROSS JOIN public.permisos p
WHERE r.codigo = 'VENDEDOR'
  AND p.codigo = 'CAJAS_CONSULTAR_ESTADO'
ON CONFLICT (id_rol, id_permiso) DO NOTHING;


-- ============================================================
-- 4. RETIRAR CONSULTA DE VENTAS PROPIAS
-- ============================================================

DELETE FROM public.roles_permisos
WHERE id_permiso IN (
    SELECT id_permiso
    FROM public.permisos
    WHERE codigo = 'VENTAS_CONSULTAR_PROPIAS'
);

DELETE FROM public.permisos
WHERE codigo = 'VENTAS_CONSULTAR_PROPIAS';


-- ============================================================
-- 5. AMPLIAR TIPOS DE MOVIMIENTOS DE EXISTENCIAS
-- ============================================================

ALTER TABLE public.movimientos_existencias

DROP CONSTRAINT chk_movimiento_tipo,

DROP CONSTRAINT chk_movimiento_signo;


ALTER TABLE public.movimientos_existencias

ADD CONSTRAINT chk_movimiento_tipo
CHECK (
    tipo_movimiento IN (
        'RECEPCION',
        'AJUSTE_POSITIVO',
        'AJUSTE_NEGATIVO',
        'DESCARTE',
        'VENTA'
    )
),

ADD CONSTRAINT chk_movimiento_signo
CHECK (
    (
        tipo_movimiento = 'RECEPCION'
        AND saldo_anterior = 0
        AND variacion_metros > 0
    )
    OR
    (
        tipo_movimiento = 'AJUSTE_POSITIVO'
        AND variacion_metros > 0
    )
    OR
    (
        tipo_movimiento IN (
            'AJUSTE_NEGATIVO',
            'DESCARTE',
            'VENTA'
        )
        AND variacion_metros < 0
    )
);


-- ============================================================
-- 6. ACTUALIZAR VALIDACION DEL USUARIO RESPONSABLE
-- ============================================================

CREATE OR REPLACE FUNCTION public.clv_validar_responsable(
    p_id_usuario uuid,
    p_id_sucursal integer,
    p_permiso text
)
RETURNS void
LANGUAGE plpgsql
SET search_path TO ''
AS $function$

DECLARE

    v_usuario_activo boolean;
    v_id_rol smallint;
    v_codigo_rol varchar;
    v_id_sucursal_usuario integer;

BEGIN

    -- Mantener aislamiento de operaciones transaccionales.

    IF current_setting('transaction_isolation')
        <> 'read committed'
    THEN

        RAISE EXCEPTION
            'La operación requiere aislamiento READ COMMITTED.'
            USING ERRCODE = '0A000';

    END IF;


    -- Validar parametros.

    IF p_id_usuario IS NULL
       OR p_id_sucursal IS NULL
       OR p_id_sucursal <= 0
       OR p_permiso IS NULL
       OR btrim(p_permiso) = ''
    THEN

        RAISE EXCEPTION
            'Usuario, sucursal o permiso inválidos.'
            USING ERRCODE = '22023';

    END IF;


    -- Obtener usuario, rol y sucursal.

    SELECT
        u.activo,
        u.id_rol,
        r.codigo,
        u.id_sucursal

    INTO
        v_usuario_activo,
        v_id_rol,
        v_codigo_rol,
        v_id_sucursal_usuario

    FROM public.usuarios AS u

    JOIN public.roles AS r
      ON r.id_rol = u.id_rol

    WHERE u.id_usuario = p_id_usuario

    FOR SHARE OF u;


    IF NOT FOUND
       OR v_usuario_activo IS DISTINCT FROM true
    THEN

        RAISE EXCEPTION
            'El usuario responsable no existe o está inactivo.'
            USING ERRCODE = '42501';

    END IF;


    -- Validar roles reconocidos.

    IF v_codigo_rol NOT IN (
        'ADMINISTRADOR',
        'ENCARGADO',
        'VENDEDOR'
    )
    THEN

        RAISE EXCEPTION
            'El rol no está autorizado para realizar esta operación.'
            USING ERRCODE = '42501';

    END IF;


    -- El vendedor no puede realizar operaciones de inventario
    -- ni gestionar la apertura o cierre de caja.

    IF v_codigo_rol = 'VENDEDOR'
       AND p_permiso NOT IN (
           'VENTAS_REGISTRAR',
           'CAJAS_CONSULTAR_ESTADO'
       )
    THEN

        RAISE EXCEPTION
            'El vendedor no está autorizado para realizar esta operación.'
            USING ERRCODE = '42501';

    END IF;


    -- Encargado y vendedor limitados a su sucursal.

    IF v_codigo_rol IN (
        'ENCARGADO',
        'VENDEDOR'
    )
       AND v_id_sucursal_usuario IS DISTINCT FROM
           p_id_sucursal
    THEN

        RAISE EXCEPTION
            'La sucursal está fuera del alcance autorizado.'
            USING ERRCODE = '42501';

    END IF;


    -- Comprobar asignacion efectiva del permiso.

    IF NOT EXISTS (

        SELECT 1

        FROM public.roles_permisos AS rp

        JOIN public.permisos AS p
          ON p.id_permiso = rp.id_permiso

        WHERE rp.id_rol = v_id_rol
          AND p.codigo = p_permiso

    )
    THEN

        RAISE EXCEPTION
            'El usuario no dispone del permiso requerido: %.',
            p_permiso
            USING ERRCODE = '42501';

    END IF;

END;

$function$;


-- ============================================================
-- 7. PROTEGER REGISTROS HISTORICOS DE VENTAS
-- ============================================================

CREATE FUNCTION public.clv_proteger_historial_ventas()

RETURNS trigger

LANGUAGE plpgsql

SET search_path TO ''

AS $function$

BEGIN

    RAISE EXCEPTION
        'Los registros históricos de ventas no pueden modificarse ni eliminarse directamente.'
        USING ERRCODE = '23514';

    RETURN NULL;

END;

$function$;


CREATE TRIGGER trg_proteger_ventas

BEFORE UPDATE OR DELETE
ON public.ventas

FOR EACH ROW

EXECUTE FUNCTION
    public.clv_proteger_historial_ventas();


CREATE TRIGGER trg_proteger_detalles_venta

BEFORE UPDATE OR DELETE
ON public.detalles_venta

FOR EACH ROW

EXECUTE FUNCTION
    public.clv_proteger_historial_ventas();


CREATE TRIGGER trg_proteger_pagos_venta

BEFORE UPDATE OR DELETE
ON public.pagos_venta

FOR EACH ROW

EXECUTE FUNCTION
    public.clv_proteger_historial_ventas();


-- ============================================================
-- 8. PROTEGER SESIONES DE CAJA
-- ============================================================

CREATE FUNCTION public.clv_proteger_caja()

RETURNS trigger

LANGUAGE plpgsql

SET search_path TO ''

AS $function$

BEGIN

    -- No permitir eliminacion fisica.

    IF TG_OP = 'DELETE' THEN

        RAISE EXCEPTION
            'Las sesiones de caja no pueden eliminarse.'
            USING ERRCODE = '23514';

    END IF;


    -- Una caja cerrada es inmutable.

    IF OLD.estado = 'CERRADA' THEN

        RAISE EXCEPTION
            'Una sesión de caja cerrada no puede modificarse.'
            USING ERRCODE = '23514';

    END IF;


    -- Conservar los datos originales de apertura.

    IF NEW.id_caja IS DISTINCT FROM OLD.id_caja
       OR NEW.id_sucursal IS DISTINCT FROM OLD.id_sucursal
       OR NEW.id_usuario_apertura IS DISTINCT FROM
          OLD.id_usuario_apertura
       OR NEW.fecha_apertura IS DISTINCT FROM
          OLD.fecha_apertura
       OR NEW.monto_inicial IS DISTINCT FROM
          OLD.monto_inicial
    THEN

        RAISE EXCEPTION
            'Los datos originales de apertura no pueden modificarse.'
            USING ERRCODE = '23514';

    END IF;


    -- La unica transicion admitida es ABIERTA a CERRADA.

    IF OLD.estado <> 'ABIERTA'
       OR NEW.estado <> 'CERRADA'
    THEN

        RAISE EXCEPTION
            'La transición de estado de caja no está permitida.'
            USING ERRCODE = '23514';

    END IF;

    RETURN NEW;

END;

$function$;


CREATE TRIGGER trg_proteger_caja

BEFORE UPDATE OR DELETE

ON public.cajas

FOR EACH ROW

EXECUTE FUNCTION
    public.clv_proteger_caja();


-- ============================================================
-- 9. IMPEDIR DESACTIVAR SUCURSALES CON CAJA ABIERTA
-- ============================================================

CREATE FUNCTION
    public.clv_validar_sucursal_caja_abierta()

RETURNS trigger

LANGUAGE plpgsql

SET search_path TO ''

AS $function$

BEGIN

    IF OLD.activo = true
       AND NEW.activo = false
    THEN

        IF EXISTS (

            SELECT 1
            FROM public.cajas c
            WHERE c.id_sucursal = OLD.id_sucursal
              AND c.estado = 'ABIERTA'

        )
        THEN

            RAISE EXCEPTION
                'No se puede desactivar una sucursal con una caja abierta.'
                USING ERRCODE = '23514';

        END IF;

    END IF;

    RETURN NEW;

END;

$function$;


CREATE TRIGGER trg_validar_sucursal_caja_abierta

BEFORE UPDATE OF activo

ON public.sucursales

FOR EACH ROW

EXECUTE FUNCTION
    public.clv_validar_sucursal_caja_abierta();


-- ============================================================
-- 10. VALIDAR SUCURSAL ACTIVA AL ABRIR CAJA
-- ============================================================

CREATE FUNCTION public.clv_validar_apertura_caja()

RETURNS trigger

LANGUAGE plpgsql

SET search_path TO ''

AS $function$

DECLARE

    v_activo boolean;

BEGIN

    SELECT s.activo

    INTO v_activo

    FROM public.sucursales s

    WHERE s.id_sucursal = NEW.id_sucursal

    FOR SHARE;

    IF v_activo IS DISTINCT FROM true THEN

        RAISE EXCEPTION
            'No se puede abrir una caja en una sucursal inactiva.'
            USING ERRCODE = '23514';

    END IF;

    IF NEW.estado <> 'ABIERTA' THEN

        RAISE EXCEPTION
            'Las nuevas sesiones de caja deben registrarse abiertas.'
            USING ERRCODE = '23514';

    END IF;

    RETURN NEW;

END;

$function$;


CREATE TRIGGER trg_validar_apertura_caja

BEFORE INSERT

ON public.cajas

FOR EACH ROW

EXECUTE FUNCTION
    public.clv_validar_apertura_caja();


-- ============================================================
-- 11. VALIDAR CAJA ABIERTA AL REGISTRAR VENTA
-- ============================================================

CREATE FUNCTION public.clv_validar_caja_venta()

RETURNS trigger

LANGUAGE plpgsql

SET search_path TO ''

AS $function$

DECLARE

    v_estado varchar;
    v_fecha_apertura timestamptz;

BEGIN

    SELECT
        c.estado,
        c.fecha_apertura

    INTO
        v_estado,
        v_fecha_apertura

    FROM public.cajas c

    WHERE c.id_caja = NEW.id_caja

    FOR UPDATE;

    IF NOT FOUND THEN

        RAISE EXCEPTION
            'La sesión de caja no existe.'
            USING ERRCODE = 'P0002';

    END IF;

    IF v_estado <> 'ABIERTA' THEN

        RAISE EXCEPTION
            'No se pueden registrar ventas en una caja cerrada.'
            USING ERRCODE = 'PT409';

    END IF;

    IF NEW.fecha_registro < v_fecha_apertura THEN

        RAISE EXCEPTION
            'La fecha de venta no puede ser anterior a la apertura.'
            USING ERRCODE = '23514';

    END IF;

    RETURN NEW;

END;

$function$;


CREATE TRIGGER trg_validar_caja_venta

BEFORE INSERT

ON public.ventas

FOR EACH ROW

EXECUTE FUNCTION
    public.clv_validar_caja_venta();


-- ============================================================
-- 12. VALIDAR COHERENCIA DEL DETALLE DE VENTA
-- ============================================================

CREATE FUNCTION public.clv_validar_detalle_venta()

RETURNS trigger

LANGUAGE plpgsql

SET search_path TO ''

AS $function$

DECLARE

    v_sucursal_venta integer;
    v_sucursal_rollo integer;
    v_usuario_venta uuid;

    v_rollo_movimiento integer;
    v_usuario_movimiento uuid;
    v_tipo_movimiento varchar;
    v_variacion numeric;

BEGIN

    SELECT
        c.id_sucursal,
        v.id_usuario

    INTO
        v_sucursal_venta,
        v_usuario_venta

    FROM public.ventas v

    JOIN public.cajas c
      ON c.id_caja = v.id_caja

    WHERE v.id_venta = NEW.id_venta;

    IF NOT FOUND THEN

        RAISE EXCEPTION
            'La venta asociada no existe.'
            USING ERRCODE = '23503';

    END IF;


    SELECT r.id_sucursal

    INTO v_sucursal_rollo

    FROM public.rollos r

    WHERE r.id_rollo = NEW.id_rollo;

    IF NOT FOUND
       OR v_sucursal_rollo IS DISTINCT FROM
          v_sucursal_venta
    THEN

        RAISE EXCEPTION
            'El rollo no pertenece a la sucursal de la venta.'
            USING ERRCODE = '23514';

    END IF;


    SELECT
        m.id_rollo,
        m.id_usuario,
        m.tipo_movimiento,
        m.variacion_metros

    INTO
        v_rollo_movimiento,
        v_usuario_movimiento,
        v_tipo_movimiento,
        v_variacion

    FROM public.movimientos_existencias m

    WHERE m.id_movimiento = NEW.id_movimiento;


    IF NOT FOUND
       OR v_rollo_movimiento IS DISTINCT FROM
          NEW.id_rollo
       OR v_usuario_movimiento IS DISTINCT FROM
          v_usuario_venta
       OR v_tipo_movimiento IS DISTINCT FROM
          'VENTA'
       OR v_variacion IS DISTINCT FROM
          -NEW.metros_vendidos
    THEN

        RAISE EXCEPTION
            'El movimiento de existencias no coincide con el detalle de venta.'
            USING ERRCODE = '23514';

    END IF;

    RETURN NEW;

END;

$function$;


CREATE TRIGGER trg_validar_detalle_venta

BEFORE INSERT

ON public.detalles_venta

FOR EACH ROW

EXECUTE FUNCTION
    public.clv_validar_detalle_venta();


-- ============================================================
-- 13. RESTRINGIR EJECUCION DIRECTA DE FUNCIONES INTERNAS
-- ============================================================

REVOKE ALL ON FUNCTION

    public.clv_validar_responsable(
        uuid, integer, text
    ),

    public.clv_proteger_historial_ventas(),

    public.clv_proteger_caja(),

    public.clv_validar_sucursal_caja_abierta(),

    public.clv_validar_apertura_caja(),

    public.clv_validar_caja_venta(),

    public.clv_validar_detalle_venta()

FROM PUBLIC, anon, authenticated, service_role;


COMMIT;


-- ============================================================
-- 14. CONFIRMACION
-- ============================================================

SELECT
    'MIGRACIÓN 014 COMPLETADA' AS resultado,
    (
        SELECT COUNT(*)
        FROM public.permisos
    ) AS total_permisos,
    (
        SELECT COUNT(*)
        FROM public.roles_permisos
    ) AS total_asignaciones;
