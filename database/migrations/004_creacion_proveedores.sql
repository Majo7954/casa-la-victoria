
-- ============================================================
-- CASA LA VICTORIA
-- MIGRACIÓN 004: CREACIÓN DE PROVEEDORES
-- Objetivo 4.4
-- ============================================================

BEGIN;

-- ============================================================
-- 1. CREACIÓN DE LA TABLA
-- ============================================================

CREATE TABLE public.proveedores (

    id_proveedor integer
        GENERATED ALWAYS AS IDENTITY,

    razon_social varchar NOT NULL,
    nit varchar,
    persona_contacto varchar,
    telefono varchar,
    correo varchar,
    direccion varchar,
    observaciones text,

    activo boolean NOT NULL DEFAULT true,

    fecha_creacion timestamptz
        NOT NULL DEFAULT now(),

    fecha_actualizacion timestamptz
        NOT NULL DEFAULT now(),

    CONSTRAINT proveedores_pkey
        PRIMARY KEY (id_proveedor),

    CONSTRAINT chk_proveedor_razon_social
        CHECK (
            btrim(
                regexp_replace(
                    razon_social,
                    '[[:space:]]+',
                    ' ',
                    'g'
                )
            ) <> ''
        ),

    CONSTRAINT chk_proveedor_nit
        CHECK (
            nit IS NULL
            OR btrim(nit) <> ''
        )
);

-- ============================================================
-- 2. ÍNDICES DE UNICIDAD
-- ============================================================

-- Evitar duplicados por diferencias de mayúsculas,
-- minúsculas y espacios.

CREATE UNIQUE INDEX uq_proveedor_razon_social_normalizada
ON public.proveedores (
    lower(
        btrim(
            regexp_replace(
                razon_social,
                '[[:space:]]+',
                ' ',
                'g'
            )
        )
    )
);

-- El NIT es opcional, pero no puede duplicarse
-- cuando se encuentra registrado.

CREATE UNIQUE INDEX uq_proveedor_nit_normalizado
ON public.proveedores (
    lower(
        btrim(
            regexp_replace(
                nit,
                '[[:space:]]+',
                ' ',
                'g'
            )
        )
    )
)
WHERE nit IS NOT NULL;

-- ============================================================
-- 3. NORMALIZACIÓN DE DATOS
-- ============================================================

CREATE OR REPLACE FUNCTION public.fn_normalizar_proveedor()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
BEGIN

    NEW.razon_social := btrim(
        regexp_replace(
            NEW.razon_social,
            '[[:space:]]+',
            ' ',
            'g'
        )
    );

    NEW.nit := NULLIF(
        btrim(
            regexp_replace(
                NEW.nit,
                '[[:space:]]+',
                ' ',
                'g'
            )
        ),
        ''
    );

    NEW.persona_contacto := NULLIF(
        btrim(
            regexp_replace(
                NEW.persona_contacto,
                '[[:space:]]+',
                ' ',
                'g'
            )
        ),
        ''
    );

    NEW.telefono := NULLIF(
        btrim(NEW.telefono),
        ''
    );

    NEW.correo := NULLIF(
        lower(btrim(NEW.correo)),
        ''
    );

    NEW.direccion := NULLIF(
        btrim(NEW.direccion),
        ''
    );

    NEW.observaciones := NULLIF(
        btrim(NEW.observaciones),
        ''
    );

    RETURN NEW;

END;
$function$;

CREATE TRIGGER trg_normalizar_proveedor
BEFORE INSERT OR UPDATE
ON public.proveedores
FOR EACH ROW
EXECUTE FUNCTION public.fn_normalizar_proveedor();

-- ============================================================
-- 4. ACTUALIZACIÓN AUTOMÁTICA DE FECHAS
-- ============================================================

CREATE OR REPLACE FUNCTION
    public.fn_actualizar_fecha_proveedor()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
BEGIN

    NEW.fecha_actualizacion := now();

    RETURN NEW;

END;
$function$;

CREATE TRIGGER trg_actualizar_fecha_proveedor
BEFORE UPDATE
ON public.proveedores
FOR EACH ROW
EXECUTE FUNCTION
    public.fn_actualizar_fecha_proveedor();

-- ============================================================
-- 5. PROTECCIÓN CONTRA ELIMINACIÓN FÍSICA
-- ============================================================

CREATE OR REPLACE FUNCTION
    public.fn_impedir_eliminacion_proveedor()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
BEGIN

    RAISE EXCEPTION
        'Los proveedores no pueden eliminarse físicamente.'
        USING ERRCODE = '23514';

    RETURN NULL;

END;
$function$;

CREATE TRIGGER trg_impedir_eliminacion_proveedor
BEFORE DELETE
ON public.proveedores
FOR EACH ROW
EXECUTE FUNCTION
    public.fn_impedir_eliminacion_proveedor();

-- ============================================================
-- 6. SEGURIDAD A NIVEL DE FILA
-- ============================================================

ALTER TABLE public.proveedores
ENABLE ROW LEVEL SECURITY;

-- No se crean políticas de acceso directo para clientes.
-- Las operaciones se realizan mediante el backend.

-- ============================================================
-- 7. PRIVILEGIOS DE ACCESO A LA TABLA
-- ============================================================

REVOKE ALL PRIVILEGES
ON TABLE public.proveedores
FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT, INSERT, UPDATE
ON TABLE public.proveedores
TO service_role;

-- ============================================================
-- 8. PRIVILEGIOS SOBRE LA SECUENCIA
-- ============================================================

REVOKE ALL PRIVILEGES
ON SEQUENCE public.proveedores_id_proveedor_seq
FROM PUBLIC, anon, authenticated, service_role;

GRANT USAGE, SELECT
ON SEQUENCE public.proveedores_id_proveedor_seq
TO service_role;

-- ============================================================
-- 9. PROTECCIÓN DE LAS FUNCIONES INTERNAS
-- ============================================================

REVOKE EXECUTE
ON FUNCTION public.fn_normalizar_proveedor()
FROM PUBLIC, anon, authenticated;

REVOKE EXECUTE
ON FUNCTION public.fn_actualizar_fecha_proveedor()
FROM PUBLIC, anon, authenticated;

REVOKE EXECUTE
ON FUNCTION public.fn_impedir_eliminacion_proveedor()
FROM PUBLIC, anon, authenticated;

COMMIT;

-- ============================================================
-- FIN DE LA MIGRACIÓN 004
-- ============================================================
