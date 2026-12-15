
-- ============================================================
-- CASA LA VICTORIA
-- PRUEBAS DE INTEGRIDAD - OBJETIVO 4.4
-- GRUPO 02: RECEPCIONES, ROLLOS, IDEMPOTENCIA,
-- ATOMICIDAD Y AUTORIZACIÓN
-- ============================================================

DO $pruebas$

DECLARE

    -- ========================================================
    -- CONTADORES Y RESULTADOS
    -- ========================================================

    v_total integer := 0;
    v_aprobadas integer := 0;
    v_fallidas integer := 0;

    v_resultados jsonb := '[]'::jsonb;
    v_informe jsonb;

    v_caso record;
    v_error text;
    v_mensaje text;
    v_detalle text;
    v_condicion boolean;
    v_aprobada boolean;

    -- ========================================================
    -- DATOS DE REFERENCIA
    -- ========================================================

    v_admin uuid;
    v_encargado uuid;
    v_vendedor uuid;

    v_sucursal integer;
    v_otra_sucursal integer;

    v_id_tipo_tela integer;

    v_proveedor integer;
    v_proveedor_inactivo integer;

    v_tela_a integer;
    v_tela_b integer;
    v_tela_inactiva integer;
    v_tela_sin_asociacion integer;
    v_tela_asociacion_inactiva integer;

    v_proveedor_inexistente integer;
    v_tela_inexistente integer;

    v_prefijo text :=
        'PRUEBA44_R_' ||
        replace(gen_random_uuid()::text, '-', '');

    v_fecha date :=
        (now() AT TIME ZONE 'America/La_Paz')::date;

    -- ========================================================
    -- RECEPCIONES Y ROLLOS
    -- ========================================================

    v_solicitud uuid := gen_random_uuid();

    v_respuesta jsonb;
    v_id_recepcion integer;
    v_id_rollo integer;
    v_id_detalle integer;

    v_rollos jsonb;
    v_rollos_invalidos jsonb;
    v_rollos_fallo_escritura jsonb;

    v_rollo_valido jsonb;

    v_sql_base text;
    v_sql_original text;

    v_total_recepciones_antes bigint;
    v_total_detalles_antes bigint;
    v_total_rollos_antes bigint;
    v_total_movimientos_antes bigint;
    v_total_asociaciones_antes bigint;

    v_total_recepciones_despues bigint;
    v_total_detalles_despues bigint;
    v_total_rollos_despues bigint;
    v_total_movimientos_despues bigint;
    v_total_asociaciones_despues bigint;

    v_solicitud_atomica uuid := gen_random_uuid();
    v_solicitud_fallo uuid := gen_random_uuid();

    v_solicitud_asociacion uuid := gen_random_uuid();
    v_solicitud_reactivacion uuid := gen_random_uuid();

    v_solicitud_nueva uuid := gen_random_uuid();
    v_solicitud_encargado uuid := gen_random_uuid();

    v_asociaciones_originales bigint;
    v_recepciones_originales bigint;
    v_detalles_originales bigint;
    v_rollos_originales bigint;
    v_movimientos_originales bigint;

    v_trigger_prueba text :=
        'trg_fallo_44_' ||
        replace(gen_random_uuid()::text, '-', '');

    v_funcion_prueba text :=
        'fn_fallo_44_' ||
        replace(gen_random_uuid()::text, '-', '');

