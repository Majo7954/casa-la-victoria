
-- ============================================================
-- CASA LA VICTORIA
-- MIGRACIÓN 005: AMPLIACIÓN DE EXISTENCIAS POR SUCURSAL
-- Objetivo 4.4
-- ============================================================

BEGIN;

-- ============================================================
-- 1. AMPLIACIÓN DE LA TABLA
-- ============================================================

ALTER TABLE public.existencias_sucursal

ADD COLUMN activo boolean
    NOT NULL DEFAULT true,

ADD COLUMN fecha_actualizacion timestamptz
    NOT NULL DEFAULT now();


-- ============================================================
-- 2. ACTUALIZACIÓN AUTOMÁTICA DE FECHAS
-- ============================================================

CREATE OR REPLACE FUNCTION
    public.fn_actualizar_fecha_existencia_sucursal()

RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''

AS $function$
BEGIN

    NEW.fecha_actualizacion := now();

    RETURN NEW;

END;
$function$;


CREATE TRIGGER trg_actualizar_fecha_existencia_sucursal

BEFORE UPDATE
ON public.existencias_sucursal

FOR EACH ROW

EXECUTE FUNCTION
    public.fn_actualizar_fecha_existencia_sucursal();


-- ============================================================
-- 3. IMPEDIR LA ELIMINACIÓN FÍSICA
-- ============================================================

CREATE OR REPLACE FUNCTION
    public.fn_impedir_eliminacion_existencia_sucursal()

RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''

AS $function$
BEGIN

    RAISE EXCEPTION
        'Las asociaciones entre telas y sucursales no pueden eliminarse físicamente.'
        USING ERRCODE = '23514';

    RETURN NULL;

END;
$function$;


CREATE TRIGGER trg_impedir_eliminacion_existencia_sucursal

BEFORE DELETE
ON public.existencias_sucursal

FOR EACH ROW

EXECUTE FUNCTION
    public.fn_impedir_eliminacion_existencia_sucursal();


-- ============================================================
-- 4. ACTUALIZAR LA VALIDACIÓN DE ASOCIACIONES
-- ============================================================

CREATE OR REPLACE FUNCTION
    public.fn_validar_existencia_sucursal()

RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''

AS $function$

DECLARE

    v_sucursal_activa boolean;
    v_tela_activa boolean;
    v_validar boolean := false;

BEGIN

    -- No permitir modificar los identificadores
    -- de una asociación existente.

    IF TG_OP = 'UPDATE' THEN

        IF NEW.id_sucursal IS DISTINCT FROM OLD.id_sucursal
           OR NEW.id_tela IS DISTINCT FROM OLD.id_tela THEN

            RAISE EXCEPTION
                'No se pueden modificar los identificadores de una asociación existente.'
                USING ERRCODE = '23514';

        END IF;

    END IF;


    -- Validar nuevas asociaciones y reactivaciones.

    IF TG_OP = 'INSERT' THEN

        v_validar := true;

    ELSIF TG_OP = 'UPDATE' THEN

        IF OLD.activo = false
           AND NEW.activo = true THEN

            v_validar := true;

        END IF;

    END IF;


    -- No impedir la desactivación de asociaciones
    -- por el estado de sus entidades relacionadas.

    IF NOT v_validar THEN
        RETURN NEW;
    END IF;


    -- Mantener el orden de bloqueo utilizado
    -- por la función de actualización de telas.

    SELECT t.activo
    INTO v_tela_activa

    FROM public.telas t

    WHERE t.id_tela = NEW.id_tela

    FOR SHARE;


    IF v_tela_activa IS DISTINCT FROM true THEN

        RAISE EXCEPTION
            'La tela no existe o está desactivada.'
            USING ERRCODE = '23514';

    END IF;


    SELECT s.activo
    INTO v_sucursal_activa

    FROM public.sucursales s

    WHERE s.id_sucursal = NEW.id_sucursal

    FOR SHARE;


    IF v_sucursal_activa IS DISTINCT FROM true THEN

        RAISE EXCEPTION
            'La sucursal no existe o está desactivada.'
            USING ERRCODE = '23514';

    END IF;


    RETURN NEW;

