
-- ============================================================
-- CASA LA VICTORIA
-- CORRECCIÓN 06: PERMISOS DE ALCANCE DE CONSULTA
-- ============================================================

BEGIN;

-- ============================================================
-- 1. REGISTRAR LOS NUEVOS PERMISOS
-- ============================================================

INSERT INTO public.permisos (codigo, descripcion)
VALUES
(
    'SUCURSALES_CONSULTAR_TODAS',
    'Consultar sucursales sin restricción a la sucursal asignada'
),
(
    'TELAS_CONSULTAR_TODAS',
    'Consultar telas sin restricción a la sucursal asignada'
),
(
    'TELAS_CONSULTAR_INACTIVAS',
    'Consultar telas inactivas dentro del alcance autorizado'
)
ON CONFLICT (codigo) DO NOTHING;


-- ============================================================
-- 2. ASIGNAR LOS NUEVOS PERMISOS AL ADMINISTRADOR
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
WHERE r.codigo = 'ADMINISTRADOR'
AND p.codigo IN (
    'SUCURSALES_CONSULTAR_TODAS',
    'TELAS_CONSULTAR_TODAS',
    'TELAS_CONSULTAR_INACTIVAS'
)
ON CONFLICT (id_rol, id_permiso) DO NOTHING;


-- ============================================================
-- 3. VERIFICAR LAS ASIGNACIONES ANTES DE CONFIRMAR
-- ============================================================

DO $$
BEGIN

    IF (
        SELECT COUNT(*)
        FROM public.permisos
        WHERE codigo IN (
            'SUCURSALES_CONSULTAR_TODAS',
            'TELAS_CONSULTAR_TODAS',
            'TELAS_CONSULTAR_INACTIVAS'
        )
    ) <> 3 THEN
        RAISE EXCEPTION
            'No se registraron todos los permisos de alcance';
    END IF;

    IF (
        SELECT COUNT(*)
        FROM public.roles_permisos rp
        JOIN public.roles r
            ON r.id_rol = rp.id_rol
        JOIN public.permisos p
            ON p.id_permiso = rp.id_permiso
        WHERE r.codigo = 'ADMINISTRADOR'
        AND p.codigo IN (
            'SUCURSALES_CONSULTAR_TODAS',
            'TELAS_CONSULTAR_TODAS',
            'TELAS_CONSULTAR_INACTIVAS'
        )
    ) <> 3 THEN
        RAISE EXCEPTION
            'No se asignaron todos los permisos al administrador';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.roles_permisos rp
        JOIN public.roles r
            ON r.id_rol = rp.id_rol
        JOIN public.permisos p
            ON p.id_permiso = rp.id_permiso
        WHERE r.codigo <> 'ADMINISTRADOR'
        AND p.codigo IN (
            'SUCURSALES_CONSULTAR_TODAS',
            'TELAS_CONSULTAR_TODAS',
            'TELAS_CONSULTAR_INACTIVAS'
        )
    ) THEN
        RAISE EXCEPTION
            'Se detectaron asignaciones de alcance no autorizadas';
    END IF;

    RAISE NOTICE
        'Permisos de alcance registrados y asignados correctamente';

END;
$$;

COMMIT;
