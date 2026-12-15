
-- ============================================================
-- CASA LA VICTORIA
-- PRUEBAS DE INTEGRIDAD - OBJETIVO 4.4
-- GRUPO 03: EXISTENCIAS, AJUSTES Y DESCARTES
-- 45 CASOS DE PRUEBA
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

    v_admin uuid;
    v_encargado uuid;
    v_vendedor uuid;

    v_sucursal integer;
    v_otra_sucursal integer;
    v_sucursal_prueba integer;

    v_tipo integer;
    v_tela integer;
    v_tela_prueba integer;

    v_proveedor integer;

    v_rollo integer;
    v_rollo_secundario integer;
    v_rollo_otra_sucursal integer;

    v_movimiento_inicial integer;
    v_ultimo_movimiento integer;
    v_id_ajuste integer;
    v_id_descarte integer;

    v_motivo integer;
    v_motivo_otro integer;
    v_motivo_inexistente integer;

    v_respuesta jsonb;

    v_saldo_antes numeric;
    v_saldo_despues numeric;
    v_saldo_esperado numeric;

    v_movimientos_antes bigint;
    v_movimientos_despues bigint;
    v_ajustes_antes bigint;
    v_ajustes_despues bigint;
    v_descartes_antes bigint;
    v_descartes_despues bigint;

    v_estado_antes jsonb;
    v_estado_despues jsonb;
    v_estado_original jsonb;
    v_estado_final jsonb;

    v_usuario uuid;
    v_rollo_operacion integer;

    v_movimiento_enviado integer;

    v_fecha date :=
        (now() AT TIME ZONE 'America/La_Paz')::date;

    v_prefijo text :=
        'PRUEBA44_E_' ||
        replace(gen_random_uuid()::text, '-', '');

    v_funcion_fallo text :=
        'fn_prueba44_' ||
        replace(gen_random_uuid()::text, '-', '');

    v_trigger_fallo text :=
        'trg_prueba44_' ||
        replace(gen_random_uuid()::text, '-', '');

    v_tabla_fallo text;