BEGIN

    -- ========================================================
    -- 1. ESTADO INICIAL
    -- ========================================================

    SELECT COUNT(*) INTO v_recepciones_originales
    FROM public.recepciones;

    SELECT COUNT(*) INTO v_detalles_originales
    FROM public.detalles_recepcion;

    SELECT COUNT(*) INTO v_rollos_originales
    FROM public.rollos;

    SELECT COUNT(*) INTO v_movimientos_originales
    FROM public.movimientos_existencias;

    SELECT COUNT(*) INTO v_asociaciones_originales
    FROM public.existencias_sucursal;


    -- ========================================================
    -- 2. SUBTRANSACCIÓN DE PRUEBAS
    -- ========================================================

    BEGIN

        -- ====================================================
        -- 2.1. SELECCIONAR USUARIOS EXISTENTES
        -- ====================================================

        SELECT u.id_usuario

        INTO v_admin

        FROM public.usuarios u

        JOIN public.roles r
          ON r.id_rol = u.id_rol

        WHERE u.activo = true
          AND r.codigo = 'ADMINISTRADOR'

        ORDER BY u.id_usuario
        LIMIT 1;


        SELECT
            u.id_usuario,
            u.id_sucursal

        INTO
            v_encargado,
            v_sucursal

        FROM public.usuarios u

        JOIN public.roles r
          ON r.id_rol = u.id_rol

        JOIN public.sucursales s
          ON s.id_sucursal = u.id_sucursal

        WHERE u.activo = true
          AND s.activo = true
          AND r.codigo = 'ENCARGADO'

        ORDER BY u.id_usuario
        LIMIT 1;


        SELECT u.id_usuario

        INTO v_vendedor

        FROM public.usuarios u

        JOIN public.roles r
          ON r.id_rol = u.id_rol

        WHERE u.activo = true
          AND r.codigo = 'VENDEDOR'

        ORDER BY u.id_usuario
        LIMIT 1;


        SELECT id_sucursal

        INTO v_otra_sucursal

        FROM public.sucursales

        WHERE activo = true
          AND id_sucursal <> v_sucursal

        ORDER BY id_sucursal
        LIMIT 1;


        SELECT id_tipo_tela

        INTO v_id_tipo_tela

        FROM public.tipos_tela

        ORDER BY id_tipo_tela
        LIMIT 1;


        IF v_admin IS NULL
           OR v_encargado IS NULL
           OR v_vendedor IS NULL
           OR v_sucursal IS NULL
           OR v_otra_sucursal IS NULL
           OR v_id_tipo_tela IS NULL

        THEN

            RAISE EXCEPTION
                'No existen suficientes datos de referencia para las pruebas.';

        END IF;


        -- ====================================================
        -- 2.2. CREAR PROVEEDORES DE PRUEBA
        -- ====================================================

        INSERT INTO public.proveedores (
            razon_social,
            activo
        )
        VALUES (
            v_prefijo || ' Proveedor activo',
            true
        )
        RETURNING id_proveedor
        INTO v_proveedor;


        INSERT INTO public.proveedores (
            razon_social,
            activo
        )
        VALUES (
            v_prefijo || ' Proveedor inactivo',
            false
        )
        RETURNING id_proveedor
        INTO v_proveedor_inactivo;


        -- ====================================================
        -- 2.3. CREAR TELAS EXCLUSIVAS PARA PRUEBAS
        -- ====================================================

        INSERT INTO public.telas (
            id_tipo_tela,
            nombre,
            color,
            ancho,
            precio_venta,
            activo
        )
        VALUES (
            v_id_tipo_tela,
            v_prefijo || ' Tela A',
            'Azul',
            1.50,
            45.00,
            true
        )
        RETURNING id_tela
        INTO v_tela_a;


        INSERT INTO public.telas (
            id_tipo_tela,
            nombre,
            color,
            ancho,
            precio_venta,
            activo
        )
        VALUES (
            v_id_tipo_tela,
            v_prefijo || ' Tela B',
            'Verde',
            1.50,
            50.00,
            true
        )
        RETURNING id_tela
        INTO v_tela_b;


        INSERT INTO public.telas (
            id_tipo_tela,
            nombre,
            color,
            ancho,
            precio_venta,
            activo
        )
        VALUES (
            v_id_tipo_tela,
            v_prefijo || ' Tela inactiva',
            'Negro',
            1.50,
            40.00,
            false
        )
        RETURNING id_tela
        INTO v_tela_inactiva;


        INSERT INTO public.telas (
            id_tipo_tela,
            nombre,
            color,
            ancho,
            precio_venta,
            activo
        )
        VALUES (
            v_id_tipo_tela,
            v_prefijo || ' Tela sin asociacion',
            'Blanco',
            1.50,
            40.00,
            true
        )
        RETURNING id_tela
        INTO v_tela_sin_asociacion;


        INSERT INTO public.telas (
            id_tipo_tela,
            nombre,
            color,
            ancho,
            precio_venta,
            activo
        )
        VALUES (
            v_id_tipo_tela,
            v_prefijo || ' Tela asociacion inactiva',
            'Rojo',
            1.50,
            40.00,
            true
        )
        RETURNING id_tela
        INTO v_tela_asociacion_inactiva;


        -- ====================================================
        -- 2.4. PREPARAR ASOCIACIONES DE PRUEBA
        -- ====================================================

        INSERT INTO public.existencias_sucursal (
            id_sucursal,
            id_tela,
            activo
        )
        VALUES
            (v_sucursal, v_tela_a, true),
            (v_sucursal, v_tela_b, true),
            (
                v_sucursal,
                v_tela_asociacion_inactiva,
                true
            );


        UPDATE public.existencias_sucursal

        SET activo = false

        WHERE id_sucursal = v_sucursal

          AND id_tela =
              v_tela_asociacion_inactiva;


        -- Seleccionar identificadores positivos inexistentes.

        SELECT g.id

        INTO v_proveedor_inexistente

        FROM generate_series(1, 100000) AS g(id)

        WHERE NOT EXISTS (
            SELECT 1
            FROM public.proveedores p
            WHERE p.id_proveedor = g.id
        )

        LIMIT 1;


        SELECT g.id

        INTO v_tela_inexistente

        FROM generate_series(1, 100000) AS g(id)

        WHERE NOT EXISTS (
            SELECT 1
            FROM public.telas t
            WHERE t.id_tela = g.id
        )

        LIMIT 1;


        IF v_proveedor_inexistente IS NULL
           OR v_tela_inexistente IS NULL THEN

            RAISE EXCEPTION
                'No se pudieron preparar los identificadores inexistentes.';

        END IF;


        -- ====================================================
        -- 3. PREPARAR RECEPCIÓN ORIGINAL
        -- ====================================================

        v_rollos := jsonb_build_array(

            jsonb_build_object(
                'id_tela', v_tela_a,
                'metros_iniciales', 50.25,
                'precio_compra_total', 1250.00,
                'referencia_proveedor', 'REF-A'
            ),

            jsonb_build_object(
                'id_tela', v_tela_a,
                'metros_iniciales', 40.50,
                'precio_compra_total', 1050.00
            ),

            jsonb_build_object(
                'id_tela', v_tela_b,
                'metros_iniciales', 35.75,
                'precio_compra_total', 950.00
            )

        );


        v_rollo_valido := jsonb_build_object(
            'id_tela', v_tela_a,
            'metros_iniciales', 10.00,
            'precio_compra_total', 200.00
        );


        -- Plantilla reutilizable de llamada RPC.

        v_sql_base :=
            'SELECT public.clv_registrar_recepcion(
                %L::uuid,
                %L::integer,
                %L::integer,
                %L::date,
                %L::jsonb,
                %L::uuid,
                %L::text,
                %L::text
            )';


        v_sql_original := format(
            v_sql_base,
            v_admin,
            v_proveedor,
            v_sucursal,
            v_fecha,
            v_rollos,
            v_solicitud,
            'COMPRA-PRUEBA',
            'Recepcion automatizada'
        );


        -- ====================================================
        -- 4. PI-R01: REGISTRAR RECEPCIÓN VÁLIDA
        -- ====================================================

        BEGIN

            EXECUTE v_sql_original
            INTO v_respuesta;

            v_id_recepcion :=
                (v_respuesta ->> 'id_recepcion')::integer;

            v_id_rollo :=
                (
                    v_respuesta -> 'rollos' -> 0
                    ->> 'id_rollo'
                )::integer;

            v_aprobada := COALESCE(
                v_id_recepcion IS NOT NULL
                AND v_id_rollo IS NOT NULL
                AND (
                    v_respuesta ->> 'cantidad_rollos'
                )::integer = 3
                AND (
                    v_respuesta ->> 'total_metros'
                )::numeric = 126.50
                AND (
                    v_respuesta ->> 'solicitud_repetida'
                )::boolean = false,
                false
            );

            v_detalle :=
                'Respuesta: ' || v_respuesta::text;

        EXCEPTION WHEN OTHERS THEN

            v_aprobada := false;

            GET STACKED DIAGNOSTICS
                v_error = RETURNED_SQLSTATE,
                v_mensaje = MESSAGE_TEXT;

            v_detalle := v_error || ': ' || v_mensaje;

        END;


        v_total := v_total + 1;

        IF v_aprobada THEN
            v_aprobadas := v_aprobadas + 1;
        ELSE
            v_fallidas := v_fallidas + 1;
        END IF;


        v_resultados := v_resultados ||
            jsonb_build_array(
                jsonb_build_object(
                    'codigo', 'PI-R01',
                    'descripcion',
                        'Registrar recepcion con varios rollos y telas',
                    'resultado',
                        CASE WHEN v_aprobada
                            THEN 'APROBADA'
                            ELSE 'FALLIDA'
                        END,
                    'detalle', v_detalle
                )
            );


        -- Sin una recepción base, los casos dependientes
        -- no pueden ejecutarse válidamente.

        IF NOT v_aprobada THEN

            RAISE EXCEPTION USING
                ERRCODE = 'ZX003',
                MESSAGE =
                    'Fallo en la recepcion base: ' ||
                    v_detalle;

        END IF;


        SELECT id_detalle_recepcion

        INTO v_id_detalle

        FROM public.rollos

        WHERE id_rollo = v_id_rollo;


        -- ====================================================
        -- 5. PRUEBAS DE RECEPCIONES Y ROLLOS
        -- ====================================================

        FOR v_caso IN

            SELECT *

            FROM (

                VALUES

                -- ============================================
                -- PI-R02: CABECERA
                -- ============================================

                (
                    'PI-R02',
                    'Verificar cabecera de recepcion',
                    'CONDICION',

                    format(
                        $sql$
                        SELECT EXISTS (
                            SELECT 1
                            FROM public.recepciones
                            WHERE id_recepcion = %s
                              AND id_usuario = %L::uuid
                              AND id_proveedor = %s
                              AND id_sucursal = %s
                              AND fecha_recepcion = %L::date
                              AND referencia_compra = 'COMPRA-PRUEBA'
                              AND observaciones = 'Recepcion automatizada'
                              AND id_solicitud = %L::uuid
                              AND length(huella_solicitud) = 64
                              AND fecha_registro IS NOT NULL
                        )
                        $sql$,
                        v_id_recepcion,
                        v_admin,
                        v_proveedor,
                        v_sucursal,
                        v_fecha,
                        v_solicitud
                    ),

                    NULL::text
                ),


                -- PI-R03: Detalles.

                (
                    'PI-R03',
                    'Verificar cantidad de detalles',
                    'CONDICION',

                    format(
                        'SELECT COUNT(*) = 3
                         FROM public.detalles_recepcion
                         WHERE id_recepcion = %s',
                        v_id_recepcion
                    ),

                    NULL
                ),


                -- PI-R04: Rollos.

                (
                    'PI-R04',
                    'Verificar cantidad de rollos',
                    'CONDICION',

                    format(
                        'SELECT COUNT(*) = 3
                         FROM public.rollos ro
                         JOIN public.detalles_recepcion d
                           ON d.id_detalle_recepcion =
                              ro.id_detalle_recepcion
                         WHERE d.id_recepcion = %s',
                        v_id_recepcion
                    ),

                    NULL
                ),


                -- PI-R05: Códigos automáticos.

                (
                    'PI-R05',
                    'Verificar codigos automaticos',
                    'CONDICION',

                    format(
                        $sql$
                        SELECT
                            COUNT(*) = 3
                            AND COUNT(DISTINCT ro.codigo_rollo) = 3
                            AND bool_and(
                                ro.codigo_rollo =
                                'ROL-' || lpad(
                                    ro.id_rollo::text,
                                    greatest(
                                        6,
                                        length(ro.id_rollo::text)
                                    ),
                                    '0'
                                )
                            )
                            AND bool_and(
                                rec.codigo_recepcion =
                                'REC-' || lpad(
                                    rec.id_recepcion::text,
                                    greatest(
                                        6,
                                        length(rec.id_recepcion::text)
                                    ),
                                    '0'
                                )
                            )
                        FROM public.rollos ro
                        JOIN public.detalles_recepcion d
                          ON d.id_detalle_recepcion =
                             ro.id_detalle_recepcion
                        JOIN public.recepciones rec
                          ON rec.id_recepcion = d.id_recepcion
                        WHERE rec.id_recepcion = %s
                        $sql$,
                        v_id_recepcion
                    ),

                    NULL
                ),


                -- PI-R06: Saldos iniciales.

                (
                    'PI-R06',
                    'Verificar saldos iniciales',
                    'CONDICION',

                    format(
                        'SELECT
                            COUNT(*) = 3
                            AND bool_and(
                                metros_iniciales =
                                metros_disponibles
                            )
                            AND SUM(metros_disponibles) = 126.50
                         FROM public.rollos ro
                         JOIN public.detalles_recepcion d
                           ON d.id_detalle_recepcion =
                              ro.id_detalle_recepcion
                         WHERE d.id_recepcion = %s',
                        v_id_recepcion
                    ),

                    NULL
                ),


                -- PI-R07: Precios históricos.

                (
                    'PI-R07',
                    'Verificar precios historicos de compra',
                    'CONDICION',

                    format(
                        'SELECT
                            array_agg(
                                precio_compra_total
                                ORDER BY id_detalle_recepcion
                            ) =
                            ARRAY[1250,1050,950]::numeric[]
                            AND SUM(precio_compra_total) = 3250
                         FROM public.detalles_recepcion
                         WHERE id_recepcion = %s',
                        v_id_recepcion
                    ),

                    NULL
                ),


                -- PI-R08: Movimientos iniciales.

                (
                    'PI-R08',
                    'Verificar movimientos iniciales',
                    'CONDICION',

                    format(
                        $sql$
                        SELECT
                            COUNT(*) = 3
                            AND COUNT(DISTINCT m.id_rollo) = 3
                            AND bool_and(
                                m.tipo_movimiento = 'RECEPCION'
                                AND m.saldo_anterior = 0
                                AND m.variacion_metros =
                                    ro.metros_iniciales
                                AND m.saldo_resultante =
                                    ro.metros_disponibles
                                AND m.id_usuario = %L::uuid
                            )
                        FROM public.movimientos_existencias m
                        JOIN public.rollos ro
                          ON ro.id_rollo = m.id_rollo
                        JOIN public.detalles_recepcion d
                          ON d.id_detalle_recepcion =
                             ro.id_detalle_recepcion
                        WHERE d.id_recepcion = %s
                        $sql$,
                        v_admin,
                        v_id_recepcion
                    ),

                    NULL
                ),


                -- PI-R09: Sucursal de rollos.

                (
                    'PI-R09',
                    'Verificar sucursal de los rollos',
                    'CONDICION',

                    format(
                        'SELECT
                            COUNT(*) = 3
                            AND bool_and(ro.id_sucursal = %s)
                            AND bool_and(e.activo)
                         FROM public.rollos ro
                         JOIN public.detalles_recepcion d
                           ON d.id_detalle_recepcion =
                              ro.id_detalle_recepcion
                         JOIN public.existencias_sucursal e
                           ON e.id_tela = ro.id_tela
                          AND e.id_sucursal = ro.id_sucursal
                         WHERE d.id_recepcion = %s',
                        v_sucursal,
                        v_id_recepcion
                    ),

                    NULL
                ),


                -- PI-R10: Recepción vacía.

                (
                    'PI-R10',
                    'Rechazar recepcion sin rollos',
                    'SQL',

                    format(
                        v_sql_base,
                        v_admin,
                        v_proveedor,
                        v_sucursal,
                        v_fecha,
                        '[]'::jsonb,
                        gen_random_uuid(),
                        NULL,
                        NULL
                    ),

                    '22023'
                ),


                -- PI-R11: Fecha futura.

                (
                    'PI-R11',
                    'Rechazar fecha futura',
                    'SQL',

                    format(
                        v_sql_base,
                        v_admin,
                        v_proveedor,
                        v_sucursal,
                        v_fecha + 1,
                        jsonb_build_array(v_rollo_valido),
                        gen_random_uuid(),
                        NULL,
                        NULL
                    ),

                    '22023'
                ),


                -- PI-R12: Proveedor inexistente.

                (
                    'PI-R12',
                    'Rechazar proveedor inexistente',
                    'SQL',

                    format(
                        v_sql_base,
                        v_admin,
                        v_proveedor_inexistente,
                        v_sucursal,
                        v_fecha,
                        jsonb_build_array(v_rollo_valido),
                        gen_random_uuid(),
                        NULL,
                        NULL
                    ),

                    '23514'
                ),


                -- PI-R13: Proveedor inactivo.

                (
                    'PI-R13',
                    'Rechazar proveedor inactivo',
                    'SQL',

                    format(
                        v_sql_base,
                        v_admin,
                        v_proveedor_inactivo,
                        v_sucursal,
                        v_fecha,
                        jsonb_build_array(v_rollo_valido),
                        gen_random_uuid(),
                        NULL,
                        NULL
                    ),

                    '23514'
                ),


                -- PI-R14: Tela inexistente.

                (
                    'PI-R14',
                    'Rechazar tela inexistente',
                    'SQL',

                    format(
                        v_sql_base,
                        v_admin,
                        v_proveedor,
                        v_sucursal,
                        v_fecha,
                        jsonb_build_array(
                            v_rollo_valido ||
                            jsonb_build_object(
                                'id_tela',
                                v_tela_inexistente
                            )
                        ),
                        gen_random_uuid(),
                        NULL,
                        NULL
                    ),

                    '23514'
                ),


                -- PI-R15: Tela inactiva.

                (
                    'PI-R15',
                    'Rechazar tela inactiva',
                    'SQL',

                    format(
                        v_sql_base,
                        v_admin,
                        v_proveedor,
                        v_sucursal,
                        v_fecha,
                        jsonb_build_array(
                            v_rollo_valido ||
                            jsonb_build_object(
                                'id_tela',
                                v_tela_inactiva
                            )
                        ),
                        gen_random_uuid(),
                        NULL,
                        NULL
                    ),

                    '23514'
                ),


                -- PI-R16: Metraje cero.

                (
                    'PI-R16',
                    'Rechazar metraje inicial igual a cero',
                    'SQL',

                    format(
                        v_sql_base,
                        v_admin,
                        v_proveedor,
                        v_sucursal,
                        v_fecha,
                        jsonb_build_array(
                            v_rollo_valido ||
                            '{"metros_iniciales":0}'::jsonb
                        ),
                        gen_random_uuid(),
                        NULL,
                        NULL
                    ),

                    '22023'
                ),


                -- PI-R17: Metraje negativo.

                (
                    'PI-R17',
                    'Rechazar metraje negativo',
                    'SQL',

                    format(
                        v_sql_base,
                        v_admin,
                        v_proveedor,
                        v_sucursal,
                        v_fecha,
                        jsonb_build_array(
                            v_rollo_valido ||
                            '{"metros_iniciales":-5}'::jsonb
                        ),
                        gen_random_uuid(),
                        NULL,
                        NULL
                    ),

                    '22023'
                ),


                -- PI-R18: Precisión de metraje.

                (
                    'PI-R18',
                    'Rechazar precision invalida de metraje',
                    'SQL',

                    format(
                        v_sql_base,
                        v_admin,
                        v_proveedor,
                        v_sucursal,
                        v_fecha,
                        jsonb_build_array(
                            v_rollo_valido ||
                            '{"metros_iniciales":10.125}'::jsonb
                        ),
                        gen_random_uuid(),
                        NULL,
                        NULL
                    ),

                    '22023'
                ),


                -- PI-R19: Precio cero.

                (
                    'PI-R19',
                    'Rechazar precio de compra igual a cero',
                    'SQL',

                    format(
                        v_sql_base,
                        v_admin,
                        v_proveedor,
                        v_sucursal,
                        v_fecha,
                        jsonb_build_array(
                            v_rollo_valido ||
                            '{"precio_compra_total":0}'::jsonb
                        ),
                        gen_random_uuid(),
                        NULL,
                        NULL
                    ),

                    '22023'
                ),


                -- PI-R20: Precio negativo.

                (
                    'PI-R20',
                    'Rechazar precio negativo',
                    'SQL',

                    format(
                        v_sql_base,
                        v_admin,
                        v_proveedor,
                        v_sucursal,
                        v_fecha,
                        jsonb_build_array(
                            v_rollo_valido ||
                            '{"precio_compra_total":-100}'::jsonb
                        ),
                        gen_random_uuid(),
                        NULL,
                        NULL
                    ),

                    '22023'
                ),


                -- PI-R21: Precisión de precio.

                (
                    'PI-R21',
                    'Rechazar precision invalida de precio',
                    'SQL',

                    format(
                        v_sql_base,
                        v_admin,
                        v_proveedor,
                        v_sucursal,
                        v_fecha,
                        jsonb_build_array(
                            v_rollo_valido ||
                            '{"precio_compra_total":100.125}'::jsonb
                        ),
                        gen_random_uuid(),
                        NULL,
                        NULL
                    ),

                    '22023'
                ),


                -- PI-R22: Recepción inmutable.

                (
                    'PI-R22',
                    'Impedir modificacion de recepcion confirmada',
                    'SQL',

                    format(
                        $sql$
                        UPDATE public.recepciones
                        SET observaciones = 'Modificacion no autorizada'
                        WHERE id_recepcion = %s
                        $sql$,
                        v_id_recepcion
                    ),

                    '23514'
                ),


                -- PI-R23: Eliminación de recepción.

                (
                    'PI-R23',
                    'Impedir eliminacion de recepcion',
                    'SQL',

                    format(
                        'DELETE FROM public.recepciones
                         WHERE id_recepcion = %s',
                        v_id_recepcion
                    ),

                    '23514'
                ),


                -- PI-R24: Precio histórico inmutable.

                (
                    'PI-R24',
                    'Impedir modificacion de precio historico',
                    'SQL',

                    format(
                        'UPDATE public.detalles_recepcion
                         SET precio_compra_total = 1
                         WHERE id_detalle_recepcion = %s',
                        v_id_detalle
                    ),

                    '23514'
                ),


                -- PI-R25: Metraje inicial inmutable.

                (
                    'PI-R25',
                    'Impedir modificacion del metraje inicial',
                    'SQL',

                    format(
                        'UPDATE public.rollos
                         SET metros_iniciales = 100
                         WHERE id_rollo = %s',
                        v_id_rollo
                    ),

                    '23514'
                ),


                -- PI-R26: Eliminación de rollo.

                (
                    'PI-R26',
                    'Impedir eliminacion fisica del rollo',
                    'SQL',

                    format(
                        'DELETE FROM public.rollos
                         WHERE id_rollo = %s',
                        v_id_rollo
                    ),

                    '23514'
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

            v_error := NULL;
            v_mensaje := NULL;
            v_condicion := NULL;

            BEGIN

                IF v_caso.modo = 'CONDICION' THEN

                    EXECUTE v_caso.sentencia
                    INTO v_condicion;

                ELSE

                    EXECUTE v_caso.sentencia;

                END IF;

                -- Una operación que debía fallar pero
                -- tuvo éxito se revierte inmediatamente.

                IF v_caso.error_esperado IS NOT NULL THEN

                    RAISE EXCEPTION USING
                        ERRCODE = 'ZX004',
                        MESSAGE = 'Operacion invalida aceptada';

                END IF;

            EXCEPTION

                WHEN SQLSTATE 'ZX004' THEN

                    v_error := NULL;
                    v_mensaje :=
                        'La operacion invalida fue aceptada';

                WHEN OTHERS THEN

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


            v_total := v_total + 1;

            IF v_aprobada THEN

                v_aprobadas := v_aprobadas + 1;

                v_detalle := COALESCE(
                    v_error || ': ' || v_mensaje,
                    'Condicion verificada correctamente'
                );

            ELSE

                v_fallidas := v_fallidas + 1;

                v_detalle := format(
                    'Esperado: %s | Obtenido: %s | %s',

                    COALESCE(
                        v_caso.error_esperado,
                        'TRUE'
                    ),

                    COALESCE(
                        v_error,
                        v_condicion::text,
                        'Sin error'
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
                            CASE WHEN v_aprobada
                                THEN 'APROBADA'
                                ELSE 'FALLIDA'
                            END,
                        'detalle', v_detalle
                    )
                );

        END LOOP;


        -- ====================================================
        -- 6. ASOCIACIONES, IDEMPOTENCIA Y AUTORIZACIÓN
        -- ====================================================

        FOR v_caso IN

            SELECT *

            FROM (

                VALUES

                -- ============================================
                -- PI-R27: Crear asociación inexistente.
                -- ============================================

                (
                    1,
                    'PI-R27',
                    'Crear automaticamente asociacion inexistente',
                    format(
                        v_sql_base,
                        v_admin,
                        v_proveedor,
                        v_sucursal,
                        v_fecha,
                        jsonb_build_array(
                            v_rollo_valido ||
                            jsonb_build_object(
                                'id_tela',
                                v_tela_sin_asociacion
                            )
                        ),
                        v_solicitud_asociacion,
                        NULL,
                        NULL
                    ),
                    NULL::text,
                    format(
                        'SELECT EXISTS (
                            SELECT 1
                            FROM public.existencias_sucursal
                            WHERE id_tela = %s
                              AND id_sucursal = %s
                              AND activo = true
                        )',
                        v_tela_sin_asociacion,
                        v_sucursal
                    )
                ),


                -- PI-R28: Reactivar asociación.

                (
                    2,
                    'PI-R28',
                    'Reactivar automaticamente asociacion inactiva',
                    format(
                        v_sql_base,
                        v_admin,
                        v_proveedor,
                        v_sucursal,
                        v_fecha,
                        jsonb_build_array(
                            v_rollo_valido ||
                            jsonb_build_object(
                                'id_tela',
                                v_tela_asociacion_inactiva
                            )
                        ),
                        v_solicitud_reactivacion,
                        NULL,
                        NULL
                    ),
                    NULL,
                    format(
                        'SELECT EXISTS (
                            SELECT 1
                            FROM public.existencias_sucursal
                            WHERE id_tela = %s
                              AND id_sucursal = %s
                              AND activo = true
                        )',
                        v_tela_asociacion_inactiva,
                        v_sucursal
                    )
                ),


                -- PI-I01: Repetir solicitud original.

                (
                    3,
                    'PI-I01',
                    'Recuperar recepcion con el mismo UUID',
                    v_sql_original,
                    NULL,
                    NULL
                ),


                -- PI-I02: Verificar que no haya duplicados.

                (
                    4,
                    'PI-I02',
                    'Impedir duplicacion de registros',
                    v_sql_original,
                    NULL,
                    format(
                        $sql$
                        SELECT
                            (
                                SELECT COUNT(*) = 1
                                FROM public.recepciones
                                WHERE id_solicitud = %L::uuid
                            )
                            AND (
                                SELECT COUNT(*) = 3
                                FROM public.detalles_recepcion
                                WHERE id_recepcion = %s
                            )
                            AND (
                                SELECT COUNT(*) = 3
                                FROM public.rollos ro
                                JOIN public.detalles_recepcion d
                                  ON d.id_detalle_recepcion =
                                     ro.id_detalle_recepcion
                                WHERE d.id_recepcion = %s
                            )
                            AND (
                                SELECT COUNT(*) = 3
                                FROM public.movimientos_existencias m
                                JOIN public.rollos ro
                                  ON ro.id_rollo = m.id_rollo
                                JOIN public.detalles_recepcion d
                                  ON d.id_detalle_recepcion =
                                     ro.id_detalle_recepcion
                                WHERE d.id_recepcion = %s
                            )
                        $sql$,
                        v_solicitud,
                        v_id_recepcion,
                        v_id_recepcion,
                        v_id_recepcion
                    )
                ),


                -- PI-I03: Mismo UUID, diferente información.

                (
                    5,
                    'PI-I03',
                    'Rechazar mismo UUID con datos diferentes',
                    format(
                        v_sql_base,
                        v_admin,
                        v_proveedor,
                        v_sucursal,
                        v_fecha,
                        v_rollos,
                        v_solicitud,
                        'COMPRA-DIFERENTE',
                        'Recepcion automatizada'
                    ),
                    '23505',
                    NULL
                ),


                -- PI-I04: Nueva solicitud legítima.

                (
                    6,
                    'PI-I04',
                    'Permitir nueva recepcion con UUID diferente',
                    format(
                        v_sql_base,
                        v_admin,
                        v_proveedor,
                        v_sucursal,
                        v_fecha,
                        v_rollos,
                        v_solicitud_nueva,
                        'COMPRA-PRUEBA',
                        'Recepcion automatizada'
                    ),
                    NULL,
                    format(
                        'SELECT COUNT(*) = 1
                         FROM public.recepciones
                         WHERE id_solicitud = %L::uuid
                           AND id_recepcion <> %s',
                        v_solicitud_nueva,
                        v_id_recepcion
                    )
                ),


                -- PI-I05: UUID obligatorio.

                (
                    7,
                    'PI-I05',
                    'Rechazar solicitud sin UUID',
                    format(
                        v_sql_base,
                        v_admin,
                        v_proveedor,
                        v_sucursal,
                        v_fecha,
                        v_rollos,
                        NULL,
                        NULL,
                        NULL
                    ),
                    '22023',
                    NULL
                ),


                -- PI-SEG01: Encargado en su sucursal.

                (
                    8,
                    'PI-SEG01',
                    'Permitir recepcion del encargado en su sucursal',
                    format(
                        v_sql_base,
                        v_encargado,
                        v_proveedor,
                        v_sucursal,
                        v_fecha,
                        jsonb_build_array(v_rollo_valido),
                        v_solicitud_encargado,
                        NULL,
                        NULL
                    ),
                    NULL,
                    format(
                        'SELECT EXISTS (
                            SELECT 1
                            FROM public.recepciones
                            WHERE id_solicitud = %L::uuid
                              AND id_usuario = %L::uuid
                              AND id_sucursal = %s
                        )',
                        v_solicitud_encargado,
                        v_encargado,
                        v_sucursal
                    )
                ),


                -- PI-SEG02: Encargado fuera de su sucursal.

                (
                    9,
                    'PI-SEG02',
                    'Impedir recepcion del encargado en otra sucursal',
                    format(
                        v_sql_base,
                        v_encargado,
                        v_proveedor,
                        v_otra_sucursal,
                        v_fecha,
                        jsonb_build_array(v_rollo_valido),
                        gen_random_uuid(),
                        NULL,
                        NULL
                    ),
                    '42501',
                    NULL
                ),


                -- PI-SEG03: Vendedor sin autorización.

                (
                    10,
                    'PI-SEG03',
                    'Impedir al vendedor registrar recepciones',
                    format(
                        v_sql_base,
                        v_vendedor,
                        v_proveedor,
                        v_sucursal,
                        v_fecha,
                        jsonb_build_array(v_rollo_valido),
                        gen_random_uuid(),
                        NULL,
                        NULL
                    ),
                    '42501',
                    NULL
                )

            ) AS casos (
                orden,
                codigo,
                descripcion,
                sentencia,
                error_esperado,
                comprobacion
            )

            ORDER BY orden

        LOOP

            v_error := NULL;
            v_mensaje := NULL;
            v_condicion := NULL;
            v_respuesta := NULL;

            BEGIN

                EXECUTE v_caso.sentencia
                INTO v_respuesta;


                IF v_caso.error_esperado IS NOT NULL THEN

                    RAISE EXCEPTION USING
                        ERRCODE = 'ZX004',
                        MESSAGE = 'Operacion invalida aceptada';

                END IF;


                IF v_caso.comprobacion IS NOT NULL THEN

                    EXECUTE v_caso.comprobacion
                    INTO v_condicion;

                ELSE

                    v_condicion := true;

                END IF;


                -- Comprobar que la recepción repetida
                -- corresponde a la recepción original.

                IF v_caso.codigo IN ('PI-I01', 'PI-I02') THEN

                    v_condicion :=
                        v_condicion

                        AND (
                            v_respuesta ->> 'id_recepcion'
                        )::integer = v_id_recepcion

                        AND (
                            v_respuesta ->> 'solicitud_repetida'
                        )::boolean = true

                        AND (
                            v_respuesta ->> 'cantidad_rollos'
                        )::integer = 3

                        AND (
                            v_respuesta ->> 'total_metros'
                        )::numeric = 126.50;

                ELSE

                    v_condicion :=
                        v_condicion
                        AND (
                            v_respuesta ->> 'id_recepcion'
                        ) IS NOT NULL
                        AND (
                            v_respuesta ->> 'solicitud_repetida'
                        )::boolean = false;

                END IF;


            EXCEPTION

                WHEN SQLSTATE 'ZX004' THEN

                    v_error := NULL;

                    v_mensaje :=
                        'La operacion invalida fue aceptada';

                WHEN OTHERS THEN

                    GET STACKED DIAGNOSTICS
                        v_error = RETURNED_SQLSTATE,
                        v_mensaje = MESSAGE_TEXT;

            END;


            IF v_caso.error_esperado IS NULL THEN

                v_aprobada :=
                    v_error IS NULL
                    AND v_condicion IS TRUE;

            ELSE

                v_aprobada :=
                    v_error IS NOT DISTINCT FROM
                    v_caso.error_esperado;

            END IF;


            v_total := v_total + 1;


            IF v_aprobada THEN

                v_aprobadas := v_aprobadas + 1;

                v_detalle := COALESCE(
                    v_error || ': ' || v_mensaje,
                    'Operacion y estado persistido verificados'
                );

            ELSE

                v_fallidas := v_fallidas + 1;

                v_detalle := format(
                    'Esperado: %s | Obtenido: %s | %s',

                    COALESCE(
                        v_caso.error_esperado,
                        'Operacion valida'
                    ),

                    COALESCE(
                        v_error,
                        v_condicion::text,
                        'Sin error'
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
                            CASE WHEN v_aprobada
                                THEN 'APROBADA'
                                ELSE 'FALLIDA'
                            END,
                        'detalle', v_detalle
                    )
                );

        END LOOP;


        -- ====================================================
        -- 7. PRUEBAS DE ATOMICIDAD
        -- ====================================================

        v_rollos_invalidos := jsonb_build_array(

            v_rollo_valido,

            v_rollo_valido ||
                '{"metros_iniciales":-10}'::jsonb

        );


        -- El segundo rollo provocará un fallo controlado
        -- al intentar insertar su detalle de recepción.

        v_rollos_fallo_escritura := jsonb_build_array(

            v_rollo_valido ||
            jsonb_build_object(
                'precio_compra_total', 123.45
            ),

            v_rollo_valido ||
            jsonb_build_object(
                'precio_compra_total', 987654321.23
            )

        );


        FOR v_caso IN

            SELECT *

            FROM (

                VALUES

                (
                    'PI-AT01',
                    'Revertir recepcion con un rollo invalido',
                    v_solicitud_atomica,
                    v_rollos_invalidos,
                    '22023',
                    false
                ),

                (
                    'PI-AT02',
                    'Revertir recepcion ante fallo durante escritura',
                    v_solicitud_fallo,
                    v_rollos_fallo_escritura,
                    'ZX005',
                    true
                )

            ) AS casos (
                codigo,
                descripcion,
                solicitud,
                rollos,
                error_esperado,
                inyectar_fallo
            )

            ORDER BY codigo

        LOOP

            -- ================================================
            -- 7.1. CONTAR REGISTROS ANTES DE LA OPERACIÓN
            -- ================================================

            SELECT COUNT(*)
            INTO v_total_recepciones_antes
            FROM public.recepciones;

            SELECT COUNT(*)
            INTO v_total_detalles_antes
            FROM public.detalles_recepcion;

            SELECT COUNT(*)
            INTO v_total_rollos_antes
            FROM public.rollos;

            SELECT COUNT(*)
            INTO v_total_movimientos_antes
            FROM public.movimientos_existencias;

            SELECT COUNT(*)
            INTO v_total_asociaciones_antes
            FROM public.existencias_sucursal;


            v_error := NULL;
            v_mensaje := NULL;


            -- ================================================
            -- 7.2. INYECTAR FALLO DE ESCRITURA SI CORRESPONDE
            -- ================================================

            IF v_caso.inyectar_fallo THEN

                EXECUTE format(

                    $ddl$

                    CREATE FUNCTION public.%I()

                    RETURNS trigger

                    LANGUAGE plpgsql

                    SET search_path TO ''

                    AS $fallo$

                    BEGIN

                        IF NEW.precio_compra_total =
                            987654321.23

                           AND EXISTS (

                               SELECT 1
                               FROM public.recepciones r

                               WHERE r.id_recepcion =
                                     NEW.id_recepcion

                                 AND r.id_solicitud =
                                     %L::uuid

                           )

                        THEN

                            RAISE EXCEPTION USING

                                ERRCODE = 'ZX005',

                                MESSAGE =
                                    'Fallo de escritura inyectado para prueba de atomicidad';

                        END IF;

                        RETURN NEW;

                    END;

                    $fallo$

                    $ddl$,

                    v_funcion_prueba,
                    v_solicitud_fallo

                );


                EXECUTE format(

                    'CREATE TRIGGER %I
                     BEFORE INSERT
                     ON public.detalles_recepcion
                     FOR EACH ROW
                     EXECUTE FUNCTION public.%I()',

                    v_trigger_prueba,
                    v_funcion_prueba

                );

            END IF;


            -- ================================================
            -- 7.3. EJECUTAR RECEPCIÓN QUE DEBE FALLAR
            -- ================================================

            BEGIN

                EXECUTE format(
                    v_sql_base,
                    v_admin,
                    v_proveedor,
                    v_sucursal,
                    v_fecha,
                    v_caso.rollos,
                    v_caso.solicitud,
                    NULL,
                    NULL
                )
                INTO v_respuesta;


                RAISE EXCEPTION USING
                    ERRCODE = 'ZX004',
                    MESSAGE =
                        'La recepcion invalida fue aceptada';


            EXCEPTION

                WHEN SQLSTATE 'ZX004' THEN

                    v_error := NULL;
                    v_mensaje :=
                        'La recepcion invalida fue aceptada';

                WHEN OTHERS THEN

                    GET STACKED DIAGNOSTICS

                        v_error = RETURNED_SQLSTATE,

                        v_mensaje = MESSAGE_TEXT;

            END;


            -- ================================================
            -- 7.4. ELIMINAR MECANISMO DE FALLO CONTROLADO
            -- ================================================

            IF v_caso.inyectar_fallo THEN

                EXECUTE format(

                    'DROP TRIGGER %I
                     ON public.detalles_recepcion',

                    v_trigger_prueba

                );


                EXECUTE format(

                    'DROP FUNCTION public.%I()',

                    v_funcion_prueba

                );

            END IF;


            -- ================================================
            -- 7.5. CONTAR REGISTROS DESPUÉS DE LA OPERACIÓN
            -- ================================================

            SELECT COUNT(*)
            INTO v_total_recepciones_despues
            FROM public.recepciones;

            SELECT COUNT(*)
            INTO v_total_detalles_despues
            FROM public.detalles_recepcion;

            SELECT COUNT(*)
            INTO v_total_rollos_despues
            FROM public.rollos;

            SELECT COUNT(*)
            INTO v_total_movimientos_despues
            FROM public.movimientos_existencias;

            SELECT COUNT(*)
            INTO v_total_asociaciones_despues
            FROM public.existencias_sucursal;


            -- ================================================
            -- 7.6. COMPROBAR REVERSIÓN COMPLETA
            -- ================================================

            v_aprobada :=

                v_error IS NOT DISTINCT FROM
                    v_caso.error_esperado

                AND v_total_recepciones_antes =
                    v_total_recepciones_despues

                AND v_total_detalles_antes =
                    v_total_detalles_despues

                AND v_total_rollos_antes =
                    v_total_rollos_despues

                AND v_total_movimientos_antes =
                    v_total_movimientos_despues

                AND v_total_asociaciones_antes =
                    v_total_asociaciones_despues

                AND NOT EXISTS (

                    SELECT 1

                    FROM public.recepciones

                    WHERE id_solicitud =
                          v_caso.solicitud

                );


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

                        'resultado',
                            CASE WHEN v_aprobada
                                THEN 'APROBADA'
                                ELSE 'FALLIDA'
                            END,

                        'detalle', jsonb_build_object(

                            'error_esperado',
                                v_caso.error_esperado,

                            'error_obtenido',
                                v_error,

                            'mensaje',
                                v_mensaje,

                            'recepciones_antes',
                                v_total_recepciones_antes,

                            'recepciones_despues',
                                v_total_recepciones_despues,

                            'detalles_antes',
                                v_total_detalles_antes,

                            'detalles_despues',
                                v_total_detalles_despues,

                            'rollos_antes',
                                v_total_rollos_antes,

                            'rollos_despues',
                                v_total_rollos_despues,

                            'movimientos_antes',
                                v_total_movimientos_antes,

                            'movimientos_despues',
                                v_total_movimientos_despues,

                            'asociaciones_antes',
                                v_total_asociaciones_antes,

                            'asociaciones_despues',
                                v_total_asociaciones_despues

                        )

                    )
                );

        END LOOP;


        -- ====================================================
        -- 8. REVERTIR TODOS LOS DATOS DE PRUEBA
        -- ====================================================

        RAISE EXCEPTION USING

            ERRCODE = 'ZX001',

            MESSAGE =
                'FIN CONTROLADO DE PRUEBAS - REVERTIR CAMBIOS';


    EXCEPTION

        WHEN SQLSTATE 'ZX001' THEN

            RAISE NOTICE
                'Datos de prueba revertidos correctamente';

        WHEN SQLSTATE 'ZX003' THEN

            GET STACKED DIAGNOSTICS
                v_mensaje = MESSAGE_TEXT;

            RAISE EXCEPTION USING

                ERRCODE = 'ZX003',

                MESSAGE = 'PRUEBAS INTERRUMPIDAS',

                DETAIL = jsonb_pretty(
                    jsonb_build_object(
                        'motivo', v_mensaje,
                        'total', v_total,
                        'aprobadas', v_aprobadas,
                        'fallidas', v_fallidas,
                        'resultados_individuales',
                            v_resultados
                    )
                );

    END;


    -- ========================================================
    -- 9. COMPROBAR LIMPIEZA FINAL
    -- ========================================================

    IF EXISTS (

        SELECT 1

        FROM public.proveedores

        WHERE strpos(
            lower(razon_social),
            lower(v_prefijo)
        ) = 1

    )

    OR EXISTS (

        SELECT 1

        FROM public.telas

        WHERE strpos(
            lower(nombre),
            lower(v_prefijo)
        ) = 1

    )

    OR (
        SELECT COUNT(*)
        FROM public.recepciones
    ) <> v_recepciones_originales

    OR (
        SELECT COUNT(*)
        FROM public.detalles_recepcion
    ) <> v_detalles_originales

    OR (
        SELECT COUNT(*)
        FROM public.rollos
    ) <> v_rollos_originales

    OR (
        SELECT COUNT(*)
        FROM public.movimientos_existencias
    ) <> v_movimientos_originales

    OR (
        SELECT COUNT(*)
        FROM public.existencias_sucursal
    ) <> v_asociaciones_originales

    OR EXISTS (

        SELECT 1
        FROM pg_proc p
        JOIN pg_namespace n
          ON n.oid = p.pronamespace
        WHERE n.nspname = 'public'
          AND p.proname = v_funcion_prueba

    )

    OR EXISTS (

        SELECT 1
        FROM pg_trigger
        WHERE tgname = v_trigger_prueba

    )

    THEN

        RAISE EXCEPTION
            'La comprobacion de limpieza final no fue satisfactoria.';

    END IF;


    -- ========================================================
    -- 10. GENERAR INFORME FINAL
    -- ========================================================

    v_informe := jsonb_build_object(

        'grupo',
            'RECEPCIONES, ROLLOS, IDEMPOTENCIA, ATOMICIDAD Y AUTORIZACION',

        'total_esperado',
            38,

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

        'ejecucion_completa',
            v_total = 38,

        'datos_prueba_revertidos',
            true,

        'resultados_individuales',
            v_resultados

    );


    -- ========================================================
    -- 11. MOSTRAR INFORME MEDIANTE EXCEPCIÓN CONTROLADA
    -- ========================================================

    RAISE EXCEPTION USING

        ERRCODE = 'ZX002',

        MESSAGE = 'INFORME CONTROLADO DE PRUEBAS',

        DETAIL = jsonb_pretty(v_informe);


END;

$pruebas$;

-- ============================================================
-- FIN CONTROLADO DE PRUEBAS
-- ============================================================
