
-- ============================================================
-- CASA LA VICTORIA
-- MIGRACIÓN 010: ACTUALIZACIÓN DE PERMISOS DE INVENTARIO
-- Objetivo 4.4
-- ============================================================

BEGIN;


-- ============================================================
-- 1. REGISTRAR EL NUEVO PERMISO
-- ============================================================

INSERT INTO public.permisos (
    codigo,
    descripcion
)
VALUES (
    'PRECIOS_COMPRA_REGISTRAR',
    'Registrar precios de compra durante la recepción de mercadería'
)
ON CONFLICT (codigo) DO NOTHING;


-- ============================================================
-- 2. ASIGNAR EL PERMISO A LOS ROLES AUTORIZADOS
-- ============================================================

INSERT INTO public.roles_permisos (
    id_rol,
    id_permiso
)

SELECT

    r.id_rol,
    p.id_permiso

FROM public.roles AS r

CROSS JOIN public.permisos AS p

WHERE r.codigo IN (
    'ADMINISTRADOR',
    'ENCARGADO'
)

AND p.codigo = 'PRECIOS_COMPRA_REGISTRAR'

ON CONFLICT (id_rol, id_permiso)
DO NOTHING;


-- ============================================================
-- 3. GARANTIZAR QUE EL VENDEDOR NO TENGA EL PERMISO
-- ============================================================

DELETE FROM public.roles_permisos AS rp

USING
    public.roles AS r,
    public.permisos AS p

WHERE rp.id_rol = r.id_rol

  AND rp.id_permiso = p.id_permiso

  AND r.codigo = 'VENDEDOR'

  AND p.codigo = 'PRECIOS_COMPRA_REGISTRAR';


-- ============================================================
-- 4. VERIFICACIÓN INTERNA DE PERMISOS
-- ============================================================

DO $verificacion$

DECLARE

    v_permiso text;
    v_rol text;

    v_esperado boolean;
    v_existe boolean;

BEGIN

    FOR v_permiso, v_rol, v_esperado IN

        SELECT permiso, rol, esperado

        FROM (

            VALUES

            -- Proveedores

            ('PROVEEDORES_GESTIONAR',
             'ADMINISTRADOR', true),

            ('PROVEEDORES_GESTIONAR',
             'ENCARGADO', false),

            ('PROVEEDORES_GESTIONAR',
             'VENDEDOR', false),


            ('PROVEEDORES_CAMBIAR_ESTADO',
             'ADMINISTRADOR', true),

            ('PROVEEDORES_CAMBIAR_ESTADO',
             'ENCARGADO', false),

            ('PROVEEDORES_CAMBIAR_ESTADO',
             'VENDEDOR', false),


            ('PROVEEDORES_CONSULTAR',
             'ADMINISTRADOR', true),

            ('PROVEEDORES_CONSULTAR',
             'ENCARGADO', true),

            ('PROVEEDORES_CONSULTAR',
             'VENDEDOR', false),


            -- Recepciones

            ('RECEPCIONES_REGISTRAR',
             'ADMINISTRADOR', true),

            ('RECEPCIONES_REGISTRAR',
             'ENCARGADO', true),

            ('RECEPCIONES_REGISTRAR',
             'VENDEDOR', false),


            ('RECEPCIONES_CONSULTAR',
             'ADMINISTRADOR', true),

            ('RECEPCIONES_CONSULTAR',
             'ENCARGADO', true),

            ('RECEPCIONES_CONSULTAR',
             'VENDEDOR', false),


            -- Precios de compra

            ('PRECIOS_COMPRA_REGISTRAR',
             'ADMINISTRADOR', true),

            ('PRECIOS_COMPRA_REGISTRAR',
             'ENCARGADO', true),

            ('PRECIOS_COMPRA_REGISTRAR',
             'VENDEDOR', false),


            ('PRECIOS_COMPRA_CONSULTAR',
             'ADMINISTRADOR', true),

            ('PRECIOS_COMPRA_CONSULTAR',
             'ENCARGADO', false),

            ('PRECIOS_COMPRA_CONSULTAR',
             'VENDEDOR', false),


            -- Etiquetas

            ('ROLLOS_GENERAR_ETIQUETA',
             'ADMINISTRADOR', true),

            ('ROLLOS_GENERAR_ETIQUETA',
             'ENCARGADO', true),

            ('ROLLOS_GENERAR_ETIQUETA',
             'VENDEDOR', false),


            -- Existencias

            ('EXISTENCIAS_CONSULTAR',
             'ADMINISTRADOR', true),

            ('EXISTENCIAS_CONSULTAR',
             'ENCARGADO', true),

            ('EXISTENCIAS_CONSULTAR',
             'VENDEDOR', true),


            -- Movimientos

            ('MOVIMIENTOS_CONSULTAR',
             'ADMINISTRADOR', true),

            ('MOVIMIENTOS_CONSULTAR',
             'ENCARGADO', true),

            ('MOVIMIENTOS_CONSULTAR',
             'VENDEDOR', false),


            -- Ajustes

            ('INVENTARIO_AJUSTAR',
             'ADMINISTRADOR', true),

            ('INVENTARIO_AJUSTAR',
             'ENCARGADO', true),

            ('INVENTARIO_AJUSTAR',
             'VENDEDOR', false),


            -- Descartes

            ('INVENTARIO_DESCARTAR',
             'ADMINISTRADOR', true),

            ('INVENTARIO_DESCARTAR',
             'ENCARGADO', true),

            ('INVENTARIO_DESCARTAR',
             'VENDEDOR', false)

        ) AS matriz(
            permiso,
            rol,
            esperado
        )

    LOOP

        -- Verificar que exista el permiso.

        IF NOT EXISTS (

            SELECT 1

            FROM public.permisos AS p

            WHERE p.codigo = v_permiso

        ) THEN

            RAISE EXCEPTION
                'No existe el permiso requerido: %',
                v_permiso;

        END IF;


        -- Verificar que exista el rol.

        IF NOT EXISTS (

            SELECT 1

            FROM public.roles AS r

            WHERE r.codigo = v_rol

        ) THEN

            RAISE EXCEPTION
                'No existe el rol requerido: %',
                v_rol;

        END IF;


        -- Comprobar la asignación efectiva.

        SELECT EXISTS (

            SELECT 1

            FROM public.roles_permisos AS rp

            JOIN public.roles AS r
              ON r.id_rol = rp.id_rol

            JOIN public.permisos AS p
              ON p.id_permiso = rp.id_permiso

            WHERE r.codigo = v_rol

              AND p.codigo = v_permiso

        )

        INTO v_existe;


        -- Comparar con la matriz aprobada.

        IF v_existe IS DISTINCT FROM v_esperado THEN

            RAISE EXCEPTION
                'Asignación incorrecta: rol %, permiso %, esperado %, obtenido %',
                v_rol,
                v_permiso,
                v_esperado,
                v_existe;

        END IF;

    END LOOP;


    RAISE NOTICE
        'MATRIZ DE PERMISOS DEL OBJETIVO 4.4 VERIFICADA';

END;
$verificacion$;


COMMIT;


-- ============================================================
-- 5. CONFIRMACIÓN FINAL
-- ============================================================

SELECT

    'MIGRACIÓN 010 COMPLETADA' AS resultado,

    (
        SELECT COUNT(*)
        FROM public.roles
    ) AS total_roles,

    (
        SELECT COUNT(*)
        FROM public.permisos
    ) AS total_permisos,

    (
        SELECT COUNT(*)
        FROM public.roles_permisos
    ) AS total_asignaciones;


-- ============================================================
-- FIN DE LA MIGRACIÓN 010
-- ============================================================