END;
$function$;


-- Actualizar el trigger para detectar
-- modificaciones del atributo activo.

DROP TRIGGER trg_validar_existencia_sucursal
ON public.existencias_sucursal;


CREATE TRIGGER trg_validar_existencia_sucursal

BEFORE INSERT
OR UPDATE OF id_sucursal, id_tela, activo

ON public.existencias_sucursal

FOR EACH ROW

EXECUTE FUNCTION
    public.fn_validar_existencia_sucursal();


-- ============================================================
-- 5. ACTUALIZAR LA FUNCIÓN DE MODIFICACIÓN DE TELAS
-- ============================================================

CREATE OR REPLACE FUNCTION public.clv_actualizar_tela(

    p_id_tela integer,

    p_id_tipo_tela integer DEFAULT NULL,

    p_nombre text DEFAULT NULL,

    p_color text DEFAULT NULL,

    p_ancho numeric DEFAULT NULL,

    p_ids_sucursales integer[] DEFAULT NULL

)

RETURNS integer
LANGUAGE plpgsql
SET search_path TO ''

AS $function$
BEGIN

    -- Serializar modificaciones de una misma tela.

    PERFORM 1

    FROM public.telas AS t

    WHERE t.id_tela = p_id_tela

    FOR UPDATE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'La tela no existe.'
            USING ERRCODE = 'P0002';

    END IF;


    -- Verificar que exista algún dato para modificar.

    IF p_id_tipo_tela IS NULL
       AND p_nombre IS NULL
       AND p_color IS NULL
       AND p_ancho IS NULL
       AND p_ids_sucursales IS NULL THEN

        RAISE EXCEPTION
            'Debe proporcionar al menos un dato para modificar.'
            USING ERRCODE = '22023';

    END IF;


    -- Validar la lista de sucursales.

    IF p_ids_sucursales IS NOT NULL THEN

        IF EXISTS (

            SELECT 1
            FROM unnest(p_ids_sucursales) AS s(id)

            WHERE s.id IS NULL
               OR s.id <= 0

        ) THEN

            RAISE EXCEPTION
                'La lista de sucursales no es válida.'
                USING ERRCODE = '22023';

        END IF;


        IF cardinality(p_ids_sucursales) <> (

            SELECT count(DISTINCT s.id)
            FROM unnest(p_ids_sucursales) AS s(id)

        ) THEN

            RAISE EXCEPTION
                'La lista de sucursales contiene duplicados.'
                USING ERRCODE = '22023';

        END IF;

    END IF;


    -- Actualizar las características de la tela.

    UPDATE public.telas AS t

    SET

        id_tipo_tela = coalesce(
            p_id_tipo_tela, t.id_tipo_tela
        ),

        nombre = coalesce(p_nombre, t.nombre),

        color = coalesce(p_color, t.color),

        ancho = coalesce(p_ancho, t.ancho)

    WHERE t.id_tela = p_id_tela;


    -- Actualizar las asociaciones.

    IF p_ids_sucursales IS NOT NULL THEN


        -- Desactivar asociaciones retiradas.
        -- No eliminar sus registros.

        UPDATE public.existencias_sucursal AS e

        SET activo = false

        WHERE e.id_tela = p_id_tela

          AND e.activo = true

          AND NOT (
              e.id_sucursal = ANY(p_ids_sucursales)
          );


        -- Crear asociaciones nuevas.

        INSERT INTO public.existencias_sucursal (

            id_sucursal,
            id_tela,
            activo

        )

        SELECT

            s.id,
            p_id_tela,
            true

        FROM unnest(p_ids_sucursales) AS s(id)

        WHERE NOT EXISTS (

            SELECT 1

            FROM public.existencias_sucursal AS e

            WHERE e.id_tela = p_id_tela

              AND e.id_sucursal = s.id

        )

        ORDER BY s.id;


        -- Reactivar asociaciones existentes.

        UPDATE public.existencias_sucursal AS e

        SET activo = true

        WHERE e.id_tela = p_id_tela

          AND e.activo = false

          AND e.id_sucursal = ANY(p_ids_sucursales);


    END IF;


    RETURN p_id_tela;

