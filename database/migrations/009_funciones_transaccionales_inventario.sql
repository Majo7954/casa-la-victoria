
-- ============================================================
-- CASA LA VICTORIA
-- MIGRACIÓN 009: FUNCIONES TRANSACCIONALES DE INVENTARIO
-- Objetivo 4.4
-- VERSIÓN CONSOLIDADA
-- ============================================================

BEGIN;

-- ============================================================
-- 1. VALIDACIÓN DE VALORES DECIMALES
-- ============================================================

CREATE OR REPLACE FUNCTION public.clv_validar_decimal(
    p_valor numeric,
    p_maximo numeric,
    p_permitir_cero boolean,
    p_campo text
)
RETURNS numeric
LANGUAGE plpgsql
IMMUTABLE
SET search_path TO ''
AS $function$
BEGIN

    IF p_valor IS NULL
       OR p_valor::text IN (
           'NaN', 'Infinity', '-Infinity'
       )
       OR p_valor < 0
       OR p_valor > p_maximo
       OR p_valor <> trunc(p_valor, 2)
       OR (
           NOT p_permitir_cero
           AND p_valor = 0
       )
    THEN

        RAISE EXCEPTION
            'El campo % contiene un valor inválido.',
            p_campo
            USING ERRCODE = '22023';

    END IF;

    RETURN p_valor;

END;
$function$;


-- ============================================================
-- 2. VALIDACIÓN DEL USUARIO RESPONSABLE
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

    IF current_setting('transaction_isolation')
        <> 'read committed'
    THEN

        RAISE EXCEPTION
            'La operación requiere aislamiento READ COMMITTED.'
            USING ERRCODE = '0A000';

    END IF;

    IF p_id_usuario IS NULL
       OR p_id_sucursal IS NULL
       OR p_id_sucursal <= 0
    THEN

        RAISE EXCEPTION
            'Usuario o sucursal inválidos.'
            USING ERRCODE = '22023';

    END IF;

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

    IF v_codigo_rol NOT IN (
        'ADMINISTRADOR',
        'ENCARGADO'
    )
    THEN

        RAISE EXCEPTION
            'El rol no está autorizado para realizar esta operación.'
            USING ERRCODE = '42501';

    END IF;

    IF v_codigo_rol = 'ENCARGADO'
       AND v_id_sucursal_usuario IS DISTINCT FROM
           p_id_sucursal
    THEN

        RAISE EXCEPTION
            'La sucursal está fuera del alcance autorizado.'
            USING ERRCODE = '42501';

    END IF;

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
-- 3. REGISTRO TRANSACCIONAL DE RECEPCIONES
-- ============================================================

