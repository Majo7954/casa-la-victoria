
-- ============================================================
-- CASA LA VICTORIA
-- MIGRACIÓN 006: RECEPCIONES, DETALLES Y ROLLOS
-- Objetivo 4.4
-- ============================================================

BEGIN;

-- ============================================================
-- 1. CREACIÓN DE LA TABLA RECEPCIONES
-- ============================================================

CREATE TABLE public.recepciones (

    id_recepcion integer
        GENERATED ALWAYS AS IDENTITY,

    codigo_recepcion varchar
        GENERATED ALWAYS AS (
            'REC-' || lpad(
                id_recepcion::text,
                greatest(6, length(id_recepcion::text)),
                '0'
            )
        ) STORED NOT NULL,

    id_proveedor integer NOT NULL,
    id_sucursal integer NOT NULL,
    id_usuario uuid NOT NULL,

    fecha_recepcion date NOT NULL,

    referencia_compra varchar,
    observaciones text,

    fecha_registro timestamptz
        NOT NULL DEFAULT now(),

    CONSTRAINT recepciones_pkey
        PRIMARY KEY (id_recepcion),

    CONSTRAINT uq_recepcion_codigo
        UNIQUE (codigo_recepcion),

    CONSTRAINT fk_recepcion_proveedor
        FOREIGN KEY (id_proveedor)
        REFERENCES public.proveedores (id_proveedor)
        ON DELETE RESTRICT,

    CONSTRAINT fk_recepcion_sucursal
        FOREIGN KEY (id_sucursal)
        REFERENCES public.sucursales (id_sucursal)
        ON DELETE RESTRICT,

    CONSTRAINT fk_recepcion_usuario
        FOREIGN KEY (id_usuario)
        REFERENCES public.usuarios (id_usuario)
        ON DELETE RESTRICT,

    CONSTRAINT chk_recepcion_fecha_finita
        CHECK (isfinite(fecha_recepcion)),

    CONSTRAINT chk_recepcion_referencia_compra
        CHECK (
            referencia_compra IS NULL
            OR btrim(referencia_compra) <> ''
        )
);


-- ============================================================
-- 2. CREACIÓN DE LA TABLA DETALLES_RECEPCION
-- ============================================================

CREATE TABLE public.detalles_recepcion (

    id_detalle_recepcion integer
        GENERATED ALWAYS AS IDENTITY,

    id_recepcion integer NOT NULL,

    precio_compra_total numeric(14,2)
        NOT NULL,

    CONSTRAINT detalles_recepcion_pkey
        PRIMARY KEY (id_detalle_recepcion),

    CONSTRAINT fk_detalle_recepcion
        FOREIGN KEY (id_recepcion)
        REFERENCES public.recepciones (id_recepcion)
        ON DELETE RESTRICT,

    CONSTRAINT chk_detalle_precio_compra_total
        CHECK (
            precio_compra_total > 0
            AND precio_compra_total <> 'NaN'::numeric
        )
);


-- ============================================================
-- 3. CREACIÓN DE LA TABLA ROLLOS
-- ============================================================

CREATE TABLE public.rollos (

    id_rollo integer
        GENERATED ALWAYS AS IDENTITY,

    codigo_rollo varchar
        GENERATED ALWAYS AS (
            'ROL-' || lpad(
                id_rollo::text,
                greatest(6, length(id_rollo::text)),
                '0'
            )
        ) STORED NOT NULL,

    id_detalle_recepcion integer NOT NULL,

    id_sucursal integer NOT NULL,
    id_tela integer NOT NULL,

    referencia_proveedor varchar,

    metros_iniciales numeric(12,2)
        NOT NULL,

    metros_disponibles numeric(12,2)
        NOT NULL,

    CONSTRAINT rollos_pkey
        PRIMARY KEY (id_rollo),

    CONSTRAINT uq_rollo_codigo
        UNIQUE (codigo_rollo),

    CONSTRAINT uq_rollo_detalle_recepcion
        UNIQUE (id_detalle_recepcion),

    CONSTRAINT fk_rollo_detalle_recepcion
        FOREIGN KEY (id_detalle_recepcion)
        REFERENCES public.detalles_recepcion (
            id_detalle_recepcion
        )
        ON DELETE RESTRICT,

    CONSTRAINT fk_rollo_existencia_sucursal
        FOREIGN KEY (id_sucursal, id_tela)
        REFERENCES public.existencias_sucursal (
            id_sucursal, id_tela
        )
        ON DELETE RESTRICT,

    CONSTRAINT chk_rollo_metros_iniciales
        CHECK (
            metros_iniciales > 0
            AND metros_iniciales <> 'NaN'::numeric
        ),

    CONSTRAINT chk_rollo_metros_disponibles
        CHECK (
            metros_disponibles >= 0
            AND metros_disponibles <> 'NaN'::numeric
        ),

    CONSTRAINT chk_rollo_referencia_proveedor
        CHECK (
            referencia_proveedor IS NULL
            OR btrim(referencia_proveedor) <> ''
        )
);


-- ============================================================
-- 4. ÍNDICES PARA CONSULTAS Y RELACIONES
-- ============================================================

-- Recepciones por proveedor.

CREATE INDEX idx_recepciones_proveedor
ON public.recepciones (id_proveedor);


-- Recepciones por sucursal y fecha.

CREATE INDEX idx_recepciones_sucursal_fecha
ON public.recepciones (
    id_sucursal,
    fecha_recepcion DESC
);


-- Recepciones por usuario responsable.