END;
$function$;


-- ============================================================
-- 6. ACTUALIZAR LA FUNCIÓN DE CONSULTA DE TELAS
-- ============================================================

CREATE OR REPLACE FUNCTION public.clv_consultar_telas(

    p_pagina integer DEFAULT 1,

    p_limite integer DEFAULT 10,

    p_busqueda text DEFAULT NULL,

    p_id_tipo_tela integer DEFAULT NULL,

    p_activo boolean DEFAULT NULL,

    p_id_sucursal integer DEFAULT NULL,

    p_id_sucursal_autorizada integer DEFAULT NULL

)

RETURNS jsonb
LANGUAGE plpgsql
STABLE
SET search_path TO ''

AS $function$

DECLARE

    v_busqueda text := NULLIF(

        lower(
            btrim(
                regexp_replace(
                    p_busqueda,
                    '[[:space:]]+',
                    ' ',
                    'g'
                )
            )
        ),

        ''

    );

    v_resultado jsonb;

BEGIN


    IF p_pagina IS NULL
       OR p_pagina NOT BETWEEN 1 AND 1000000
       OR p_limite IS NULL
       OR p_limite NOT BETWEEN 1 AND 100 THEN

        RAISE EXCEPTION
            'Página o límite inválidos'
            USING ERRCODE = '22023';

    END IF;


    IF length(p_busqueda) > 150

       OR p_id_tipo_tela <= 0

       OR p_id_sucursal <= 0

       OR p_id_sucursal_autorizada <= 0 THEN

        RAISE EXCEPTION
            'Filtros inválidos'
            USING ERRCODE = '22023';

    END IF;


    IF p_id_sucursal_autorizada IS NOT NULL

       AND p_id_sucursal IS NOT NULL

       AND p_id_sucursal <> p_id_sucursal_autorizada THEN

        RAISE EXCEPTION
            'Sucursal fuera del alcance autorizado'
            USING ERRCODE = '42501';

    END IF;


    WITH filtradas AS (

        SELECT t.*

        FROM public.telas AS t

        WHERE

            (
                p_id_tipo_tela IS NULL
                OR t.id_tipo_tela = p_id_tipo_tela
            )

            AND (
                p_activo IS NULL
                OR t.activo = p_activo
            )

            AND (

                v_busqueda IS NULL

                OR strpos(
                    t.id_tela::text,
                    v_busqueda
                ) > 0

                OR strpos(
                    lower(
                        btrim(
                            regexp_replace(
                                t.nombre,
                                '[[:space:]]+',
                                ' ',
                                'g'
                            )
                        )
                    ),
                    v_busqueda
                ) > 0

                OR strpos(
                    lower(
                        btrim(
                            regexp_replace(
                                t.color,
                                '[[:space:]]+',
                                ' ',
                                'g'
                            )
                        )
                    ),
                    v_busqueda
                ) > 0

            )

            AND (

                p_id_sucursal_autorizada IS NULL

                OR EXISTS (

                    SELECT 1

                    FROM public.existencias_sucursal AS e

                    WHERE e.id_tela = t.id_tela

                      AND e.id_sucursal =
                          p_id_sucursal_autorizada

                      AND e.activo = true

                )

            )

            AND (

                p_id_sucursal IS NULL

                OR EXISTS (

                    SELECT 1

                    FROM public.existencias_sucursal AS e

                    WHERE e.id_tela = t.id_tela

                      AND e.id_sucursal = p_id_sucursal

                      AND e.activo = true

                )

            )

    ),

    paginadas AS (

        SELECT f.*

        FROM filtradas AS f

        ORDER BY f.nombre, f.id_tela

        LIMIT p_limite

        OFFSET (p_pagina::bigint - 1) * p_limite

    ),

    totales AS (

        SELECT count(*) AS total

        FROM filtradas

    )

    SELECT jsonb_build_object(

        'telas',

        COALESCE((

            SELECT jsonb_agg(

                jsonb_build_object(

                    'id_tela', t.id_tela,

                    'id_tipo_tela', t.id_tipo_tela,

                    'nombre', t.nombre,

                    'color', t.color,

                    'ancho', t.ancho,

                    'precio_venta', t.precio_venta,

                    'activo', t.activo,

                    'fecha_creacion', t.fecha_creacion,

                    'fecha_actualizacion',
                        t.fecha_actualizacion,

                    'tipo_tela',

                    jsonb_build_object(

                        'id_tipo_tela', tt.id_tipo_tela,

                        'nombre', tt.nombre,

                        'fecha_creacion',
                            tt.fecha_creacion

                    ),

                    'sucursales',

                    COALESCE((

                        SELECT jsonb_agg(

                            jsonb_build_object(

                                'id_sucursal',
                                    s.id_sucursal,

                                'nombre', s.nombre,

                                'activo', s.activo

                            )

                            ORDER BY s.id_sucursal

                        )

                        FROM public.existencias_sucursal AS e

                        JOIN public.sucursales AS s

                          ON s.id_sucursal = e.id_sucursal

                        WHERE e.id_tela = t.id_tela

                          AND e.activo = true

                          AND (

                              p_id_sucursal_autorizada IS NULL

                              OR e.id_sucursal =
                                  p_id_sucursal_autorizada

                          )

                    ), '[]'::jsonb)

                )

                ORDER BY t.nombre, t.id_tela

            )

            FROM paginadas AS t

            JOIN public.tipos_tela AS tt

              ON tt.id_tipo_tela = t.id_tipo_tela

        ), '[]'::jsonb),


        'paginacion',

        jsonb_build_object(

            'pagina', p_pagina,

            'limite', p_limite,

            'total', totales.total,

            'totalPaginas',

            ceil(
                totales.total::numeric / p_limite
            )::bigint

        )

    )

    INTO v_resultado

    FROM totales;


    RETURN v_resultado;