CREATE OR REPLACE FUNCTION public.clv_registrar_recepcion(
    p_id_usuario uuid,
    p_id_proveedor integer,
    p_id_sucursal integer,
    p_fecha_recepcion date,
    p_rollos jsonb,
    p_referencia_compra text DEFAULT NULL,
    p_observaciones text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$

DECLARE

    v_item jsonb;

    v_id_recepcion integer;
    v_codigo_recepcion varchar;

    v_id_detalle integer;
    v_id_rollo integer;
    v_codigo_rollo varchar;
    v_id_movimiento integer;

    v_id_tela integer;
    v_ids_telas integer[] := ARRAY[]::integer[];

    v_metros numeric;
    v_precio numeric;
    v_referencia_proveedor text;

    v_activo boolean;

    v_total_metros numeric := 0;
    v_rollos_registrados jsonb := '[]'::jsonb;

BEGIN

    -- --------------------------------------------------------
    -- 3.1. Validar autorización
    -- --------------------------------------------------------

    PERFORM public.clv_validar_responsable(
        p_id_usuario,
        p_id_sucursal,
        'RECEPCIONES_REGISTRAR'
    );

    -- Permiso que será creado en la migración 010.

    PERFORM public.clv_validar_responsable(
        p_id_usuario,
        p_id_sucursal,
        'PRECIOS_COMPRA_REGISTRAR'
    );

    -- --------------------------------------------------------
    -- 3.2. Validar datos de cabecera
    -- --------------------------------------------------------

    IF p_id_proveedor IS NULL
       OR p_id_proveedor <= 0
       OR p_fecha_recepcion IS NULL
       OR NOT isfinite(p_fecha_recepcion)
       OR p_fecha_recepcion >
          (now() AT TIME ZONE 'America/La_Paz')::date
    THEN

        RAISE EXCEPTION
            'Los datos de la recepción son inválidos.'
            USING ERRCODE = '22023';

    END IF;

    IF jsonb_typeof(p_rollos)
        IS DISTINCT FROM 'array'
    THEN

        RAISE EXCEPTION
            'Debe proporcionar una lista de rollos.'
            USING ERRCODE = '22023';

    END IF;

    IF jsonb_array_length(p_rollos)
        NOT BETWEEN 1 AND 500
    THEN

        RAISE EXCEPTION
            'La recepción debe contener entre 1 y 500 rollos.'
            USING ERRCODE = '22023';

    END IF;

    -- --------------------------------------------------------
    -- 3.3. Validar todos los rollos
    -- --------------------------------------------------------

    FOR v_item IN

        SELECT value
        FROM jsonb_array_elements(p_rollos)

    LOOP

        IF jsonb_typeof(v_item)
            IS DISTINCT FROM 'object'

           OR jsonb_typeof(v_item -> 'id_tela')
              IS DISTINCT FROM 'number'

           OR jsonb_typeof(v_item -> 'metros_iniciales')
              IS DISTINCT FROM 'number'

           OR jsonb_typeof(v_item -> 'precio_compra_total')
              IS DISTINCT FROM 'number'
        THEN

            RAISE EXCEPTION
                'Los datos de uno de los rollos son inválidos.'
                USING ERRCODE = '22023';

        END IF;

        IF (v_item ->> 'id_tela')::numeric < 1

           OR (v_item ->> 'id_tela')::numeric >
              2147483647

           OR (v_item ->> 'id_tela')::numeric <>
              trunc((v_item ->> 'id_tela')::numeric)
        THEN

            RAISE EXCEPTION
                'El identificador de tela es inválido.'
                USING ERRCODE = '22023';

        END IF;

        v_id_tela :=
            (v_item ->> 'id_tela')::numeric::integer;

        v_metros := public.clv_validar_decimal(
            (v_item ->> 'metros_iniciales')::numeric,
            9999999999.99,
            false,
            'metros_iniciales'
        );

        v_precio := public.clv_validar_decimal(
            (v_item ->> 'precio_compra_total')::numeric,
            999999999999.99,
            false,
            'precio_compra_total'
        );

        IF v_item ? 'referencia_proveedor'

           AND jsonb_typeof(
               v_item -> 'referencia_proveedor'
           ) NOT IN ('string', 'null')
        THEN

            RAISE EXCEPTION
                'La referencia del proveedor es inválida.'
                USING ERRCODE = '22023';

        END IF;

        v_ids_telas := array_append(
            v_ids_telas,
            v_id_tela
        );

    END LOOP;

    -- --------------------------------------------------------
    -- 3.4. Bloquear y validar proveedor
    -- --------------------------------------------------------

    SELECT p.activo
    INTO v_activo

    FROM public.proveedores AS p

    WHERE p.id_proveedor = p_id_proveedor

    FOR SHARE;

    IF v_activo IS DISTINCT FROM true THEN

        RAISE EXCEPTION
            'El proveedor no existe o está inactivo.'
            USING ERRCODE = '23514';

    END IF;

    -- --------------------------------------------------------
    -- 3.5. Bloquear telas en orden ascendente
    -- --------------------------------------------------------

    FOR v_id_tela IN

        SELECT DISTINCT x.id
        FROM unnest(v_ids_telas) AS x(id)
        ORDER BY x.id

    LOOP

        SELECT t.activo
        INTO v_activo

        FROM public.telas AS t

        WHERE t.id_tela = v_id_tela

        FOR SHARE;

        IF v_activo IS DISTINCT FROM true THEN

            RAISE EXCEPTION
                'La tela % no existe o está inactiva.',
                v_id_tela
                USING ERRCODE = '23514';

        END IF;

    END LOOP;

    -- --------------------------------------------------------
    -- 3.6. Bloquear y validar sucursal
    -- --------------------------------------------------------

    SELECT s.activo
    INTO v_activo

    FROM public.sucursales AS s

    WHERE s.id_sucursal = p_id_sucursal

    FOR SHARE;

    IF v_activo IS DISTINCT FROM true THEN

        RAISE EXCEPTION
            'La sucursal no existe o está inactiva.'
            USING ERRCODE = '23514';

    END IF;

    -- --------------------------------------------------------
    -- 3.7. Crear o reactivar asociaciones
    -- --------------------------------------------------------

    FOR v_id_tela IN

        SELECT DISTINCT x.id
        FROM unnest(v_ids_telas) AS x(id)
        ORDER BY x.id

    LOOP

        INSERT INTO public.existencias_sucursal AS e (
            id_sucursal,
            id_tela,
            activo
        )
        VALUES (
            p_id_sucursal,
            v_id_tela,
            true
        )

        ON CONFLICT (id_sucursal, id_tela)

        DO UPDATE SET activo = true

        WHERE e.activo = false;

    END LOOP;

    -- --------------------------------------------------------
    -- 3.8. Registrar cabecera
    -- --------------------------------------------------------

    INSERT INTO public.recepciones (
        id_proveedor,
        id_sucursal,
        id_usuario,
        fecha_recepcion,
        referencia_compra,
        observaciones
    )
    VALUES (
        p_id_proveedor,
        p_id_sucursal,
        p_id_usuario,
        p_fecha_recepcion,
        p_referencia_compra,
        p_observaciones
    )

    RETURNING
        id_recepcion,
        codigo_recepcion

    INTO
        v_id_recepcion,
        v_codigo_recepcion;

    -- --------------------------------------------------------
    -- 3.9. Registrar detalles, rollos y movimientos
    -- --------------------------------------------------------

    FOR v_item IN

        SELECT value
        FROM jsonb_array_elements(p_rollos)

    LOOP

        v_id_tela :=
            (v_item ->> 'id_tela')::numeric::integer;

        v_metros :=
            (v_item ->> 'metros_iniciales')::numeric;

        v_precio :=
            (v_item ->> 'precio_compra_total')::numeric;

        v_referencia_proveedor :=
            v_item ->> 'referencia_proveedor';

        INSERT INTO public.detalles_recepcion (
            id_recepcion,
            precio_compra_total
        )
        VALUES (
            v_id_recepcion,
            v_precio
        )
        RETURNING id_detalle_recepcion
        INTO v_id_detalle;

        INSERT INTO public.rollos (
            id_detalle_recepcion,
            id_sucursal,
            id_tela,
            referencia_proveedor,
            metros_iniciales,
            metros_disponibles
        )
        VALUES (
            v_id_detalle,
            p_id_sucursal,
            v_id_tela,
            v_referencia_proveedor,
            v_metros,
            v_metros
        )
        RETURNING
            id_rollo,
            codigo_rollo
        INTO
            v_id_rollo,
            v_codigo_rollo;

        INSERT INTO public.movimientos_existencias (
            id_rollo,
            id_usuario,
            tipo_movimiento,
            variacion_metros,
            saldo_anterior,
            saldo_resultante,
            fecha_registro
        )
        VALUES (
            v_id_rollo,
            p_id_usuario,
            'RECEPCION',
            v_metros,
            0,
            v_metros,
            clock_timestamp()
        )
        RETURNING id_movimiento
        INTO v_id_movimiento;

        v_total_metros :=
            v_total_metros + v_metros;

        v_rollos_registrados :=

            v_rollos_registrados ||

            jsonb_build_array(
                jsonb_build_object(
                    'id_rollo', v_id_rollo,
                    'codigo_rollo', v_codigo_rollo,
                    'id_tela', v_id_tela,
                    'metros_iniciales', v_metros,
                    'metros_disponibles', v_metros,
                    'id_ultimo_movimiento',
                        v_id_movimiento
                )
            );

    END LOOP;

    -- --------------------------------------------------------
    -- 3.10. Devolver confirmación
    -- --------------------------------------------------------

    RETURN jsonb_build_object(
        'id_recepcion', v_id_recepcion,
        'codigo_recepcion', v_codigo_recepcion,
        'id_sucursal', p_id_sucursal,
        'cantidad_rollos', jsonb_array_length(p_rollos),
        'total_metros', v_total_metros,
        'rollos', v_rollos_registrados
    );

END;
$function$;


-- ============================================================
-- 4. APLICACIÓN CENTRALIZADA DE MOVIMIENTOS
-- ============================================================

CREATE OR REPLACE FUNCTION public.clv_aplicar_movimiento(
    p_id_usuario uuid,
    p_id_rollo integer,
    p_id_ultimo_movimiento integer,
    p_operacion text,
    p_cantidad numeric
)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path TO ''
AS $function$

DECLARE

    v_id_tela integer;
    v_id_sucursal integer;

    v_saldo_anterior numeric;
    v_saldo_resultante numeric;
    v_variacion numeric;

    v_tipo_movimiento varchar;
    v_permiso text;

    v_activo boolean;
    v_asociacion_activa boolean;

    v_ultimo_movimiento integer;
    v_id_movimiento integer;

    v_fecha_registro timestamptz;

BEGIN

    -- --------------------------------------------------------
    -- 4.1. Identificar operación
    -- --------------------------------------------------------

    CASE p_operacion

        WHEN 'AJUSTE' THEN
            v_permiso := 'INVENTARIO_AJUSTAR';

        WHEN 'DESCARTE' THEN
            v_permiso := 'INVENTARIO_DESCARTAR';

        ELSE

            RAISE EXCEPTION
                'La operación de inventario no es válida.'
                USING ERRCODE = '22023';

    END CASE;

    IF p_id_rollo IS NULL
       OR p_id_rollo <= 0
       OR p_id_ultimo_movimiento IS NULL
       OR p_id_ultimo_movimiento <= 0
    THEN

        RAISE EXCEPTION
            'El identificador del rollo o movimiento es inválido.'
            USING ERRCODE = '22023';

    END IF;

    -- --------------------------------------------------------
    -- 4.2. Obtener datos inmutables del rollo
    -- --------------------------------------------------------

    SELECT
        r.id_tela,
        r.id_sucursal

    INTO
        v_id_tela,
        v_id_sucursal

    FROM public.rollos AS r

    WHERE r.id_rollo = p_id_rollo;

    IF NOT FOUND THEN

        RAISE EXCEPTION
            'El rollo no existe.'
            USING ERRCODE = 'P0002';

    END IF;

    -- --------------------------------------------------------
    -- 4.3. Validar usuario y cantidad
    -- --------------------------------------------------------

    PERFORM public.clv_validar_responsable(
        p_id_usuario,
        v_id_sucursal,
        v_permiso
    );

    PERFORM public.clv_validar_decimal(
        p_cantidad,
        9999999999.99,
        p_operacion = 'AJUSTE',
        'cantidad'
    );

    -- --------------------------------------------------------
    -- 4.4. Bloquear tela
    -- --------------------------------------------------------

    SELECT t.activo
    INTO v_activo

    FROM public.telas AS t

    WHERE t.id_tela = v_id_tela

    FOR SHARE;

    IF v_activo IS DISTINCT FROM true THEN

        RAISE EXCEPTION
            'La tela no existe o está inactiva.'
            USING ERRCODE = '23514';

    END IF;

    -- --------------------------------------------------------
    -- 4.5. Bloquear sucursal
    -- --------------------------------------------------------

    SELECT s.activo
    INTO v_activo

    FROM public.sucursales AS s

    WHERE s.id_sucursal = v_id_sucursal

    FOR SHARE;

    IF v_activo IS DISTINCT FROM true THEN

        RAISE EXCEPTION
            'La sucursal no existe o está inactiva.'
            USING ERRCODE = '23514';

    END IF;

    -- --------------------------------------------------------
    -- 4.6. Bloquear asociación
    -- --------------------------------------------------------

    SELECT e.activo
    INTO v_asociacion_activa

    FROM public.existencias_sucursal AS e

    WHERE e.id_sucursal = v_id_sucursal
      AND e.id_tela = v_id_tela

    FOR UPDATE;

    IF NOT FOUND THEN

        RAISE EXCEPTION
            'La asociación tela-sucursal no existe.'
            USING ERRCODE = '23514';

    END IF;

    -- --------------------------------------------------------
    -- 4.7. Bloquear rollo y obtener saldo actual
    -- --------------------------------------------------------

    SELECT r.metros_disponibles
    INTO v_saldo_anterior

    FROM public.rollos AS r

    WHERE r.id_rollo = p_id_rollo

    FOR UPDATE;

    IF NOT FOUND THEN

        RAISE EXCEPTION
            'El rollo no existe.'
            USING ERRCODE = 'P0002';

    END IF;

    -- --------------------------------------------------------
    -- 4.8. Detectar información desactualizada
    -- --------------------------------------------------------

    SELECT m.id_movimiento
    INTO v_ultimo_movimiento

    FROM public.movimientos_existencias AS m

    WHERE m.id_rollo = p_id_rollo

    ORDER BY m.id_movimiento DESC

    LIMIT 1;

    IF v_ultimo_movimiento IS NULL THEN

        RAISE EXCEPTION
            'El rollo no dispone de historial de movimientos.'
            USING ERRCODE = '23514';

    END IF;

    IF v_ultimo_movimiento IS DISTINCT FROM
       p_id_ultimo_movimiento
    THEN

        RAISE EXCEPTION
            'Las existencias del rollo cambiaron. Actualice los datos antes de continuar.'
            USING ERRCODE = '40001';

    END IF;

    -- --------------------------------------------------------
    -- 4.9. Calcular variación y saldo resultante
    -- --------------------------------------------------------

    IF p_operacion = 'AJUSTE' THEN

        v_saldo_resultante := p_cantidad;

        v_variacion :=
            v_saldo_resultante - v_saldo_anterior;

        IF v_variacion = 0 THEN

            RAISE EXCEPTION
                'No se puede registrar un ajuste sin variación.'
                USING ERRCODE = '22023';

        END IF;

        IF v_variacion > 0 THEN

            v_tipo_movimiento := 'AJUSTE_POSITIVO';

        ELSE

            v_tipo_movimiento := 'AJUSTE_NEGATIVO';

        END IF;

    ELSE

        IF p_cantidad > v_saldo_anterior THEN

            RAISE EXCEPTION
                'La cantidad descartada supera el saldo disponible.'
                USING ERRCODE = '23514';

        END IF;

        v_variacion := -p_cantidad;

        v_saldo_resultante :=
            v_saldo_anterior + v_variacion;

        v_tipo_movimiento := 'DESCARTE';

    END IF;

    -- --------------------------------------------------------
    -- 4.10. Reactivar asociación si corresponde
    -- --------------------------------------------------------

    IF v_asociacion_activa = false THEN

        IF v_tipo_movimiento = 'AJUSTE_POSITIVO'
           AND v_saldo_anterior = 0
        THEN

            UPDATE public.existencias_sucursal

            SET activo = true

            WHERE id_sucursal = v_id_sucursal
              AND id_tela = v_id_tela;

        ELSE

            RAISE EXCEPTION
                'La asociación tela-sucursal está inactiva.'
                USING ERRCODE = '23514';

        END IF;

    END IF;

    -- --------------------------------------------------------
    -- 4.11. Actualizar saldo del rollo
    -- --------------------------------------------------------

    UPDATE public.rollos

    SET metros_disponibles = v_saldo_resultante

    WHERE id_rollo = p_id_rollo;

    -- --------------------------------------------------------
    -- 4.12. Registrar movimiento
    -- --------------------------------------------------------

    v_fecha_registro := clock_timestamp();

    INSERT INTO public.movimientos_existencias (
        id_rollo,
        id_usuario,
        tipo_movimiento,
        variacion_metros,
        saldo_anterior,
        saldo_resultante,
        fecha_registro
    )
    VALUES (
        p_id_rollo,
        p_id_usuario,
        v_tipo_movimiento,
        v_variacion,
        v_saldo_anterior,
        v_saldo_resultante,
        v_fecha_registro
    )
    RETURNING id_movimiento
    INTO v_id_movimiento;

    -- --------------------------------------------------------
    -- 4.13. Devolver resultado
    -- --------------------------------------------------------

    RETURN jsonb_build_object(
        'id_movimiento', v_id_movimiento,
        'id_rollo', p_id_rollo,
        'id_sucursal', v_id_sucursal,
        'tipo_movimiento', v_tipo_movimiento,
        'saldo_anterior', v_saldo_anterior,
        'variacion_metros', v_variacion,
        'saldo_resultante', v_saldo_resultante,
        'fecha_registro', v_fecha_registro
    );

END;
$function$;


-- ============================================================
-- 5. REGISTRO TRANSACCIONAL DE AJUSTES
-- ============================================================

CREATE OR REPLACE FUNCTION public.clv_registrar_ajuste(
    p_id_usuario uuid,
    p_id_rollo integer,
    p_id_ultimo_movimiento integer,
    p_metros_fisicos numeric,
    p_motivo text,
    p_observaciones text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$

DECLARE

    v_movimiento jsonb;

    v_id_movimiento integer;
    v_id_ajuste integer;

    v_motivo text;

BEGIN

    -- --------------------------------------------------------
    -- 5.1. Validar motivo
    -- --------------------------------------------------------

    v_motivo := NULLIF(
        btrim(
            regexp_replace(
                p_motivo,
                '[[:space:]]+',
                ' ',
                'g'
            )
        ),
        ''
    );

    IF v_motivo IS NULL THEN

        RAISE EXCEPTION
            'Debe proporcionar un motivo para el ajuste.'
            USING ERRCODE = '22023';

    END IF;

    -- --------------------------------------------------------
    -- 5.2. Aplicar movimiento
    -- --------------------------------------------------------

    v_movimiento := public.clv_aplicar_movimiento(
        p_id_usuario,
        p_id_rollo,
        p_id_ultimo_movimiento,
        'AJUSTE',
        p_metros_fisicos
    );

    v_id_movimiento :=
        (v_movimiento ->> 'id_movimiento')::integer;

    -- --------------------------------------------------------
    -- 5.3. Registrar ajuste
    -- --------------------------------------------------------

    INSERT INTO public.ajustes_existencias (
        id_movimiento,
        motivo,
        observaciones
    )
    VALUES (
        v_id_movimiento,
        v_motivo,
        p_observaciones
    )
    RETURNING id_ajuste
    INTO v_id_ajuste;

    -- --------------------------------------------------------
    -- 5.4. Devolver confirmación
    -- --------------------------------------------------------

    RETURN v_movimiento ||

        jsonb_build_object(
            'id_ajuste', v_id_ajuste,
            'motivo', v_motivo
        );

END;
$function$;


-- ============================================================
-- 6. REGISTRO TRANSACCIONAL DE DESCARTES
-- ============================================================

CREATE OR REPLACE FUNCTION public.clv_registrar_descarte(
    p_id_usuario uuid,
    p_id_rollo integer,
    p_id_ultimo_movimiento integer,
    p_metros_descartados numeric,
    p_id_motivo_descarte integer,
    p_descripcion text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$

DECLARE

    v_movimiento jsonb;

    v_id_movimiento integer;
    v_id_descarte integer;

    v_requiere_descripcion boolean;
    v_nombre_motivo varchar;

    v_descripcion text;

BEGIN

    -- --------------------------------------------------------
    -- 6.1. Validar motivo de descarte
    -- --------------------------------------------------------

    SELECT
        md.requiere_descripcion,
        md.nombre

    INTO
        v_requiere_descripcion,
        v_nombre_motivo

    FROM public.motivos_descarte AS md

    WHERE md.id_motivo_descarte =
          p_id_motivo_descarte

    FOR SHARE;

    IF NOT FOUND THEN

        RAISE EXCEPTION
            'El motivo de descarte no existe.'
            USING ERRCODE = '22023';

    END IF;

    -- --------------------------------------------------------
    -- 6.2. Normalizar descripción
    -- --------------------------------------------------------

    v_descripcion := NULLIF(
        btrim(
            regexp_replace(
                p_descripcion,
                '[[:space:]]+',
                ' ',
                'g'
            )
        ),
        ''
    );

    IF v_requiere_descripcion = true
       AND v_descripcion IS NULL
    THEN

        RAISE EXCEPTION
            'Debe proporcionar una descripción para el motivo seleccionado.'
            USING ERRCODE = '22023';

    END IF;

    -- --------------------------------------------------------
    -- 6.3. Aplicar movimiento
    -- --------------------------------------------------------

    v_movimiento := public.clv_aplicar_movimiento(
        p_id_usuario,
        p_id_rollo,
        p_id_ultimo_movimiento,
        'DESCARTE',
        p_metros_descartados
    );

    v_id_movimiento :=
        (v_movimiento ->> 'id_movimiento')::integer;

    -- --------------------------------------------------------
    -- 6.4. Registrar descarte
    -- --------------------------------------------------------

    INSERT INTO public.descartes (
        id_movimiento,
        id_motivo_descarte,
        descripcion
    )
    VALUES (
        v_id_movimiento,
        p_id_motivo_descarte,
        v_descripcion
    )
    RETURNING id_descarte
    INTO v_id_descarte;

    -- --------------------------------------------------------
    -- 6.5. Devolver confirmación
    -- --------------------------------------------------------

    RETURN v_movimiento ||

        jsonb_build_object(
            'id_descarte', v_id_descarte,
            'id_motivo_descarte', p_id_motivo_descarte,
            'motivo', v_nombre_motivo,
            'descripcion', v_descripcion
        );

END;
$function$;


-- ============================================================
-- 7. RESTRINGIR FUNCIONES AUXILIARES
-- ============================================================

REVOKE ALL PRIVILEGES ON FUNCTION

    public.clv_validar_decimal(
        numeric, numeric, boolean, text
    ),

    public.clv_validar_responsable(
        uuid, integer, text
    ),

    public.clv_aplicar_movimiento(
        uuid, integer, integer, text, numeric
    )

FROM PUBLIC, anon, authenticated, service_role;


-- ============================================================
-- 8. RESTRINGIR FUNCIONES RPC PRINCIPALES
-- ============================================================

REVOKE ALL PRIVILEGES ON FUNCTION

    public.clv_registrar_recepcion(
        uuid, integer, integer, date,
        jsonb, text, text
    ),

    public.clv_registrar_ajuste(
        uuid, integer, integer,
        numeric, text, text
    ),

    public.clv_registrar_descarte(
        uuid, integer, integer,
        numeric, integer, text
    )

FROM PUBLIC, anon, authenticated, service_role;


-- ============================================================
-- 9. HABILITAR FUNCIONES RPC PARA EL BACKEND
-- ============================================================

GRANT EXECUTE ON FUNCTION

    public.clv_registrar_recepcion(
        uuid, integer, integer, date,
        jsonb, text, text
    ),

    public.clv_registrar_ajuste(
        uuid, integer, integer,
        numeric, text, text
    ),

    public.clv_registrar_descarte(
        uuid, integer, integer,
        numeric, integer, text
    )

TO service_role;


-- ============================================================
-- 10. PROTEGER TABLAS DE INVENTARIO
-- ============================================================

REVOKE ALL PRIVILEGES ON TABLE

    public.recepciones,
    public.detalles_recepcion,
    public.rollos,
    public.movimientos_existencias,
    public.ajustes_existencias,
    public.descartes,
    public.motivos_descarte

FROM PUBLIC, anon, authenticated, service_role;


GRANT SELECT ON TABLE

    public.recepciones,
    public.detalles_recepcion,
    public.rollos,
    public.movimientos_existencias,
    public.ajustes_existencias,
    public.descartes,
    public.motivos_descarte

TO service_role;


-- ============================================================
-- 11. PROTEGER SECUENCIAS
-- ============================================================

REVOKE ALL PRIVILEGES ON SEQUENCE

    public.recepciones_id_recepcion_seq,
    public.detalles_recepcion_id_detalle_recepcion_seq,
    public.rollos_id_rollo_seq,
    public.movimientos_existencias_id_movimiento_seq,
    public.ajustes_existencias_id_ajuste_seq,
    public.descartes_id_descarte_seq,
    public.motivos_descarte_id_motivo_descarte_seq

FROM PUBLIC, anon, authenticated, service_role;


-- ============================================================
-- 12. VERIFICACIÓN INTERNA ANTES DEL COMMIT
-- ============================================================

DO $verificacion$

DECLARE

    v_funcion text;
    v_oid oid;
    v_es_rpc boolean;

BEGIN

    FOR v_funcion, v_es_rpc IN

        SELECT firma, es_rpc

        FROM (
            VALUES

            (
                'public.clv_validar_decimal(numeric,numeric,boolean,text)',
                false
            ),

            (
                'public.clv_validar_responsable(uuid,integer,text)',
                false
            ),

            (
                'public.clv_aplicar_movimiento(uuid,integer,integer,text,numeric)',
                false
            ),

            (
                'public.clv_registrar_recepcion(uuid,integer,integer,date,jsonb,text,text)',
                true
            ),

            (
                'public.clv_registrar_ajuste(uuid,integer,integer,numeric,text,text)',
                true
            ),

            (
                'public.clv_registrar_descarte(uuid,integer,integer,numeric,integer,text)',
                true
            )

        ) AS funciones(firma, es_rpc)

    LOOP

        v_oid := to_regprocedure(v_funcion);

        IF v_oid IS NULL THEN

            RAISE EXCEPTION
                'No se creó la función requerida: %',
                v_funcion;

        END IF;

        IF has_function_privilege(
            'anon', v_oid, 'EXECUTE'
        )
        OR has_function_privilege(
            'authenticated', v_oid, 'EXECUTE'
        )
        THEN

            RAISE EXCEPTION
                'Privilegios públicos incorrectos: %',
                v_funcion;

        END IF;

        IF has_function_privilege(
            'service_role', v_oid, 'EXECUTE'
        ) IS DISTINCT FROM v_es_rpc
        THEN

            RAISE EXCEPTION
                'Privilegios del backend incorrectos: %',
                v_funcion;

        END IF;

        IF NOT EXISTS (

            SELECT 1
            FROM pg_proc AS p

            WHERE p.oid = v_oid
              AND p.prosecdef = v_es_rpc
              AND pg_get_userbyid(p.proowner) = 'postgres'

        )
        THEN

            RAISE EXCEPTION
                'Configuración de seguridad incorrecta: %',
                v_funcion;

        END IF;

        RAISE NOTICE
            'VERIFICADO: %',
            v_funcion;

    END LOOP;

    RAISE NOTICE
        'MIGRACIÓN 009: 6 FUNCIONES VERIFICADAS CORRECTAMENTE';

END;
$verificacion$;


COMMIT;


-- ============================================================
-- 13. CONFIRMACIÓN FINAL
-- ============================================================

SELECT
    'MIGRACIÓN 009 COMPLETADA' AS resultado,
    COUNT(*) AS funciones_creadas

FROM pg_proc p

JOIN pg_namespace n
    ON n.oid = p.pronamespace

WHERE n.nspname = 'public'

  AND p.proname IN (
      'clv_validar_decimal',
      'clv_validar_responsable',
      'clv_aplicar_movimiento',
      'clv_registrar_recepcion',
      'clv_registrar_ajuste',
      'clv_registrar_descarte'
  );

-- ============================================================
-- FIN DE LA MIGRACIÓN 009
-- ============================================================
