
-- ============================================================
-- CASA LA VICTORIA
-- PRUEBAS DE INTEGRIDAD - OBJETIVO 4.4
-- GRUPO 01: PROVEEDORES Y VALIDACIONES DECIMALES
-- VERSIÓN CORREGIDA: SIN TABLAS TEMPORALES
-- ============================================================

DO $pruebas$

DECLARE

    -- Contadores generales.

    v_total integer := 0;
    v_aprobadas integer := 0;
    v_fallidas integer := 0;

    -- Variables para datos de prueba.

    v_id_proveedor integer;

    v_prefijo text :=
        'PRUEBA44_' ||
        replace(gen_random_uuid()::text, '-', '');

    v_nombre text;
    v_nit text;

    -- Variables para ejecutar casos de prueba.

    v_caso record;

    v_error text;
    v_mensaje text;

    v_condicion boolean;
    v_aprobada boolean;

    v_detalle text;

    -- Resultados almacenados en memoria.

    v_resultados jsonb := '[]'::jsonb;

    v_informe jsonb;

    -- Cambiar a true únicamente si Supabase
    -- no muestra los mensajes NOTICE.

    v_mostrar_como_excepcion boolean := false;

BEGIN

    RAISE NOTICE
        '============================================================';

    RAISE NOTICE
        'CASA LA VICTORIA - PRUEBAS DE INTEGRIDAD 4.4';

    RAISE NOTICE
        'GRUPO 01: PROVEEDORES Y VALIDACIONES DECIMALES';

    RAISE NOTICE
        '============================================================';


    v_nombre := v_prefijo || ' Textiles Bolivia';

    v_nit := v_prefijo || '_NIT';


    -- ========================================================
    -- SUBTRANSACCIÓN DE PRUEBAS
    -- Todos los cambios realizados dentro de este bloque
    -- serán revertidos mediante una excepción controlada.
    -- ========================================================

    BEGIN

        -- ====================================================
        -- 1. PI-P01: REGISTRAR PROVEEDOR VÁLIDO
        -- ====================================================

        v_total := v_total + 1;

        v_error := NULL;
        v_mensaje := NULL;

        BEGIN

            INSERT INTO public.proveedores (
                razon_social,
                nit
            )
            VALUES (
                v_nombre,
                v_nit
            )
            RETURNING id_proveedor
            INTO v_id_proveedor;

        EXCEPTION WHEN OTHERS THEN

            GET STACKED DIAGNOSTICS

                v_error = RETURNED_SQLSTATE,

                v_mensaje = MESSAGE_TEXT;

        END;


        IF v_error IS NULL
           AND v_id_proveedor IS NOT NULL THEN

            v_aprobadas := v_aprobadas + 1;

            v_detalle :=
                'Proveedor registrado correctamente';

            v_resultados := v_resultados ||
                jsonb_build_array(
                    jsonb_build_object(
                        'codigo', 'PI-P01',
                        'descripcion',
                            'Registrar proveedor válido',
                        'resultado', 'APROBADA',
                        'detalle', v_detalle
                    )
                );

            RAISE NOTICE
                'PI-P01 | APROBADA | %',
                v_detalle;

        ELSE

            v_fallidas := v_fallidas + 1;

            v_detalle := format(
                'SQLSTATE: %s | %s',
                COALESCE(v_error, 'Sin código'),
                COALESCE(v_mensaje, 'Sin ID generado')
            );

            v_resultados := v_resultados ||
                jsonb_build_array(
                    jsonb_build_object(
                        'codigo', 'PI-P01',
                        'descripcion',
                            'Registrar proveedor válido',
                        'resultado', 'FALLIDA',
                        'detalle', v_detalle
                    )
                );

            RAISE NOTICE
                'PI-P01 | FALLIDA | %',
                v_detalle;

        END IF;


        -- Las pruebas siguientes dependen de este proveedor.

        IF v_id_proveedor IS NULL THEN

            RAISE EXCEPTION
                'No se pudo crear el proveedor base: %',
                v_detalle;

        END IF;


        -- ====================================================
        -- 2. PRUEBAS DE PROVEEDORES: PI-P02 A PI-P22
        --
        -- Modos de ejecución:
        --
        -- SQL:
        --   Ejecutar una operación y verificar su SQLSTATE.
        --
        -- CONDICION:
        --   Ejecutar una consulta que devuelve un booleano.
        -- ====================================================

        FOR v_caso IN

            SELECT *

            FROM (

                VALUES

                -- ============================================
                -- PI-P02: Estado activo predeterminado
                -- ============================================

                (
                    'PI-P02',

                    'Proveedor activo de forma predeterminada',

                    'CONDICION',

                    format(
                        'SELECT activo
                         FROM public.proveedores
                         WHERE id_proveedor = %s',
                        v_id_proveedor
                    ),

                    NULL::text
                ),


                -- ============================================
                -- PI-P03: Fechas automáticas
                -- ============================================

                (
                    'PI-P03',

                    'Asignación automática de fechas',

                    'CONDICION',

                    format(
                        'SELECT
                            fecha_creacion IS NOT NULL
                            AND fecha_actualizacion IS NOT NULL
                            AND fecha_actualizacion >= fecha_creacion
                         FROM public.proveedores
                         WHERE id_proveedor = %s',
                        v_id_proveedor
                    ),

                    NULL
                ),


                -- ============================================
                -- PI-P04: Razón social nula
                -- ============================================

                (
                    'PI-P04',

                    'Rechazar razón social nula',

                    'SQL',

                    'INSERT INTO public.proveedores
                        (razon_social)
                     VALUES (NULL)',

                    '23502'
                ),


                -- ============================================
                -- PI-P05: Razón social vacía
                -- ============================================

                (
                    'PI-P05',

                    'Rechazar razón social vacía',

                    'SQL',

                    'INSERT INTO public.proveedores
                        (razon_social)
                     VALUES ('''')',

                    '23514'
                ),


                -- ============================================
                -- PI-P06: Razón social con espacios
                -- ============================================

                (
                    'PI-P06',

                    'Rechazar razón social formada por espacios',

                    'SQL',

                    'INSERT INTO public.proveedores
                        (razon_social)
                     VALUES (''     '')',

                    '23514'
                ),


                -- ============================================
                -- PI-P07: Razón social duplicada
                -- ============================================

                (
                    'PI-P07',

                    'Rechazar razón social duplicada',

                    'SQL',

                    format(
                        'INSERT INTO public.proveedores
                            (razon_social)
                         VALUES (%L)',
                        v_nombre
                    ),

                    '23505'
                ),


                -- ============================================
                -- PI-P08: Duplicado normalizado
                -- ============================================

                (
                    'PI-P08',

                    'Rechazar duplicado con mayúsculas y espacios',

                    'SQL',

                    format(
                        'INSERT INTO public.proveedores
                            (razon_social)
                         VALUES (%L)',

                        '   ' ||
                        upper(v_prefijo) ||
                        '    TEXTILES    BOLIVIA   '
                    ),

                    '23505'
                ),


                -- ============================================
                -- PI-P09: NIT duplicado
                -- ============================================

                (
                    'PI-P09',

                    'Rechazar NIT duplicado',

                    'SQL',

                    format(
                        'INSERT INTO public.proveedores
                            (razon_social, nit)
                         VALUES (%L, %L)',

                        v_prefijo || ' Proveedor diferente',

                        v_nit
                    ),

                    '23505'
                ),


                -- ============================================
                -- PI-P10: NIT opcional
                -- ============================================

                (
                    'PI-P10',

                    'Permitir proveedores diferentes sin NIT',

                    'SQL',

                    format(
                        'INSERT INTO public.proveedores
                            (razon_social, nit)
                         VALUES
                            (%L, NULL),
                            (%L, NULL)',

                        v_prefijo || ' Sin NIT A',

                        v_prefijo || ' Sin NIT B'
                    ),

                    NULL
                ),


                -- ============================================
                -- PI-P11: Normalización de datos
                -- ============================================

                (
                    'PI-P11',

                    'Normalizar campos y convertir opcionales vacíos a NULL',

                    'CONDICION',

                    format(
                        'WITH proveedor_insertado AS (

                            INSERT INTO public.proveedores (
                                razon_social,
                                nit,
                                persona_contacto,
                                telefono,
                                correo,
                                direccion,
                                observaciones
                            )
                            VALUES (
                                %L,
                                %L,
                                %L,
                                %L,
                                %L,
                                %L,
                                %L
                            )

                            RETURNING *

                        )

                        SELECT

                            razon_social = %L

                            AND nit IS NULL

                            AND persona_contacto = %L

                            AND telefono = %L

                            AND correo = %L

                            AND direccion IS NULL

                            AND observaciones IS NULL

                        FROM proveedor_insertado',

                        '   ' || v_prefijo || '   Normalizado   ',

                        '    ',

                        '  Persona   de   Prueba  ',

                        '   70000000   ',

                        '  PRUEBA@EXAMPLE.COM  ',

                        '   ',

                        '   ',

                        v_prefijo || ' Normalizado',

                        'Persona de Prueba',

                        '70000000',

                        'prueba@example.com'
                    ),

                    NULL
                ),


                -- ============================================
                -- PI-P12: Actualización de proveedor
                -- ============================================

                (
                    'PI-P12',

                    'Modificar información del proveedor',

                    'SQL',

                    format(
                        'UPDATE public.proveedores
                         SET telefono = %L
                         WHERE id_proveedor = %s',

                        '71111111',

                        v_id_proveedor
                    ),

                    NULL
                ),


                -- ============================================
                -- PI-P13: Persistencia de modificación
                -- ============================================

                (
                    'PI-P13',

                    'Conservar los datos modificados',

                    'CONDICION',

                    format(
                        'SELECT telefono = %L
                         FROM public.proveedores
                         WHERE id_proveedor = %s',

                        '71111111',

                        v_id_proveedor
                    ),

                    NULL
                ),


                -- ============================================
                -- PI-P14: Fecha de actualización automática
                -- ============================================

                (
                    'PI-P14',

                    'Actualizar automáticamente fecha_actualizacion',

                    'CONDICION',

                    format(
                        'WITH proveedor_actualizado AS (

                            UPDATE public.proveedores

                            SET fecha_actualizacion =
                                now() - interval ''1 day''

                            WHERE id_proveedor = %s

                            RETURNING
                                fecha_creacion,
                                fecha_actualizacion

                        )

                        SELECT

                            fecha_actualizacion IS NOT NULL

                            AND fecha_actualizacion >= fecha_creacion

                            AND fecha_actualizacion >= now()

                        FROM proveedor_actualizado',

                        v_id_proveedor
                    ),

                    NULL
                ),


                -- ============================================
                -- PI-P15: Desactivar proveedor
                -- ============================================

                (
                    'PI-P15',

                    'Permitir desactivación de proveedor',

                    'SQL',

                    format(
                        'UPDATE public.proveedores
                         SET activo = false
                         WHERE id_proveedor = %s',

                        v_id_proveedor
                    ),

                    NULL
                ),


                -- ============================================
                -- PI-P16: Estado inactivo
                -- ============================================

                (
                    'PI-P16',

                    'Conservar proveedor desactivado',

                    'CONDICION',

                    format(
                        'SELECT activo = false
                         FROM public.proveedores
                         WHERE id_proveedor = %s',

                        v_id_proveedor
                    ),

                    NULL
                ),


                -- ============================================
                -- PI-P17: Nombre duplicado de proveedor
                -- inactivo
                -- ============================================

                (
                    'PI-P17',

                    'Rechazar razón social de proveedor inactivo',

                    'SQL',

                    format(
                        'INSERT INTO public.proveedores
                            (razon_social)
                         VALUES (%L)',

                        v_nombre
                    ),

                    '23505'
                ),


                -- ============================================
                -- PI-P18: NIT duplicado de proveedor
                -- inactivo
                -- ============================================

                (
                    'PI-P18',

                    'Rechazar NIT de proveedor inactivo',

                    'SQL',

                    format(
                        'INSERT INTO public.proveedores
                            (razon_social, nit)
                         VALUES (%L, %L)',

                        v_prefijo || ' Otro proveedor',

                        v_nit
                    ),

                    '23505'
                ),


                -- ============================================
                -- PI-P19: Reactivación
                -- ============================================

                (
                    'PI-P19',

                    'Permitir reactivación de proveedor',

                    'SQL',

                    format(
                        'UPDATE public.proveedores
                         SET activo = true
                         WHERE id_proveedor = %s',

                        v_id_proveedor
                    ),

                    NULL
                ),


                -- ============================================
                -- PI-P20: Estado reactivado
                -- ============================================

                (
                    'PI-P20',

                    'Conservar proveedor reactivado',

                    'CONDICION',

                    format(
                        'SELECT activo = true
                         FROM public.proveedores
                         WHERE id_proveedor = %s',

                        v_id_proveedor
                    ),

                    NULL
                ),


                -- ============================================
                -- PI-P21: Eliminación física
                -- ============================================

                (
                    'PI-P21',

                    'Impedir eliminación física del proveedor',

                    'SQL',

                    format(
                        'DELETE FROM public.proveedores
                         WHERE id_proveedor = %s',

                        v_id_proveedor
                    ),

                    '23514'
                ),


                -- ============================================
                -- PI-P22: Conservación del proveedor
                -- ============================================

                (
                    'PI-P22',

                    'Conservar proveedor tras eliminación rechazada',

                    'CONDICION',

                    format(
                        'SELECT EXISTS (
                            SELECT 1
                            FROM public.proveedores
                            WHERE id_proveedor = %s
                        )',

                        v_id_proveedor
                    ),

                    NULL
                )

            ) AS casos (
                codigo,
                descripcion,
                modo,
                sentencia,
                error_esperado
            )

            ORDER BY codigo

        LOOP

            v_total := v_total + 1;

            v_error := NULL;
            v_mensaje := NULL;
            v_condicion := NULL;
            v_aprobada := false;


            -- Ejecutar cada prueba en un bloque protegido.

            BEGIN

                IF v_caso.modo = 'CONDICION' THEN

                    EXECUTE v_caso.sentencia
                    INTO v_condicion;

                ELSE

                    EXECUTE v_caso.sentencia;

                END IF;


            EXCEPTION WHEN OTHERS THEN

                GET STACKED DIAGNOSTICS

                    v_error = RETURNED_SQLSTATE,

                    v_mensaje = MESSAGE_TEXT;

            END;


            -- Evaluar el resultado.

            IF v_caso.modo = 'CONDICION' THEN

                v_aprobada :=
                    v_error IS NULL
                    AND v_condicion IS TRUE;

            ELSE

                v_aprobada :=
                    v_error IS NOT DISTINCT FROM
                    v_caso.error_esperado;

            END IF;


            -- Registrar resultado individual.

            IF v_aprobada THEN

                v_aprobadas := v_aprobadas + 1;

                v_detalle := COALESCE(
                    v_error || ': ' || v_mensaje,
                    'Condición u operación verificada'
                );

            ELSE

                v_fallidas := v_fallidas + 1;

                v_detalle := format(
                    'Esperado: %s | Obtenido: %s | %s',

                    CASE

                        WHEN v_caso.modo = 'CONDICION'
                            THEN 'TRUE'

                        ELSE COALESCE(
                            v_caso.error_esperado,
                            'Sin error'
                        )

                    END,

                    COALESCE(

                        v_error,

                        CASE

                            WHEN v_caso.modo = 'CONDICION'
                                THEN COALESCE(
                                    v_condicion::text,
                                    'NULL'
                                )

                            ELSE 'Sin error'

                        END

                    ),

                    COALESCE(v_mensaje, '')
                );

            END IF;


            v_resultados := v_resultados ||

                jsonb_build_array(

                    jsonb_build_object(

                        'codigo', v_caso.codigo,

                        'descripcion', v_caso.descripcion,

                        'resultado',

                            CASE
                                WHEN v_aprobada
                                    THEN 'APROBADA'
                                ELSE 'FALLIDA'
                            END,

                        'detalle', v_detalle

                    )

                );


            RAISE NOTICE
                '% | % | % | %',

                v_caso.codigo,

                CASE
                    WHEN v_aprobada
                        THEN 'APROBADA'
                    ELSE 'FALLIDA'
                END,

                v_caso.descripcion,

                v_detalle;

        END LOOP;


        -- ====================================================
        -- 3. PRUEBAS DE VALIDACIONES DECIMALES
        -- PI-DEC01 A PI-DEC13
        -- ====================================================

        RAISE NOTICE
            '------------------------------------------------------------';

        RAISE NOTICE
            'VALIDACIONES DECIMALES';

        RAISE NOTICE
            '------------------------------------------------------------';


        FOR v_caso IN

            SELECT *

            FROM (

                VALUES

                -- ============================================
                -- PI-DEC01: Metraje positivo
                -- ============================================

                (
                    'PI-DEC01',

                    'Aceptar metraje positivo con dos decimales',

                    'CONDICION',

                    'SELECT public.clv_validar_decimal(
                        50.25,
                        9999999999.99,
                        false,
                        ''metros''
                    ) = 50.25',

                    NULL::text
                ),


                -- ============================================
                -- PI-DEC02: Precio positivo
                -- ============================================

                (
                    'PI-DEC02',

                    'Aceptar precio de compra positivo',

                    'CONDICION',

                    'SELECT public.clv_validar_decimal(
                        1250.50,
                        999999999999.99,
                        false,
                        ''precio''
                    ) = 1250.50',

                    NULL
                ),


                -- ============================================
                -- PI-DEC03: Cero permitido
                -- ============================================

                (
                    'PI-DEC03',

                    'Aceptar cero cuando está permitido',

                    'CONDICION',

                    'SELECT public.clv_validar_decimal(
                        0,
                        9999999999.99,
                        true,
                        ''metros''
                    ) = 0',

                    NULL
                ),


                -- ============================================
                -- PI-DEC04: Límite máximo de metraje
                -- ============================================

                (
                    'PI-DEC04',

                    'Aceptar límite máximo de metraje',

                    'CONDICION',

                    'SELECT public.clv_validar_decimal(
                        9999999999.99,
                        9999999999.99,
                        false,
                        ''metros''
                    ) = 9999999999.99',

                    NULL
                ),


                -- ============================================
                -- PI-DEC05: Valor nulo
                -- ============================================

                (
                    'PI-DEC05',

                    'Rechazar valores nulos',

                    'SQL',

                    'SELECT public.clv_validar_decimal(
                        NULL,
                        9999999999.99,
                        false,
                        ''metros''
                    )',

                    '22023'
                ),


                -- ============================================
                -- PI-DEC06: Cero no permitido
                -- ============================================

                (
                    'PI-DEC06',

                    'Rechazar cero cuando no está permitido',

                    'SQL',

                    'SELECT public.clv_validar_decimal(
                        0,
                        9999999999.99,
                        false,
                        ''metros''
                    )',

                    '22023'
                ),


                -- ============================================
                -- PI-DEC07: Metraje negativo
                -- ============================================

                (
                    'PI-DEC07',

                    'Rechazar metraje negativo',

                    'SQL',

                    'SELECT public.clv_validar_decimal(
                        -5,
                        9999999999.99,
                        true,
                        ''metros''
                    )',

                    '22023'
                ),


                -- ============================================
                -- PI-DEC08: Precisión decimal inválida
                -- ============================================

                (
                    'PI-DEC08',

                    'Rechazar más de dos decimales',

                    'SQL',

                    'SELECT public.clv_validar_decimal(
                        12.345,
                        9999999999.99,
                        false,
                        ''metros''
                    )',

                    '22023'
                ),


                -- ============================================
                -- PI-DEC09: Metraje fuera del rango
                -- ============================================

                (
                    'PI-DEC09',

                    'Rechazar metraje fuera del rango',

                    'SQL',

                    'SELECT public.clv_validar_decimal(
                        10000000000,
                        9999999999.99,
                        false,
                        ''metros''
                    )',

                    '22023'
                ),


                -- ============================================
                -- PI-DEC10: Precio fuera del rango
                -- ============================================

                (
                    'PI-DEC10',

                    'Rechazar precio fuera del rango',

                    'SQL',

                    'SELECT public.clv_validar_decimal(
                        1000000000000,
                        999999999999.99,
                        false,
                        ''precio''
                    )',

                    '22023'
                ),


                -- ============================================
                -- PI-DEC11: NaN
                -- ============================================

                (
                    'PI-DEC11',

                    'Rechazar NaN',

                    'SQL',

                    'SELECT public.clv_validar_decimal(
                        ''NaN''::numeric,
                        9999999999.99,
                        true,
                        ''metros''
                    )',

                    '22023'
                ),


                -- ============================================
                -- PI-DEC12: Infinito positivo
                -- ============================================

                (
                    'PI-DEC12',

                    'Rechazar infinito positivo',

                    'SQL',

                    'SELECT public.clv_validar_decimal(
                        ''Infinity''::numeric,
                        9999999999.99,
                        true,
                        ''metros''
                    )',

                    '22023'
                ),


                -- ============================================
                -- PI-DEC13: Infinito negativo
                -- ============================================

                (
                    'PI-DEC13',

                    'Rechazar infinito negativo',

                    'SQL',

                    'SELECT public.clv_validar_decimal(
                        ''-Infinity''::numeric,
                        9999999999.99,
                        true,
                        ''metros''
                    )',

                    '22023'
                )

            ) AS casos (
                codigo,
                descripcion,
                modo,
                sentencia,
                error_esperado
            )

            ORDER BY codigo

        LOOP

            v_total := v_total + 1;

            v_error := NULL;
            v_mensaje := NULL;
            v_condicion := NULL;
            v_aprobada := false;


            BEGIN

                IF v_caso.modo = 'CONDICION' THEN

                    EXECUTE v_caso.sentencia
                    INTO v_condicion;

                ELSE

                    EXECUTE v_caso.sentencia;

                END IF;


            EXCEPTION WHEN OTHERS THEN

                GET STACKED DIAGNOSTICS

                    v_error = RETURNED_SQLSTATE,

                    v_mensaje = MESSAGE_TEXT;

            END;


            IF v_caso.modo = 'CONDICION' THEN

                v_aprobada :=
                    v_error IS NULL
                    AND v_condicion IS TRUE;

            ELSE

                v_aprobada :=
                    v_error IS NOT DISTINCT FROM
                    v_caso.error_esperado;

            END IF;


            IF v_aprobada THEN

                v_aprobadas := v_aprobadas + 1;

                v_detalle := COALESCE(
                    v_error || ': ' || v_mensaje,
                    'Validación decimal correcta'
                );

            ELSE

                v_fallidas := v_fallidas + 1;

                v_detalle := format(
                    'Esperado: %s | Obtenido: %s | %s',

                    CASE

                        WHEN v_caso.modo = 'CONDICION'
                            THEN 'TRUE'

                        ELSE COALESCE(
                            v_caso.error_esperado,
                            'Sin error'
                        )

                    END,

                    COALESCE(

                        v_error,

                        CASE

                            WHEN v_caso.modo = 'CONDICION'
                                THEN COALESCE(
                                    v_condicion::text,
                                    'NULL'
                                )

                            ELSE 'Sin error'

                        END

                    ),

                    COALESCE(v_mensaje, '')
                );

            END IF;


            v_resultados := v_resultados ||

                jsonb_build_array(

                    jsonb_build_object(

                        'codigo', v_caso.codigo,

                        'descripcion', v_caso.descripcion,

                        'resultado',

                            CASE
                                WHEN v_aprobada
                                    THEN 'APROBADA'
                                ELSE 'FALLIDA'
                            END,

                        'detalle', v_detalle

                    )

                );


            RAISE NOTICE
                '% | % | % | %',

                v_caso.codigo,

                CASE
                    WHEN v_aprobada
                        THEN 'APROBADA'
                    ELSE 'FALLIDA'
                END,

                v_caso.descripcion,

                v_detalle;

        END LOOP;


        -- ====================================================
        -- 4. REVERSIÓN CONTROLADA
        --
        -- Esta excepción revierte todos los cambios de datos
        -- realizados dentro de la subtransacción.
        --
        -- Las variables PL/pgSQL conservan sus valores.
        -- ====================================================

        RAISE EXCEPTION USING

            ERRCODE = 'ZX001',

            MESSAGE =
                'FIN CONTROLADO DE PRUEBAS - REVERTIR CAMBIOS';


    EXCEPTION

        WHEN SQLSTATE 'ZX001' THEN

            RAISE NOTICE
                '============================================================';

            RAISE NOTICE
                'CAMBIOS DE PRUEBA REVERTIDOS CORRECTAMENTE';

            RAISE NOTICE
                '============================================================';

    END;


    -- ========================================================
    -- 5. COMPROBAR REVERSIÓN EFECTIVA
    -- ========================================================

    IF EXISTS (

        SELECT 1

        FROM public.proveedores

        WHERE strpos(
            lower(razon_social),
            lower(v_prefijo)
        ) = 1

    ) THEN

        RAISE EXCEPTION
            'ERROR: Se encontraron proveedores de la ejecución de prueba.';

    END IF;


    -- ========================================================
    -- 6. CONSTRUIR INFORME FINAL
    -- ========================================================

    v_informe := jsonb_build_object(

        'grupo',
            'PROVEEDORES Y VALIDACIONES DECIMALES',

        'total',
            v_total,

        'aprobadas',
            v_aprobadas,

        'fallidas',
            v_fallidas,

        'porcentaje_aprobacion',

            round(
                100.0 * v_aprobadas /
                NULLIF(v_total, 0),
                2
            ),

        'datos_prueba_revertidos',
            true,

        'resultados_individuales',
            v_resultados

    );


    -- ========================================================
    -- 7. MOSTRAR RESUMEN
    -- ========================================================

    RAISE NOTICE
        '============================================================';

    RAISE NOTICE
        'RESUMEN GENERAL DE PRUEBAS';

    RAISE NOTICE
        '============================================================';

    RAISE NOTICE
        'TOTAL     : %',
        v_total;

    RAISE NOTICE
        'APROBADAS : %',
        v_aprobadas;

    RAISE NOTICE
        'FALLIDAS  : %',
        v_fallidas;

    RAISE NOTICE
        'APROBACIÓN: % %',

        round(
            100.0 * v_aprobadas /
            NULLIF(v_total, 0),
            2
        ),

        '%';


    RAISE NOTICE
        '------------------------------------------------------------';

    RAISE NOTICE
        'PROVEEDORES DE ESTA EJECUCIÓN RESTANTES: 0';

    RAISE NOTICE
        '------------------------------------------------------------';


    IF v_fallidas > 0 THEN

        RAISE NOTICE
            'CASOS FALLIDOS:';

        RAISE NOTICE
            '%',

            jsonb_pretty(

                COALESCE(

                    (
                        SELECT jsonb_agg(elemento)

                        FROM jsonb_array_elements(
                            v_resultados
                        ) AS t(elemento)

                        WHERE elemento ->> 'resultado'
                            = 'FALLIDA'
                    ),

                    '[]'::jsonb

                )

            );

    ELSE

        RAISE NOTICE
            'TODAS LAS PRUEBAS FUERON APROBADAS';

    END IF;


    -- Mostrar informe completo.

    RAISE NOTICE
        'INFORME JSON: %',

        jsonb_pretty(v_informe);


    RAISE NOTICE
        '============================================================';

    RAISE NOTICE
        'FIN CONTROLADO DE PRUEBAS - CAMBIOS REVERTIDOS';

    RAISE NOTICE
        '============================================================';


    -- ========================================================
    -- 8. SALIDA ALTERNATIVA
    --
    -- Si Supabase oculta los mensajes NOTICE, activar
    -- v_mostrar_como_excepcion al inicio del script.
    --
    -- La excepción de salida será intencional y contendrá
    -- el informe de pruebas completo.
    -- ========================================================

    IF v_mostrar_como_excepcion THEN

        RAISE EXCEPTION USING

            ERRCODE = 'ZX002',

            MESSAGE = 'INFORME CONTROLADO DE PRUEBAS',

            DETAIL = jsonb_pretty(v_informe);

    END IF;

END;

$pruebas$;

-- ============================================================
-- FIN DEL SCRIPT DE PRUEBAS
-- ============================================================