CREATE INDEX idx_recepciones_usuario
ON public.recepciones (id_usuario);


-- Historial general de recepciones.

CREATE INDEX idx_recepciones_fecha
ON public.recepciones (
    fecha_recepcion DESC,
    id_recepcion DESC
);


-- Detalles de una recepción.

CREATE INDEX idx_detalles_recepcion_recepcion
ON public.detalles_recepcion (id_recepcion);


-- Consulta de rollos por sucursal y tela.

CREATE INDEX idx_rollos_sucursal_tela
ON public.rollos (id_sucursal, id_tela);


-- Consulta de rollos de una tela
-- en diferentes sucursales.

CREATE INDEX idx_rollos_tela
ON public.rollos (id_tela);


-- Consulta de rollos disponibles.

CREATE INDEX idx_rollos_disponibles
ON public.rollos (id_sucursal, id_tela)
WHERE metros_disponibles > 0;


-- ============================================================
-- 5. VALIDACIÓN DE FECHA DE RECEPCIÓN
-- ============================================================

CREATE OR REPLACE FUNCTION
    public.fn_validar_fecha_recepcion()

RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''

AS $function$
BEGIN

    -- Utilizar la fecha local de Bolivia.

    IF NEW.fecha_recepcion >
        (now() AT TIME ZONE 'America/La_Paz')::date
    THEN

        RAISE EXCEPTION
            'La fecha de recepción no puede ser futura.'
            USING ERRCODE = '23514';

    END IF;

    NEW.referencia_compra := NULLIF(
        btrim(NEW.referencia_compra),
        ''
    );

    NEW.observaciones := NULLIF(
        btrim(NEW.observaciones),
        ''
    );

    RETURN NEW;

END;
$function$;


CREATE TRIGGER trg_validar_fecha_recepcion

BEFORE INSERT OR UPDATE
ON public.recepciones

FOR EACH ROW

EXECUTE FUNCTION
    public.fn_validar_fecha_recepcion();


-- ============================================================
-- 6. VALIDACIÓN DE SUCURSAL DEL ROLLO
-- ============================================================

CREATE OR REPLACE FUNCTION
    public.fn_validar_sucursal_rollo()

RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''

AS $function$

DECLARE

    v_id_sucursal integer;

BEGIN

    -- Obtener la sucursal de la recepción
    -- a la que pertenece el detalle.

    SELECT r.id_sucursal

    INTO v_id_sucursal

    FROM public.detalles_recepcion AS d

    JOIN public.recepciones AS r
      ON r.id_recepcion = d.id_recepcion

    WHERE d.id_detalle_recepcion =
          NEW.id_detalle_recepcion

    FOR SHARE OF d, r;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'El detalle de recepción no existe.'
            USING ERRCODE = '23503';

    END IF;


    IF NEW.id_sucursal IS DISTINCT FROM
       v_id_sucursal THEN

        RAISE EXCEPTION
            'La sucursal del rollo debe coincidir con la sucursal de recepción.'
            USING ERRCODE = '23514';

    END IF;


    NEW.referencia_proveedor := NULLIF(
        btrim(NEW.referencia_proveedor),
        ''
    );


    RETURN NEW;

END;
$function$;


CREATE TRIGGER trg_validar_sucursal_rollo

BEFORE INSERT
OR UPDATE OF
    id_detalle_recepcion,
    id_sucursal,
    referencia_proveedor

ON public.rollos

FOR EACH ROW

EXECUTE FUNCTION
    public.fn_validar_sucursal_rollo();


-- ============================================================
-- 7. SEGURIDAD A NIVEL DE FILA
-- ============================================================

ALTER TABLE public.recepciones
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.detalles_recepcion
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.rollos
ENABLE ROW LEVEL SECURITY;


-- ============================================================
-- 8. PRIVILEGIOS SOBRE LAS TABLAS
-- ============================================================

REVOKE ALL PRIVILEGES

ON TABLE
    public.recepciones,
    public.detalles_recepcion,
    public.rollos

FROM PUBLIC, anon, authenticated, service_role;


-- Habilitar únicamente consultas por el momento.
-- Las operaciones de escritura se habilitarán
-- cuando existan las funciones transaccionales
-- y los controles de integridad completos.

GRANT SELECT

ON TABLE
    public.recepciones,
    public.detalles_recepcion,
    public.rollos

TO service_role;


-- ============================================================
-- 9. PRIVILEGIOS SOBRE LAS SECUENCIAS
-- ============================================================

REVOKE ALL PRIVILEGES

ON SEQUENCE
    public.recepciones_id_recepcion_seq,
    public.detalles_recepcion_id_detalle_recepcion_seq,
    public.rollos_id_rollo_seq

FROM PUBLIC, anon, authenticated, service_role;


-- Los privilegios necesarios sobre las secuencias
-- se asignarán junto con las operaciones
-- transaccionales de la migración 009.


-- ============================================================
-- 10. RESTRINGIR LAS FUNCIONES INTERNAS
-- ============================================================

REVOKE EXECUTE

ON FUNCTION
    public.fn_validar_fecha_recepcion(),
    public.fn_validar_sucursal_rollo()

FROM PUBLIC, anon, authenticated;


GRANT EXECUTE

ON FUNCTION
    public.fn_validar_fecha_recepcion(),
    public.fn_validar_sucursal_rollo()

TO service_role;


COMMIT;

-- ============================================================
-- FIN DE LA MIGRACIÓN 006
-- ============================================================
