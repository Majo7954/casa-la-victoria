
-- ============================================================
-- CASA LA VICTORIA
-- PRUEBAS DE INTEGRIDAD - OBJETIVO 4.4
-- GRUPO 04: SEGURIDAD Y REGRESION
-- 20 CASOS DE PRUEBA
-- ============================================================

DO $pruebas$

DECLARE

    v_total integer := 0;
    v_aprobadas integer := 0;
    v_fallidas integer := 0;

    v_resultados jsonb := '[]'::jsonb;

    v_caso record;

    v_error text;
    v_mensaje text;
    v_detalle text;

    v_condicion boolean;
    v_aprobada boolean;

    v_respuesta jsonb;

    v_sucursal integer;
    v_otra_sucursal integer;

    v_asociaciones_antes bigint;
    v_asociaciones_despues bigint;

    v_estado_inicial jsonb;
    v_estado_final jsonb;

BEGIN

    -- ========================================================
    -- 1. VERIFICAR DATOS DE REFERENCIA
    -- ========================================================

    SELECT id_sucursal
    INTO v_sucursal
    FROM public.sucursales
    WHERE activo = true
    ORDER BY id_sucursal
    LIMIT 1;

    SELECT id_sucursal
    INTO v_otra_sucursal
    FROM public.sucursales
    WHERE activo = true
      AND id_sucursal <> v_sucursal
    ORDER BY id_sucursal
    LIMIT 1;

    IF v_sucursal IS NULL
       OR v_otra_sucursal IS NULL THEN

        RAISE EXCEPTION
            'No existen suficientes sucursales activas.';

    END IF;


    SELECT COUNT(*)
    INTO v_asociaciones_antes
    FROM public.existencias_sucursal;


    SELECT jsonb_build_object(
        'usuarios',
            (SELECT count(*) FROM public.usuarios),
        'sucursales',
            (SELECT count(*) FROM public.sucursales),
        'telas',
            (SELECT count(*) FROM public.telas),
        'asociaciones',
            (SELECT count(*) FROM public.existencias_sucursal),
        'proveedores',
            (SELECT count(*) FROM public.proveedores),
        'recepciones',
            (SELECT count(*) FROM public.recepciones),
        'detalles',
            (SELECT count(*) FROM public.detalles_recepcion),
        'rollos',
            (SELECT count(*) FROM public.rollos),
        'movimientos',
            (SELECT count(*) FROM public.movimientos_existencias),
        'ajustes',
            (SELECT count(*) FROM public.ajustes_existencias),
        'descartes',
            (SELECT count(*) FROM public.descartes)
    )
    INTO v_estado_inicial;


    -- ========================================================
    -- 2. SUBTRANSACCION DE PRUEBAS
    -- ========================================================

    BEGIN

        -- ====================================================
        -- 3. PRUEBAS DE ACCESO EFECTIVO
        -- ====================================================

        FOR v_caso IN

            SELECT *
            FROM (
                VALUES

                -- PS-01: Anon sin acceso a proveedores.

                (
                    'PS-01',
                    'Impedir consulta de proveedores por anon',
                    'anon',
                    'SELECT * FROM public.proveedores LIMIT 0',
                    '42501'::text
                ),

                -- PS-02: Authenticated sin acceso a rollos.

                (
                    'PS-02',
                    'Impedir consulta de rollos por authenticated',
                    'authenticated',
                    'SELECT * FROM public.rollos LIMIT 0',
                    '42501'
                ),

                -- PS-03: Precios de compra protegidos.

                (
                    'PS-03',
                    'Impedir consulta directa de precios de compra',
                    'authenticated',
                    'SELECT precio_compra_total
                     FROM public.detalles_recepcion LIMIT 0',
                    '42501'
                ),

                -- PS-04: Anon sin acceso a RPC de recepcion.

                (
                    'PS-04',
                    'Impedir registro de recepcion por anon',
                    'anon',
                    $sql$
                    SELECT public.clv_registrar_recepcion(
                        NULL::uuid,
                        1,
                        1,
                        CURRENT_DATE,
                        '[]'::jsonb,
                        NULL::uuid,
                        NULL::text,
                        NULL::text
                    )
                    $sql$,
                    '42501'
                ),

                -- PS-05: Ajustes protegidos.

                (
                    'PS-05',
                    'Impedir ajustes por authenticated',
                    'authenticated',
                    $sql$
                    SELECT public.clv_registrar_ajuste(
                        NULL::uuid,
                        1,
                        1,
                        10::numeric,
                        'Prueba',
                        NULL::text
                    )
                    $sql$,
                    '42501'
                ),

                -- PS-06: Descartes protegidos.

                (
                    'PS-06',
                    'Impedir descartes por authenticated',
                    'authenticated',
                    $sql$
                    SELECT public.clv_registrar_descarte(
                        NULL::uuid,
                        1,
                        1,
                        1::numeric,
                        1,
                        NULL::text
                    )
                    $sql$,
                    '42501'
                ),

                -- PS-07: Consulta autorizada del backend.

                (
                    'PS-07',
                    'Permitir consulta de rollos por service_role',
                    'service_role',
                    'SELECT * FROM public.rollos LIMIT 0',
                    NULL
                ),

                -- PS-08: Impedir modificaciones directas.

                (
                    'PS-08',
                    'Impedir modificacion directa de saldos',
                    'service_role',
                    'UPDATE public.rollos
                     SET metros_disponibles = 0
                     WHERE false',
                    '42501'
                ),

                -- PS-09: Impedir eliminacion directa.

                (
                    'PS-09',
                    'Impedir eliminacion directa de recepciones',
                    'service_role',
                    'DELETE FROM public.recepciones
                     WHERE false',
                    '42501'
                ),

                -- PS-10: Impedir inserciones directas.

                (
                    'PS-10',
                    'Impedir insercion directa de movimientos',
                    'service_role',
                    $sql$
                    INSERT INTO public.movimientos_existencias (
                        id_rollo,
                        id_usuario,
                        tipo_movimiento,
                        variacion_metros,
                        saldo_anterior,
                        saldo_resultante
                    )
                    SELECT
                        NULL::integer,
                        NULL::uuid,
                        'RECEPCION',
                        10::numeric,
                        0::numeric,
                        10::numeric
                    WHERE false
                    $sql$,
                    '42501'
                ),

                -- PS-11: Proteger funcion interna.

                (
                    'PS-11',
                    'Impedir ejecucion de funcion interna de recepcion',
                    'service_role',
                    $sql$
                    SELECT public.clv_registrar_recepcion_interna(
                        NULL::uuid,
                        1,
                        1,
                        CURRENT_DATE,
                        '[]'::jsonb,
                        NULL::uuid,
                        NULL::text,
                        NULL::text,
                        NULL::text
                    )
                    $sql$,
                    '42501'
                ),

                -- PS-12: Proteger funcion auxiliar.

                (
                    'PS-12',
                    'Impedir ejecucion directa de aplicar movimiento',
                    'service_role',
                    $sql$
                    SELECT public.clv_aplicar_movimiento(
                        NULL::uuid,
                        1,
                        1,
                        'OPERACION_INVALIDA',
                        1::numeric
                    )
                    $sql$,
                    '42501'
                ),

                -- PR-04: Consulta de sucursales.

                (
                    'PR-04',
                    'Permitir consulta de sucursales por backend',
                    'service_role',
                    'SELECT * FROM public.sucursales LIMIT 1',
                    NULL
                )

            ) AS casos (
                codigo,
                descripcion,
                rol,
                sentencia,
                esperado
            )

            ORDER BY codigo

        LOOP

            v_error := NULL;
            v_mensaje := NULL;

            BEGIN

                -- Cambiar al rol tecnico que se desea evaluar.

                EXECUTE format(
                    'SET LOCAL ROLE %I',
                    v_caso.rol
                );

                -- Ejecutar la operacion evaluada.

                EXECUTE v_caso.sentencia;

                -- Restaurar el rol administrativo.

                EXECUTE 'RESET ROLE';

                -- Revertir cualquier operacion exitosa.

                RAISE EXCEPTION USING
                    ERRCODE = 'ZX004',
                    MESSAGE = 'Operacion ejecutada sin error';

            EXCEPTION

                WHEN SQLSTATE 'ZX004' THEN

                    v_error := NULL;
                    v_mensaje :=
                        'Operacion ejecutada sin error';

                WHEN OTHERS THEN

                    GET STACKED DIAGNOSTICS
                        v_error = RETURNED_SQLSTATE,
                        v_mensaje = MESSAGE_TEXT;

            END;


            -- Restauracion adicional del rol.

            EXECUTE 'RESET ROLE';


            -- Evaluar resultado.

            v_aprobada :=
                v_error IS NOT DISTINCT FROM
                v_caso.esperado;


            v_total := v_total + 1;

            IF v_aprobada THEN
                v_aprobadas := v_aprobadas + 1;
            ELSE
                v_fallidas := v_fallidas + 1;
            END IF;


            v_resultados := v_resultados ||

                jsonb_build_array(

                    jsonb_build_object(
                        'codigo', v_caso.codigo,
                        'descripcion', v_caso.descripcion,
                        'rol_evaluado', v_caso.rol,
                        'resultado',
                            CASE WHEN v_aprobada
                                THEN 'APROBADA'
                                ELSE 'FALLIDA'
                            END,
                        'error_esperado', v_caso.esperado,
                        'error_obtenido', v_error,
                        'detalle', v_mensaje
                    )

                );

        END LOOP;


        -- ====================================================
        -- 4. PRUEBAS DE CONFIGURACION Y REGRESION
        -- ====================================================

        FOR v_caso IN

            SELECT *
            FROM (
                VALUES

                -- PS-13: RLS en todas las tablas.

                (
                    'PS-13',
                    'Verificar RLS en las 16 tablas',
                    'postgres',
                    $sql$
                    SELECT
                        COUNT(*) = 16
                        AND bool_and(c.relrowsecurity)
                    FROM pg_class c
                    JOIN pg_namespace n
                      ON n.oid = c.relnamespace
                    WHERE n.nspname = 'public'
                      AND c.relkind IN ('r', 'p')
                    $sql$
                ),

                -- PS-14: Seguridad de funciones.

                (
                    'PS-14',
                    'Verificar privilegios de las 41 funciones',
                    'postgres',
                    $sql$
                    SELECT
                        COUNT(*) = 41

                        AND COUNT(*) FILTER (
                            WHERE has_function_privilege(
                                'anon', p.oid, 'EXECUTE'
                            )
                        ) = 0

                        AND COUNT(*) FILTER (
                            WHERE has_function_privilege(
                                'authenticated',
                                p.oid,
                                'EXECUTE'
                            )
                        ) = 0

                        AND COUNT(*) FILTER (
                            WHERE has_function_privilege(
                                'service_role',
                                p.oid,
                                'EXECUTE'
                            )
                        ) = 37

                        AND COUNT(*) FILTER (
                            WHERE p.prosecdef
                        ) = 7

                    FROM pg_proc p

                    JOIN pg_namespace n
                      ON n.oid = p.pronamespace

                    WHERE n.nspname = 'public'
                      AND p.prokind = 'f'
                    $sql$
                ),

                -- PR-01: Consulta general de telas.

                (
                    'PR-01',
                    'Conservar consulta general de telas',
                    'service_role',
                    $sql$
                    SELECT

                        jsonb_typeof(
                            respuesta -> 'telas'
                        ) = 'array'

                        AND jsonb_typeof(
                            respuesta -> 'paginacion'
                        ) = 'object'

                        AND (
                            respuesta -> 'paginacion'
                            ->> 'total'
                        )::integer = (
                            SELECT count(*)
                            FROM public.telas
                            WHERE activo = true
                        )

                    FROM (
                        SELECT public.clv_consultar_telas(
                            1,
                            100,
                            NULL::text,
                            NULL::integer,
                            true,
                            NULL::integer,
                            NULL::integer
                        ) AS respuesta
                    ) AS consulta
                    $sql$
                ),

                -- PR-02: Consulta de sucursal autorizada.

                (
                    'PR-02',
                    'Conservar consulta de telas por sucursal',
                    'service_role',
                    format(
                        $sql$
                        WITH consulta AS (

                            SELECT public.clv_consultar_telas(
                                1,
                                100,
                                NULL::text,
                                NULL::integer,
                                true,
                                %1$s,
                                %1$s
                            ) AS respuesta

                        )

                        SELECT

                            jsonb_typeof(
                                respuesta -> 'telas'
                            ) = 'array'

                            AND (
                                respuesta -> 'paginacion'
                                ->> 'total'
                            )::integer = (

                                SELECT count(*)

                                FROM public.telas t

                                JOIN public.existencias_sucursal e
                                  ON e.id_tela = t.id_tela

                                WHERE e.id_sucursal = %1$s
                                  AND e.activo = true
                                  AND t.activo = true

                            )

                            AND NOT EXISTS (

                                SELECT 1

                                FROM jsonb_array_elements(
                                    respuesta -> 'telas'
                                ) AS elemento(tela)

                                WHERE NOT EXISTS (

                                    SELECT 1
                                    FROM public.existencias_sucursal e

                                    WHERE e.id_tela =
                                        (elemento.tela
                                            ->> 'id_tela')::integer

                                      AND e.id_sucursal = %1$s
                                      AND e.activo = true

                                )

                            )

                        FROM consulta
                        $sql$,
                        v_sucursal
                    )
                ),

                -- PR-05: Consulta de usuarios.

                (
                    'PR-05',
                    'Conservar RPC de consulta de usuarios',
                    'service_role',
                    $sql$
                    SELECT respuesta IS NOT NULL

                        AND jsonb_typeof(
                            to_jsonb(respuesta)
                        ) IN ('object', 'array')

                    FROM (

                        SELECT public.clv_consultar_usuarios(
                            1,
                            10,
                            NULL::text,
                            NULL::text,
                            NULL::bigint,
                            NULL::text
                        ) AS respuesta

                    ) AS consulta
                    $sql$
                ),

                -- PR-06: Conservacion de asociaciones.

                (
                    'PR-06',
                    'Conservar asociaciones tela-sucursal',
                    'postgres',
                    format(
                        $sql$
                        SELECT

                            COUNT(*) = %s

                            AND NOT EXISTS (

                                SELECT 1

                                FROM public.existencias_sucursal e

                                LEFT JOIN public.telas t
                                  ON t.id_tela = e.id_tela

                                LEFT JOIN public.sucursales s
                                  ON s.id_sucursal = e.id_sucursal

                                WHERE t.id_tela IS NULL
                                   OR s.id_sucursal IS NULL

                            )

                        FROM public.existencias_sucursal
                        $sql$,
                        v_asociaciones_antes
                    )
                )

            ) AS casos (
                codigo,
                descripcion,
                rol,
                sentencia
            )

            ORDER BY codigo

        LOOP

            v_error := NULL;
            v_mensaje := NULL;
            v_condicion := NULL;

            BEGIN

                EXECUTE format(
                    'SET LOCAL ROLE %I',
                    v_caso.rol
                );

                EXECUTE v_caso.sentencia
                INTO v_condicion;

                EXECUTE 'RESET ROLE';

            EXCEPTION WHEN OTHERS THEN

                GET STACKED DIAGNOSTICS
                    v_error = RETURNED_SQLSTATE,
                    v_mensaje = MESSAGE_TEXT;

            END;


            EXECUTE 'RESET ROLE';


            v_aprobada :=
                v_error IS NULL
                AND v_condicion IS TRUE;


            v_total := v_total + 1;

            IF v_aprobada THEN

                v_aprobadas := v_aprobadas + 1;

                v_detalle :=
                    'Condicion verificada correctamente';

            ELSE

                v_fallidas := v_fallidas + 1;

                v_detalle := COALESCE(
                    v_error || ': ' || v_mensaje,
                    'La condicion esperada no se cumple'
                );

            END IF;


            v_resultados := v_resultados ||

                jsonb_build_array(

                    jsonb_build_object(
                        'codigo', v_caso.codigo,
                        'descripcion', v_caso.descripcion,
                        'rol_evaluado', v_caso.rol,
                        'resultado',
                            CASE WHEN v_aprobada
                                THEN 'APROBADA'
                                ELSE 'FALLIDA'
                            END,
                        'detalle', v_detalle
                    )

                );

        END LOOP;


        -- ====================================================
        -- 5. PR-03: IMPEDIR CONSULTA FUERA DEL ALCANCE
        -- ====================================================

        v_error := NULL;
        v_mensaje := NULL;

        BEGIN

            EXECUTE 'SET LOCAL ROLE service_role';

            PERFORM public.clv_consultar_telas(
                1,
                100,
                NULL::text,
                NULL::integer,
                true,
                v_otra_sucursal,
                v_sucursal
            );

            EXECUTE 'RESET ROLE';

            RAISE EXCEPTION USING
                ERRCODE = 'ZX004',
                MESSAGE =
                    'Consulta fuera del alcance aceptada';

        EXCEPTION

            WHEN SQLSTATE 'ZX004' THEN

                v_error := NULL;
                v_mensaje :=
                    'Consulta fuera del alcance aceptada';

            WHEN OTHERS THEN

                GET STACKED DIAGNOSTICS
                    v_error = RETURNED_SQLSTATE,
                    v_mensaje = MESSAGE_TEXT;

        END;


        EXECUTE 'RESET ROLE';


        v_aprobada :=
            v_error IS NOT DISTINCT FROM '42501';


        v_total := v_total + 1;

        IF v_aprobada THEN
            v_aprobadas := v_aprobadas + 1;
        ELSE
            v_fallidas := v_fallidas + 1;
        END IF;


        v_resultados := v_resultados ||

            jsonb_build_array(

                jsonb_build_object(

                    'codigo', 'PR-03',

                    'descripcion',
                        'Impedir consulta fuera del alcance autorizado',

                    'rol_evaluado', 'service_role',

                    'resultado',
                        CASE WHEN v_aprobada
                            THEN 'APROBADA'
                            ELSE 'FALLIDA'
                        END,

                    'error_esperado', '42501',

                    'error_obtenido', v_error,

                    'detalle', v_mensaje

                )

            );


        -- ====================================================
        -- 6. REVERSIÓN CONTROLADA
        -- ====================================================

        RAISE EXCEPTION USING

            ERRCODE = 'ZX001',

            MESSAGE =
                'FIN CONTROLADO DE PRUEBAS - REVERTIR CAMBIOS';


    EXCEPTION

        WHEN SQLSTATE 'ZX001' THEN

            RAISE NOTICE
                'Cambios de prueba revertidos correctamente';

    END;


    EXECUTE 'RESET ROLE';


    -- ========================================================
    -- 7. VERIFICAR ESTADO FINAL
    -- ========================================================

    SELECT COUNT(*)
    INTO v_asociaciones_despues
    FROM public.existencias_sucursal;


    SELECT jsonb_build_object(
        'usuarios',
            (SELECT count(*) FROM public.usuarios),
        'sucursales',
            (SELECT count(*) FROM public.sucursales),
        'telas',
            (SELECT count(*) FROM public.telas),
        'asociaciones',
            (SELECT count(*) FROM public.existencias_sucursal),
        'proveedores',
            (SELECT count(*) FROM public.proveedores),
        'recepciones',
            (SELECT count(*) FROM public.recepciones),
        'detalles',
            (SELECT count(*) FROM public.detalles_recepcion),
        'rollos',
            (SELECT count(*) FROM public.rollos),
        'movimientos',
            (SELECT count(*) FROM public.movimientos_existencias),
        'ajustes',
            (SELECT count(*) FROM public.ajustes_existencias),
        'descartes',
            (SELECT count(*) FROM public.descartes)
    )
    INTO v_estado_final;


    IF v_estado_final IS DISTINCT FROM v_estado_inicial

       OR v_asociaciones_antes <>
          v_asociaciones_despues

    THEN

        RAISE EXCEPTION
            'Se detectaron diferencias en el estado final.';

    END IF;


    -- ========================================================
    -- 8. INFORME FINAL
    -- ========================================================

    RAISE EXCEPTION USING

        ERRCODE = 'ZX002',

        MESSAGE = 'INFORME CONTROLADO DE PRUEBAS',

        DETAIL = jsonb_pretty(

            jsonb_build_object(

                'grupo', 'SEGURIDAD Y REGRESION',

                'total_esperado', 20,

                'total', v_total,

                'aprobadas', v_aprobadas,

                'fallidas', v_fallidas,

                'porcentaje_aprobacion',
                    round(
                        100.0 * v_aprobadas /
                        NULLIF(v_total, 0),
                        2
                    ),

                'ejecucion_completa',
                    v_total = 20,

                'datos_prueba_revertidos', true,

                'estado_inicial', v_estado_inicial,

                'estado_final', v_estado_final,

                'resultados_individuales',

                    (
                        SELECT jsonb_agg(
                            elemento
                            ORDER BY elemento ->> 'codigo'
                        )
                        FROM jsonb_array_elements(
                            v_resultados
                        ) AS t(elemento)
                    )

            )

        );

END;

$pruebas$;

-- ============================================================
-- FIN CONTROLADO DE PRUEBAS
-- ============================================================