BEGIN

    -- ========================================================
    -- 1. REGISTRAR ESTADO ORIGINAL
    -- ========================================================

    SELECT jsonb_build_object(

        'proveedores',
            (SELECT count(*) FROM public.proveedores),

        'telas',
            (SELECT count(*) FROM public.telas),

        'sucursales',
            (SELECT count(*) FROM public.sucursales),

        'asociaciones',
            (SELECT count(*) FROM public.existencias_sucursal),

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
    INTO v_estado_original;


    -- ========================================================
    -- 2. SUBTRANSACCIÓN DE PRUEBAS
    -- ========================================================

    BEGIN

        -- ====================================================
        -- 2.1. SELECCIONAR USUARIOS Y DATOS DE REFERENCIA
        -- ====================================================

        SELECT u.id_usuario
        INTO v_admin
        FROM public.usuarios u
        JOIN public.roles r ON r.id_rol = u.id_rol
        WHERE u.activo = true
          AND r.codigo = 'ADMINISTRADOR'
        ORDER BY u.id_usuario
        LIMIT 1;


        SELECT u.id_usuario, u.id_sucursal
        INTO v_encargado, v_sucursal
        FROM public.usuarios u
        JOIN public.roles r ON r.id_rol = u.id_rol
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
        JOIN public.roles r ON r.id_rol = u.id_rol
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
        INTO v_tipo
        FROM public.tipos_tela
        ORDER BY id_tipo_tela
        LIMIT 1;


        SELECT id_motivo_descarte
        INTO v_motivo
        FROM public.motivos_descarte
        WHERE codigo = 'ERROR_CORTE';


        SELECT id_motivo_descarte
        INTO v_motivo_otro
        FROM public.motivos_descarte
        WHERE codigo = 'OTRO';


        SELECT g.id
        INTO v_motivo_inexistente
        FROM generate_series(1, 10000) AS g(id)
        WHERE NOT EXISTS (
            SELECT 1
            FROM public.motivos_descarte m
            WHERE m.id_motivo_descarte = g.id
        )
        LIMIT 1;


        IF v_admin IS NULL
           OR v_encargado IS NULL
           OR v_vendedor IS NULL
           OR v_sucursal IS NULL
           OR v_otra_sucursal IS NULL
           OR v_tipo IS NULL
           OR v_motivo IS NULL
           OR v_motivo_otro IS NULL
           OR v_motivo_inexistente IS NULL
        THEN

            RAISE EXCEPTION
                'No existen suficientes datos de referencia.';

        END IF;


        -- ====================================================
        -- 2.2. CREAR DATOS EXCLUSIVOS DE PRUEBA
        -- ====================================================

        INSERT INTO public.proveedores (
            razon_social
        )
        VALUES (
            v_prefijo || ' Proveedor'
        )
        RETURNING id_proveedor
        INTO v_proveedor;


        INSERT INTO public.sucursales (
            nombre,
            direccion,
            es_matriz,
            activo
        )
        VALUES (
            v_prefijo || ' Sucursal',
            'Direccion exclusiva de pruebas',
            false,
            true
        )
        RETURNING id_sucursal
        INTO v_sucursal_prueba;


        INSERT INTO public.telas (
            id_tipo_tela,
            nombre,
            color,
            ancho,
            precio_venta,
            activo
        )
        VALUES (
            v_tipo,
            v_prefijo || ' Tela principal',
            'Azul',
            1.50,
            50.00,
            true
        )
        RETURNING id_tela
        INTO v_tela;


        INSERT INTO public.telas (
            id_tipo_tela,
            nombre,
            color,
            ancho,
            precio_venta,
            activo
        )
        VALUES (
            v_tipo,
            v_prefijo || ' Tela sucursal prueba',
            'Verde',
            1.50,
            45.00,
            true
        )
        RETURNING id_tela
        INTO v_tela_prueba;


        -- ====================================================
        -- 2.3. REGISTRAR DOS ROLLOS EN LA SUCURSAL PRINCIPAL
        -- ====================================================

        v_respuesta := public.clv_registrar_recepcion(

            v_admin,
            v_proveedor,
            v_sucursal,
            v_fecha,

            jsonb_build_array(

                jsonb_build_object(
                    'id_tela', v_tela,
                    'metros_iniciales', 50,
                    'precio_compra_total', 1000
                ),

                jsonb_build_object(
                    'id_tela', v_tela,
                    'metros_iniciales', 20,
                    'precio_compra_total', 400
                )

            ),

            gen_random_uuid(),
            NULL,
            'Recepcion exclusiva de pruebas'

        );


        v_rollo :=
            (v_respuesta -> 'rollos' -> 0
                ->> 'id_rollo')::integer;

        v_rollo_secundario :=
            (v_respuesta -> 'rollos' -> 1
                ->> 'id_rollo')::integer;

        v_movimiento_inicial :=
            (v_respuesta -> 'rollos' -> 0
                ->> 'id_ultimo_movimiento')::integer;


        -- Rollo independiente en otra sucursal.

        v_respuesta := public.clv_registrar_recepcion(

            v_admin,
            v_proveedor,
            v_otra_sucursal,
            v_fecha,

            jsonb_build_array(
                jsonb_build_object(
                    'id_tela', v_tela,
                    'metros_iniciales', 30,
                    'precio_compra_total', 600
                )
            ),

            gen_random_uuid(),
            NULL,
            NULL

        );


        v_rollo_otra_sucursal :=
            (v_respuesta -> 'rollos' -> 0
                ->> 'id_rollo')::integer;


        -- Rollo en sucursal sin usuarios asociados.
        -- Permite evaluar exclusivamente la restricción de stock.

        PERFORM public.clv_registrar_recepcion(

            v_admin,
            v_proveedor,
            v_sucursal_prueba,
            v_fecha,

            jsonb_build_array(
                jsonb_build_object(
                    'id_tela', v_tela_prueba,
                    'metros_iniciales', 15,
                    'precio_compra_total', 300
                )
            ),

            gen_random_uuid(),
            NULL,
            NULL

        );


        -- ====================================================
        -- 3. PRUEBAS DE EXISTENCIAS
        -- ====================================================

        FOR v_caso IN

            SELECT *
            FROM (
                VALUES

                (
                    'PI-E01',
                    'Calcular existencias mediante suma de rollos',
                    'CONDICION',
                    format(
                        'SELECT SUM(metros_disponibles) = 70
                         FROM public.rollos
                         WHERE id_tela = %s
                           AND id_sucursal = %s',
                        v_tela,
                        v_sucursal
                    ),
                    NULL::text
                ),

                (
                    'PI-E02',
                    'Impedir saldo negativo',
                    'SQL',
                    format(
                        'UPDATE public.rollos
                         SET metros_disponibles = -1
                         WHERE id_rollo = %s',
                        v_rollo
                    ),
                    '23514'
                ),

                (
                    'PI-E03',
                    'Impedir desactivacion de tela con stock',
                    'SQL',
                    format(
                        'UPDATE public.telas
                         SET activo = false
                         WHERE id_tela = %s',
                        v_tela
                    ),
                    '23514'
                ),

                (
                    'PI-E04',
                    'Impedir desactivacion de sucursal con stock',
                    'SQL',
                    format(
                        'UPDATE public.sucursales
                         SET activo = false
                         WHERE id_sucursal = %s',
                        v_sucursal_prueba
                    ),
                    '23514'
                ),

                (
                    'PI-E05',
                    'Impedir desactivacion de asociacion con stock',
                    'SQL',
                    format(
                        'UPDATE public.existencias_sucursal
                         SET activo = false
                         WHERE id_tela = %s
                           AND id_sucursal = %s',
                        v_tela,
                        v_sucursal
                    ),
                    '23514'
                ),

                (
                    'PI-E06',
                    'Impedir modificacion de movimiento historico',
                    'SQL',
                    format(
                        'UPDATE public.movimientos_existencias
                         SET fecha_registro = now()
                         WHERE id_movimiento = %s',
                        v_movimiento_inicial
                    ),
                    '23514'
                ),

                (
                    'PI-E07',
                    'Impedir eliminacion de movimiento historico',
                    'SQL',
                    format(
                        'DELETE FROM public.movimientos_existencias
                         WHERE id_movimiento = %s',
                        v_movimiento_inicial
                    ),
                    '23514'
                )

            ) AS casos (
                codigo,
                descripcion,
                modo,
                sentencia,
                esperado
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

                    RAISE EXCEPTION USING
                        ERRCODE = 'ZX004',
                        MESSAGE = 'Operacion invalida aceptada';

                END IF;

            EXCEPTION

                WHEN SQLSTATE 'ZX004' THEN
                    v_error := NULL;
                    v_mensaje := 'Operacion invalida aceptada';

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
                    v_caso.esperado;

            END IF;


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
                        'error_esperado', v_caso.esperado,
                        'error_obtenido', v_error,
                        'detalle', COALESCE(
                            v_mensaje,
                            'Condicion verificada'
                        )
                    )
                );

        END LOOP;


        -- ====================================================
        -- 4. PRUEBAS DE AJUSTES, DESCARTES Y AUTORIZACIÓN
        --
        -- AJUSTE: cantidad = metraje físico encontrado.
        -- DESCARTE: cantidad = metros a descontar.
        --
        -- El último movimiento se consulta antes de cada caso.
        -- Los casos AT03 y AT04 utilizan deliberadamente
        -- un identificador desactualizado.
        -- ====================================================

        FOR v_caso IN

            SELECT *
            FROM (
                VALUES

                -- AJUSTES

                (1, 'PI-A01',
                 'Registrar ajuste positivo',
                 'AJUSTE', 52::numeric,
                 'Verificacion fisica'::text,
                 NULL::integer, NULL::text,
                 NULL::text, 'ADMIN'::text,
                 'PRINCIPAL'::text, 52::numeric,
                 false, NULL::text),

                (2, 'PI-A02',
                 'Registrar ajuste negativo',
                 'AJUSTE', 47,
                 'Diferencia fisica',
                 NULL, NULL, NULL,
                 'ADMIN', 'PRINCIPAL', 47,
                 false, NULL),

                (3, 'PI-A03',
                 'Permitir ajuste superior al metraje inicial',
                 'AJUSTE', 60,
                 'Metraje fisico superior',
                 NULL, NULL, NULL,
                 'ADMIN', 'PRINCIPAL', 60,
                 false, NULL),

                (4, 'PI-A04',
                 'Rechazar ajuste sin variacion',
                 'AJUSTE', 60,
                 'Sin diferencia',
                 NULL, NULL, '22023',
                 'ADMIN', 'PRINCIPAL', 60,
                 false, NULL),

                (5, 'PI-A05',
                 'Rechazar metraje fisico negativo',
                 'AJUSTE', -1,
                 'Prueba negativa',
                 NULL, NULL, '22023',
                 'ADMIN', 'PRINCIPAL', 60,
                 false, NULL),

                (6, 'PI-A06',
                 'Rechazar precision decimal invalida',
                 'AJUSTE', 59.125,
                 'Prueba precision',
                 NULL, NULL, '22023',
                 'ADMIN', 'PRINCIPAL', 60,
                 false, NULL),

                (7, 'PI-A07',
                 'Rechazar ajuste sin motivo',
                 'AJUSTE', 59,
                 NULL,
                 NULL, NULL, '22023',
                 'ADMIN', 'PRINCIPAL', 60,
                 false, NULL),

                (8, 'PI-A08',
                 'Rechazar motivo formado por espacios',
                 'AJUSTE', 59,
                 '     ',
                 NULL, NULL, '22023',
                 'ADMIN', 'PRINCIPAL', 60,
                 false, NULL),

                (9, 'PI-A09',
                 'Agotar rollo mediante ajuste',
                 'AJUSTE', 0,
                 'Inventario fisico agotado',
                 NULL, NULL, NULL,
                 'ADMIN', 'PRINCIPAL', 0,
                 false, NULL),

                (10, 'PI-A10',
                 'Recuperar rollo agotado',
                 'AJUSTE', 10,
                 'Metraje encontrado',
                 NULL, NULL, NULL,
                 'ADMIN', 'PRINCIPAL', 10,
                 false, NULL),

                -- DESCARTES

                (11, 'PI-D01',
                 'Registrar descarte valido',
                 'DESCARTE', 2.50,
                 NULL,
                 v_motivo, NULL, NULL,
                 'ADMIN', 'PRINCIPAL', 7.50,
                 false, NULL),

                (12, 'PI-D02',
                 'Rechazar descarte superior al saldo',
                 'DESCARTE', 8,
                 NULL,
                 v_motivo, NULL, '23514',
                 'ADMIN', 'PRINCIPAL', 7.50,
                 false, NULL),

                (13, 'PI-D03',
                 'Rechazar descarte igual a cero',
                 'DESCARTE', 0,
                 NULL,
                 v_motivo, NULL, '22023',
                 'ADMIN', 'PRINCIPAL', 7.50,
                 false, NULL),

                (14, 'PI-D04',
                 'Rechazar descarte negativo',
                 'DESCARTE', -1,
                 NULL,
                 v_motivo, NULL, '22023',
                 'ADMIN', 'PRINCIPAL', 7.50,
                 false, NULL),

                (15, 'PI-D05',
                 'Rechazar precision invalida de descarte',
                 'DESCARTE', 1.125,
                 NULL,
                 v_motivo, NULL, '22023',
                 'ADMIN', 'PRINCIPAL', 7.50,
                 false, NULL),

                (16, 'PI-D06',
                 'Rechazar motivo inexistente',
                 'DESCARTE', 1,
                 NULL,
                 v_motivo_inexistente, NULL, '22023',
                 'ADMIN', 'PRINCIPAL', 7.50,
                 false, NULL),

                (17, 'PI-D07',
                 'Rechazar Otro sin descripcion',
                 'DESCARTE', 1,
                 NULL,
                 v_motivo_otro, NULL, '22023',
                 'ADMIN', 'PRINCIPAL', 7.50,
                 false, NULL),

                (18, 'PI-D08',
                 'Rechazar Otro con descripcion vacia',
                 'DESCARTE', 1,
                 NULL,
                 v_motivo_otro, '   ', '22023',
                 'ADMIN', 'PRINCIPAL', 7.50,
                 false, NULL),

                (19, 'PI-D09',
                 'Registrar Otro con descripcion',
                 'DESCARTE', 1.50,
                 NULL,
                 v_motivo_otro, 'Deterioro identificado', NULL,
                 'ADMIN', 'PRINCIPAL', 6,
                 false, NULL),

                (20, 'PI-D10',
                 'Agotar rollo mediante descarte',
                 'DESCARTE', 6,
                 NULL,
                 v_motivo, NULL, NULL,
                 'ADMIN', 'PRINCIPAL', 0,
                 false, NULL),

                (21, 'PI-D11',
                 'Rechazar descarte sobre rollo agotado',
                 'DESCARTE', 1,
                 NULL,
                 v_motivo, NULL, '23514',
                 'ADMIN', 'PRINCIPAL', 0,
                 false, NULL),

                -- AUTORIZACIÓN

                (22, 'PI-SEG04',
                 'Permitir ajuste de encargado en su sucursal',
                 'AJUSTE', 15,
                 'Verificacion de encargado',
                 NULL, NULL, NULL,
                 'ENCARGADO', 'PRINCIPAL', 15,
                 false, NULL),

                (23, 'PI-SEG05',
                 'Impedir ajuste de encargado en otra sucursal',
                 'AJUSTE', 25,
                 'Prueba de alcance',
                 NULL, NULL, '42501',
                 'ENCARGADO', 'OTRA', 30,
                 false, NULL),

                (24, 'PI-SEG06',
                 'Impedir ajuste realizado por vendedor',
                 'AJUSTE', 10,
                 'Prueba de rol',
                 NULL, NULL, '42501',
                 'VENDEDOR', 'PRINCIPAL', 15,
                 false, NULL),

                (25, 'PI-SEG07',
                 'Permitir descarte de encargado en su sucursal',
                 'DESCARTE', 2,
                 NULL,
                 v_motivo, NULL, NULL,
                 'ENCARGADO', 'PRINCIPAL', 13,
                 false, NULL),

                (26, 'PI-SEG08',
                 'Impedir descarte de encargado en otra sucursal',
                 'DESCARTE', 1,
                 NULL,
                 v_motivo, NULL, '42501',
                 'ENCARGADO', 'OTRA', 30,
                 false, NULL),

                (27, 'PI-SEG09',
                 'Impedir descarte realizado por vendedor',
                 'DESCARTE', 1,
                 NULL,
                 v_motivo, NULL, '42501',
                 'VENDEDOR', 'PRINCIPAL', 13,
                 false, NULL),

                -- INFORMACIÓN DESACTUALIZADA

                (28, 'PI-AT03',
                 'Rechazar ajuste con movimiento desactualizado',
                 'AJUSTE', 12,
                 'Formulario desactualizado',
                 NULL, NULL, '40001',
                 'ADMIN', 'PRINCIPAL', 13,
                 true, NULL),

                (29, 'PI-AT04',
                 'Rechazar descarte con movimiento desactualizado',
                 'DESCARTE', 1,
                 NULL,
                 v_motivo, NULL, '40001',
                 'ADMIN', 'PRINCIPAL', 13,
                 true, NULL),

                -- ATOMICIDAD DURANTE ESCRITURA

                (30, 'PI-AT05',
                 'Revertir ajuste ante fallo de escritura',
                 'AJUSTE', 12,
                 'Fallo controlado de ajuste',
                 NULL, NULL, 'ZX005',
                 'ADMIN', 'PRINCIPAL', 13,
                 false, 'ajustes_existencias'),

                (31, 'PI-AT06',
                 'Revertir descarte ante fallo de escritura',
                 'DESCARTE', 1,
                 NULL,
                 v_motivo, NULL, 'ZX005',
                 'ADMIN', 'PRINCIPAL', 13,
                 false, 'descartes')

            ) AS casos (
                orden,
                codigo,
                descripcion,
                operacion,
                cantidad,
                motivo_ajuste,
                motivo_descarte,
                descripcion_descarte,
                esperado,
                rol,
                destino,
                saldo_esperado,
                desactualizado,
                tabla_fallo
            )

            ORDER BY orden

        LOOP

            v_error := NULL;
            v_mensaje := NULL;
            v_respuesta := NULL;
            v_condicion := false;

            v_usuario := CASE v_caso.rol
                WHEN 'ADMIN' THEN v_admin
                WHEN 'ENCARGADO' THEN v_encargado
                ELSE v_vendedor
            END;

            v_rollo_operacion := CASE v_caso.destino
                WHEN 'OTRA' THEN v_rollo_otra_sucursal
                ELSE v_rollo
            END;


            -- ================================================
            -- 4.1. CAPTURAR ESTADO ANTERIOR
            -- ================================================

            SELECT metros_disponibles
            INTO v_saldo_antes
            FROM public.rollos
            WHERE id_rollo = v_rollo_operacion;


            SELECT max(id_movimiento), count(*)
            INTO v_ultimo_movimiento, v_movimientos_antes
            FROM public.movimientos_existencias
            WHERE id_rollo = v_rollo_operacion;


            SELECT count(*)
            INTO v_ajustes_antes
            FROM public.ajustes_existencias a
            JOIN public.movimientos_existencias m
              ON m.id_movimiento = a.id_movimiento
            WHERE m.id_rollo = v_rollo_operacion;


            SELECT count(*)
            INTO v_descartes_antes
            FROM public.descartes d
            JOIN public.movimientos_existencias m
              ON m.id_movimiento = d.id_movimiento
            WHERE m.id_rollo = v_rollo_operacion;


            v_movimiento_enviado := CASE
                WHEN v_caso.desactualizado
                    THEN v_movimiento_inicial
                ELSE v_ultimo_movimiento
            END;


            -- ================================================
            -- 4.2. INYECTAR FALLO CONTROLADO
            -- ================================================

            IF v_caso.tabla_fallo IS NOT NULL THEN

                EXECUTE format(

                    $ddl$

                    CREATE FUNCTION public.%I()
                    RETURNS trigger
                    LANGUAGE plpgsql
                    SET search_path TO ''
                    AS $fallo$
                    BEGIN

                        IF EXISTS (
                            SELECT 1
                            FROM public.movimientos_existencias m
                            WHERE m.id_movimiento =
                                  NEW.id_movimiento
                              AND m.id_rollo = %s
                        ) THEN

                            RAISE EXCEPTION USING
                                ERRCODE = 'ZX005',
                                MESSAGE = 'Fallo controlado de escritura';

                        END IF;

                        RETURN NEW;

                    END;
                    $fallo$

                    $ddl$,

                    v_funcion_fallo,
                    v_rollo_operacion

                );


                EXECUTE format(
                    'CREATE TRIGGER %I
                     BEFORE INSERT ON public.%I
                     FOR EACH ROW
                     EXECUTE FUNCTION public.%I()',
                    v_trigger_fallo,
                    v_caso.tabla_fallo,
                    v_funcion_fallo
                );

            END IF;


            -- ================================================
            -- 4.3. EJECUTAR OPERACIÓN
            -- ================================================

            BEGIN

                IF v_caso.operacion = 'AJUSTE' THEN

                    v_respuesta :=
                        public.clv_registrar_ajuste(
                            v_usuario,
                            v_rollo_operacion,
                            v_movimiento_enviado,
                            v_caso.cantidad,
                            v_caso.motivo_ajuste,
                            NULL
                        );

                ELSE

                    v_respuesta :=
                        public.clv_registrar_descarte(
                            v_usuario,
                            v_rollo_operacion,
                            v_movimiento_enviado,
                            v_caso.cantidad,
                            v_caso.motivo_descarte,
                            v_caso.descripcion_descarte
                        );

                END IF;


                IF v_caso.esperado IS NOT NULL THEN

                    RAISE EXCEPTION USING
                        ERRCODE = 'ZX004',
                        MESSAGE = 'Operacion invalida aceptada';

                END IF;


            EXCEPTION

                WHEN SQLSTATE 'ZX004' THEN

                    v_error := NULL;
                    v_mensaje := 'Operacion invalida aceptada';

                WHEN OTHERS THEN

                    GET STACKED DIAGNOSTICS
                        v_error = RETURNED_SQLSTATE,
                        v_mensaje = MESSAGE_TEXT;

            END;


            -- ================================================
            -- 4.4. RETIRAR FALLO CONTROLADO
            -- ================================================

            IF v_caso.tabla_fallo IS NOT NULL THEN

                EXECUTE format(
                    'DROP TRIGGER %I ON public.%I',
                    v_trigger_fallo,
                    v_caso.tabla_fallo
                );

                EXECUTE format(
                    'DROP FUNCTION public.%I()',
                    v_funcion_fallo
                );

            END IF;


            -- ================================================
            -- 4.5. CAPTURAR ESTADO POSTERIOR
            -- ================================================

            SELECT metros_disponibles
            INTO v_saldo_despues
            FROM public.rollos
            WHERE id_rollo = v_rollo_operacion;


            SELECT count(*)
            INTO v_movimientos_despues
            FROM public.movimientos_existencias
            WHERE id_rollo = v_rollo_operacion;


            SELECT count(*)
            INTO v_ajustes_despues
            FROM public.ajustes_existencias a
            JOIN public.movimientos_existencias m
              ON m.id_movimiento = a.id_movimiento
            WHERE m.id_rollo = v_rollo_operacion;


            SELECT count(*)
            INTO v_descartes_despues
            FROM public.descartes d
            JOIN public.movimientos_existencias m
              ON m.id_movimiento = d.id_movimiento
            WHERE m.id_rollo = v_rollo_operacion;


            -- ================================================
            -- 4.6. EVALUAR RESULTADOS
            -- ================================================

            IF v_caso.esperado IS NULL THEN

                v_condicion :=

                    v_error IS NULL

                    AND v_saldo_despues =
                        v_caso.saldo_esperado

                    AND v_movimientos_despues =
                        v_movimientos_antes + 1

                    AND (
                        v_respuesta ->> 'saldo_anterior'
                    )::numeric = v_saldo_antes

                    AND (
                        v_respuesta ->> 'saldo_resultante'
                    )::numeric = v_saldo_despues

                    AND (
                        v_respuesta ->> 'variacion_metros'
                    )::numeric =
                        v_saldo_despues - v_saldo_antes

                    AND EXISTS (

                        SELECT 1
                        FROM public.movimientos_existencias m

                        WHERE m.id_movimiento =
                            (v_respuesta ->> 'id_movimiento')::integer

                          AND m.id_rollo = v_rollo_operacion
                          AND m.id_usuario = v_usuario
                          AND m.saldo_anterior = v_saldo_antes
                          AND m.saldo_resultante = v_saldo_despues

                          AND m.variacion_metros =
                              v_saldo_despues - v_saldo_antes

                          AND m.tipo_movimiento = CASE

                              WHEN v_caso.operacion = 'DESCARTE'
                                  THEN 'DESCARTE'

                              WHEN v_saldo_despues > v_saldo_antes
                                  THEN 'AJUSTE_POSITIVO'

                              ELSE 'AJUSTE_NEGATIVO'

                          END
                    );


                IF v_caso.operacion = 'AJUSTE' THEN

                    v_condicion :=

                        v_condicion

                        AND v_ajustes_despues =
                            v_ajustes_antes + 1

                        AND v_descartes_despues =
                            v_descartes_antes

                        AND EXISTS (
                            SELECT 1
                            FROM public.ajustes_existencias a
                            WHERE a.id_ajuste =
                                (v_respuesta ->> 'id_ajuste')::integer
                              AND a.id_movimiento =
                                (v_respuesta ->> 'id_movimiento')::integer
                              AND a.motivo = v_caso.motivo_ajuste
                        );


                    IF v_condicion IS TRUE THEN

                        v_id_ajuste :=
                            (v_respuesta ->> 'id_ajuste')::integer;

                    END IF;

                ELSE

                    v_condicion :=

                        v_condicion

                        AND v_descartes_despues =
                            v_descartes_antes + 1

                        AND v_ajustes_despues =
                            v_ajustes_antes

                        AND EXISTS (
                            SELECT 1
                            FROM public.descartes d
                            WHERE d.id_descarte =
                                (v_respuesta ->> 'id_descarte')::integer
                              AND d.id_movimiento =
                                (v_respuesta ->> 'id_movimiento')::integer
                              AND d.id_motivo_descarte =
                                  v_caso.motivo_descarte
                              AND d.descripcion IS NOT DISTINCT FROM
                                  v_caso.descripcion_descarte
                        );


                    IF v_condicion IS TRUE THEN

                        v_id_descarte :=
                            (v_respuesta ->> 'id_descarte')::integer;

                    END IF;

                END IF;


            ELSE

                -- Las operaciones rechazadas no deben
                -- alterar saldos ni generar registros.

                v_condicion :=

                    v_error IS NOT DISTINCT FROM
                        v_caso.esperado

                    AND v_saldo_antes = v_saldo_despues

                    AND v_movimientos_antes =
                        v_movimientos_despues

                    AND v_ajustes_antes =
                        v_ajustes_despues

                    AND v_descartes_antes =
                        v_descartes_despues;

            END IF;


            v_aprobada := v_condicion IS TRUE;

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

                        'error_esperado', v_caso.esperado,

                        'error_obtenido', v_error,

                        'detalle', COALESCE(
                            v_mensaje,
                            'Estado y movimiento verificados'
                        ),

                        'saldo_anterior', v_saldo_antes,

                        'saldo_resultante', v_saldo_despues,

                        'movimientos_antes',
                            v_movimientos_antes,

                        'movimientos_despues',
                            v_movimientos_despues,

                        'ajustes_antes', v_ajustes_antes,

                        'ajustes_despues', v_ajustes_despues,

                        'descartes_antes', v_descartes_antes,

                        'descartes_despues', v_descartes_despues

                    )
                );

        END LOOP;


        -- ====================================================
        -- 5. PI-A11: REACTIVACIÓN DE ASOCIACIÓN
        -- ====================================================

        v_error := NULL;
        v_mensaje := NULL;

        BEGIN

            -- Agotar ambos rollos de la misma asociación.

            SELECT max(id_movimiento)
            INTO v_ultimo_movimiento
            FROM public.movimientos_existencias
            WHERE id_rollo = v_rollo;


            IF (
                SELECT metros_disponibles
                FROM public.rollos
                WHERE id_rollo = v_rollo
            ) > 0 THEN

                PERFORM public.clv_registrar_ajuste(
                    v_admin,
                    v_rollo,
                    v_ultimo_movimiento,
                    0,
                    'Preparacion de prueba de reactivacion',
                    NULL
                );

            END IF;


            SELECT max(id_movimiento)
            INTO v_ultimo_movimiento
            FROM public.movimientos_existencias
            WHERE id_rollo = v_rollo_secundario;


            PERFORM public.clv_registrar_ajuste(
                v_admin,
                v_rollo_secundario,
                v_ultimo_movimiento,
                0,
                'Preparacion de asociacion sin existencias',
                NULL
            );


            UPDATE public.existencias_sucursal
            SET activo = false
            WHERE id_tela = v_tela
              AND id_sucursal = v_sucursal;


            SELECT max(id_movimiento)
            INTO v_ultimo_movimiento
            FROM public.movimientos_existencias
            WHERE id_rollo = v_rollo;


            v_respuesta :=
                public.clv_registrar_ajuste(
                    v_admin,
                    v_rollo,
                    v_ultimo_movimiento,
                    5,
                    'Recuperacion de rollo agotado',
                    NULL
                );


            v_condicion :=

                EXISTS (
                    SELECT 1
                    FROM public.existencias_sucursal
                    WHERE id_tela = v_tela
                      AND id_sucursal = v_sucursal
                      AND activo = true
                )

                AND (
                    SELECT metros_disponibles
                    FROM public.rollos
                    WHERE id_rollo = v_rollo
                ) = 5

                AND (
                    v_respuesta ->> 'tipo_movimiento'
                ) = 'AJUSTE_POSITIVO'

                AND (
                    v_respuesta ->> 'saldo_anterior'
                )::numeric = 0

                AND (
                    v_respuesta ->> 'saldo_resultante'
                )::numeric = 5;


        EXCEPTION WHEN OTHERS THEN

            v_condicion := false;

            GET STACKED DIAGNOSTICS
                v_error = RETURNED_SQLSTATE,
                v_mensaje = MESSAGE_TEXT;

        END;


        v_aprobada := v_condicion IS TRUE;
        v_total := v_total + 1;

        IF v_aprobada THEN
            v_aprobadas := v_aprobadas + 1;
        ELSE
            v_fallidas := v_fallidas + 1;
        END IF;


        v_resultados := v_resultados ||
            jsonb_build_array(
                jsonb_build_object(
                    'codigo', 'PI-A11',
                    'descripcion',
                        'Reactivar asociacion mediante ajuste positivo',
                    'resultado',
                        CASE WHEN v_aprobada
                            THEN 'APROBADA'
                            ELSE 'FALLIDA'
                        END,
                    'detalle', COALESCE(
                        v_error || ': ' || v_mensaje,
                        'Reactivacion y saldo evaluados'
                    )
                )
            );


        -- ====================================================
        -- 6. PI-A12: AJUSTE SOBRE TELA INACTIVA
        -- ====================================================

        v_error := NULL;
        v_mensaje := NULL;
        v_condicion := false;

        BEGIN

            -- Agotar todos los rollos de la tela de prueba
            -- en las distintas sucursales.

            FOR v_caso IN

                SELECT id_rollo
                FROM public.rollos
                WHERE id_tela = v_tela
                  AND metros_disponibles > 0
                ORDER BY id_rollo

            LOOP

                SELECT max(id_movimiento)
                INTO v_ultimo_movimiento
                FROM public.movimientos_existencias
                WHERE id_rollo = v_caso.id_rollo;


                PERFORM public.clv_registrar_ajuste(
                    v_admin,
                    v_caso.id_rollo,
                    v_ultimo_movimiento,
                    0,
                    'Preparacion de tela inactiva',
                    NULL
                );

            END LOOP;


            UPDATE public.telas
            SET activo = false
            WHERE id_tela = v_tela;


            SELECT max(id_movimiento)
            INTO v_ultimo_movimiento
            FROM public.movimientos_existencias
            WHERE id_rollo = v_rollo;


            BEGIN

                PERFORM public.clv_registrar_ajuste(
                    v_admin,
                    v_rollo,
                    v_ultimo_movimiento,
                    5,
                    'Ajuste no permitido',
                    NULL
                );


                RAISE EXCEPTION USING
                    ERRCODE = 'ZX004',
                    MESSAGE = 'Operacion invalida aceptada';


            EXCEPTION

                WHEN SQLSTATE 'ZX004' THEN

                    v_error := NULL;
                    v_mensaje := 'Operacion invalida aceptada';

                WHEN OTHERS THEN

                    GET STACKED DIAGNOSTICS
                        v_error = RETURNED_SQLSTATE,
                        v_mensaje = MESSAGE_TEXT;

            END;


            v_condicion :=

                v_error = '23514'

                AND (
                    SELECT activo = false
                    FROM public.telas
                    WHERE id_tela = v_tela
                )

                AND (
                    SELECT metros_disponibles = 0
                    FROM public.rollos
                    WHERE id_rollo = v_rollo
                )

                AND (
                    SELECT max(id_movimiento)
                    FROM public.movimientos_existencias
                    WHERE id_rollo = v_rollo
                ) = v_ultimo_movimiento;


        EXCEPTION WHEN OTHERS THEN

            v_condicion := false;

            GET STACKED DIAGNOSTICS
                v_error = RETURNED_SQLSTATE,
                v_mensaje = MESSAGE_TEXT;

        END;


        v_aprobada := v_condicion IS TRUE;
        v_total := v_total + 1;

        IF v_aprobada THEN
            v_aprobadas := v_aprobadas + 1;
        ELSE
            v_fallidas := v_fallidas + 1;
        END IF;


        v_resultados := v_resultados ||
            jsonb_build_array(
                jsonb_build_object(
                    'codigo', 'PI-A12',
                    'descripcion',
                        'Impedir ajuste sobre tela inactiva',
                    'resultado',
                        CASE WHEN v_aprobada
                            THEN 'APROBADA'
                            ELSE 'FALLIDA'
                        END,
                    'error_esperado', '23514',
                    'error_obtenido', v_error,
                    'detalle', v_mensaje
                )
            );


        -- ====================================================
        -- 7. PROTECCIÓN DE AJUSTES Y DESCARTES HISTÓRICOS
        -- ====================================================

        FOR v_caso IN

            SELECT *
            FROM (
                VALUES

                (
                    'PI-A13',
                    'Impedir modificacion de ajuste confirmado',
                    'ajustes_existencias',
                    'id_ajuste',
                    v_id_ajuste,
                    'UPDATE',
                    'motivo = ''Cambio no autorizado'''
                ),

                (
                    'PI-A14',
                    'Impedir eliminacion de ajuste confirmado',
                    'ajustes_existencias',
                    'id_ajuste',
                    v_id_ajuste,
                    'DELETE',
                    NULL
                ),

                (
                    'PI-D12',
                    'Impedir modificacion de descarte confirmado',
                    'descartes',
                    'id_descarte',
                    v_id_descarte,
                    'UPDATE',
                    'descripcion = ''Cambio no autorizado'''
                ),

                (
                    'PI-D13',
                    'Impedir eliminacion de descarte confirmado',
                    'descartes',
                    'id_descarte',
                    v_id_descarte,
                    'DELETE',
                    NULL
                )

            ) AS casos (
                codigo,
                descripcion,
                tabla,
                columna_id,
                identificador,
                operacion,
                cambio
            )

            ORDER BY codigo

        LOOP

            v_error := NULL;
            v_mensaje := NULL;


            IF v_caso.identificador IS NULL THEN

                v_mensaje :=
                    'No existe registro especializado de referencia';

                v_aprobada := false;

            ELSE

                BEGIN

                    IF v_caso.operacion = 'UPDATE' THEN

                        EXECUTE format(
                            'UPDATE public.%I
                             SET %s
                             WHERE %I = %s',
                            v_caso.tabla,
                            v_caso.cambio,
                            v_caso.columna_id,
                            v_caso.identificador
                        );

                    ELSE

                        EXECUTE format(
                            'DELETE FROM public.%I
                             WHERE %I = %s',
                            v_caso.tabla,
                            v_caso.columna_id,
                            v_caso.identificador
                        );

                    END IF;


                    RAISE EXCEPTION USING
                        ERRCODE = 'ZX004',
                        MESSAGE = 'Operacion invalida aceptada';


                EXCEPTION

                    WHEN SQLSTATE 'ZX004' THEN

                        v_error := NULL;
                        v_mensaje := 'Operacion invalida aceptada';

                    WHEN OTHERS THEN

                        GET STACKED DIAGNOSTICS
                            v_error = RETURNED_SQLSTATE,
                            v_mensaje = MESSAGE_TEXT;

                END;


                v_aprobada :=
                    v_error IS NOT DISTINCT FROM '23514';

            END IF;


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
                        'error_esperado', '23514',
                        'error_obtenido', v_error,
                        'detalle', v_mensaje
                    )
                );

        END LOOP;


        -- ====================================================
        -- 8. PI-E08: CONTINUIDAD DEL HISTORIAL
        -- ====================================================

        WITH historial AS (

            SELECT

                m.*,

                row_number() OVER (
                    PARTITION BY m.id_rollo
                    ORDER BY m.id_movimiento
                ) AS orden,

                lag(m.saldo_resultante) OVER (
                    PARTITION BY m.id_rollo
                    ORDER BY m.id_movimiento
                ) AS saldo_previo,

                row_number() OVER (
                    PARTITION BY m.id_rollo
                    ORDER BY m.id_movimiento DESC
                ) AS orden_inverso

            FROM public.movimientos_existencias m

            JOIN public.rollos r
              ON r.id_rollo = m.id_rollo

            WHERE r.id_tela IN (
                v_tela,
                v_tela_prueba
            )

        )

        SELECT

            EXISTS (
                SELECT 1 FROM historial
            )

            AND NOT EXISTS (

                SELECT 1

                FROM historial h

                JOIN public.rollos r
                  ON r.id_rollo = h.id_rollo

                WHERE

                    h.saldo_resultante <>
                        h.saldo_anterior + h.variacion_metros

                    OR h.saldo_resultante < 0

                    OR (
                        h.orden = 1
                        AND (
                            h.tipo_movimiento <> 'RECEPCION'
                            OR h.saldo_anterior <> 0
                            OR h.saldo_resultante <>
                                r.metros_iniciales
                        )
                    )

                    OR (
                        h.orden > 1
                        AND (
                            h.saldo_anterior IS DISTINCT FROM
                                h.saldo_previo
                            OR h.tipo_movimiento = 'RECEPCION'
                        )
                    )

                    OR (
                        h.orden_inverso = 1
                        AND h.saldo_resultante <>
                            r.metros_disponibles
                    )

                    OR (
                        h.tipo_movimiento IN (
                            'AJUSTE_POSITIVO',
                            'AJUSTE_NEGATIVO'
                        )
                        AND NOT EXISTS (
                            SELECT 1
                            FROM public.ajustes_existencias a
                            WHERE a.id_movimiento =
                                  h.id_movimiento
                        )
                    )

                    OR (
                        h.tipo_movimiento = 'DESCARTE'
                        AND NOT EXISTS (
                            SELECT 1
                            FROM public.descartes d
                            WHERE d.id_movimiento =
                                  h.id_movimiento
                        )
                    )

            )

            AND NOT EXISTS (

                SELECT 1

                FROM public.rollos r

                WHERE r.id_tela IN (
                    v_tela,
                    v_tela_prueba
                )

                AND NOT EXISTS (
                    SELECT 1
                    FROM historial h
                    WHERE h.id_rollo = r.id_rollo
                )

            )

        INTO v_condicion;


        v_aprobada := v_condicion IS TRUE;
        v_total := v_total + 1;

        IF v_aprobada THEN
            v_aprobadas := v_aprobadas + 1;
        ELSE
            v_fallidas := v_fallidas + 1;
        END IF;


        v_resultados := v_resultados ||
            jsonb_build_array(
                jsonb_build_object(
                    'codigo', 'PI-E08',
                    'descripcion',
                        'Verificar continuidad y coherencia del historial',
                    'resultado',
                        CASE WHEN v_aprobada
                            THEN 'APROBADA'
                            ELSE 'FALLIDA'
                        END,
                    'detalle',
                        CASE WHEN v_aprobada THEN
                            'Historial y saldos consistentes'
                        ELSE
                            'Se detectaron inconsistencias'
                        END
                )
            );


        -- ====================================================
        -- 9. REVERTIR TODOS LOS DATOS DE PRUEBA
        -- ====================================================

        RAISE EXCEPTION USING

            ERRCODE = 'ZX001',

            MESSAGE =
                'FIN CONTROLADO DE PRUEBAS - REVERTIR CAMBIOS';


    EXCEPTION

        WHEN SQLSTATE 'ZX001' THEN

            RAISE NOTICE
                'Datos de prueba revertidos correctamente';

    END;


    -- ========================================================
    -- 10. VERIFICAR ESTADO FINAL
    -- ========================================================

    SELECT jsonb_build_object(

        'proveedores',
            (SELECT count(*) FROM public.proveedores),

        'telas',
            (SELECT count(*) FROM public.telas),

        'sucursales',
            (SELECT count(*) FROM public.sucursales),

        'asociaciones',
            (SELECT count(*) FROM public.existencias_sucursal),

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


    IF v_estado_final IS DISTINCT FROM v_estado_original

       OR EXISTS (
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

       OR EXISTS (
           SELECT 1
           FROM public.sucursales
           WHERE strpos(
               lower(nombre),
               lower(v_prefijo)
           ) = 1
       )

       OR EXISTS (
           SELECT 1
           FROM pg_proc p
           JOIN pg_namespace n
             ON n.oid = p.pronamespace
           WHERE n.nspname = 'public'
             AND p.proname = v_funcion_fallo
       )

       OR EXISTS (
           SELECT 1
           FROM pg_trigger
           WHERE tgname = v_trigger_fallo
       )

    THEN

        RAISE EXCEPTION
            'La comprobacion de limpieza final no fue satisfactoria.';

    END IF;


    -- ========================================================
    -- 11. INFORME FINAL
    -- ========================================================

    RAISE EXCEPTION USING

        ERRCODE = 'ZX002',

        MESSAGE = 'INFORME CONTROLADO DE PRUEBAS',

        DETAIL = jsonb_pretty(

            jsonb_build_object(

                'grupo',
                    'EXISTENCIAS, AJUSTES Y DESCARTES',

                'total_esperado', 45,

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
                    v_total = 45,

                'datos_prueba_revertidos', true,

                'estado_inicial', v_estado_original,

                'estado_final', v_estado_final,

                'resultados_individuales', v_resultados

            )

        );

END;

$pruebas$;

-- ============================================================
-- FIN CONTROLADO DE PRUEBAS
-- ============================================================