END;
$function$;


-- ============================================================
-- 7. SEGURIDAD Y PRIVILEGIOS
-- ============================================================

ALTER TABLE public.existencias_sucursal
ENABLE ROW LEVEL SECURITY;


REVOKE ALL PRIVILEGES

ON TABLE public.existencias_sucursal

FROM PUBLIC, anon, authenticated, service_role;


GRANT SELECT, INSERT, UPDATE

ON TABLE public.existencias_sucursal

TO service_role;


-- Restringir las funciones internas.

REVOKE EXECUTE ON FUNCTION

    public.fn_actualizar_fecha_existencia_sucursal(),

    public.fn_impedir_eliminacion_existencia_sucursal(),

    public.fn_validar_existencia_sucursal()

FROM PUBLIC, anon, authenticated;


GRANT EXECUTE ON FUNCTION

    public.fn_actualizar_fecha_existencia_sucursal(),

    public.fn_impedir_eliminacion_existencia_sucursal(),

    public.fn_validar_existencia_sucursal()

TO service_role;


-- Mantener las funciones RPC restringidas al backend.

REVOKE EXECUTE ON FUNCTION

    public.clv_actualizar_tela(
        integer, integer, text, text, numeric, integer[]
    ),

    public.clv_consultar_telas(
        integer, integer, text, integer,
        boolean, integer, integer
    )

FROM PUBLIC, anon, authenticated;


GRANT EXECUTE ON FUNCTION

    public.clv_actualizar_tela(
        integer, integer, text, text, numeric, integer[]
    ),

    public.clv_consultar_telas(
        integer, integer, text, integer,
        boolean, integer, integer
    )

TO service_role;


COMMIT;

-- ============================================================
-- FIN DE LA MIGRACIÓN 005
-- ============================================================
