
-- ============================================================
-- CASA LA VICTORIA
-- MIGRACIÓN 007: MOVIMIENTOS, AJUSTES Y DESCARTES
-- Objetivo 4.4
-- ============================================================

BEGIN;

-- ============================================================
-- 1. CREACIÓN DEL CATÁLOGO DE MOTIVOS DE DESCARTE
-- ============================================================

CREATE TABLE public.motivos_descarte (

    id_motivo_descarte integer
        GENERATED ALWAYS AS IDENTITY,

    codigo varchar NOT NULL,

    nombre varchar NOT NULL,

    requiere_descripcion boolean
        NOT NULL DEFAULT false,

    CONSTRAINT motivos_descarte_pkey
        PRIMARY KEY (id_motivo_descarte),

    CONSTRAINT uq_motivo_descarte_codigo
        UNIQUE (codigo),

    CONSTRAINT chk_motivo_descarte_codigo
        CHECK (
            codigo ~ '^[A-Z][A-Z0-9_]*$'
        ),

    CONSTRAINT chk_motivo_descarte_nombre
        CHECK (
            btrim(
                regexp_replace(
                    nombre,
                    '[[:space:]]+',
                    ' ',
                    'g'
                )
            ) <> ''
        )
);


-- ============================================================
-- 2. REGISTRO DE MOTIVOS PREDEFINIDOS
-- ============================================================

INSERT INTO public.motivos_descarte (
    codigo,
    nombre,
    requiere_descripcion
)
VALUES
(
    'DEFECTO_FABRICACION',
    'Defecto de fabricación',
    false
),
(
    'DANO_ALMACENAMIENTO',
    'Daño por almacenamiento',
    false
),
(
    'MANCHAS_DETERIORO',
    'Manchas o deterioro',
    false
),
(
    'ERROR_CORTE',
    'Error de corte',
    false
),
(
    'RETAZO_NO_COMERCIALIZABLE',
    'Retazo no comercializable',
    false
),
(
    'OTRO',
    'Otro',
    true
);


-- ============================================================
-- 3. CREACIÓN DE MOVIMIENTOS DE EXISTENCIAS
-- ============================================================

CREATE TABLE public.movimientos_existencias (

    id_movimiento integer
        GENERATED ALWAYS AS IDENTITY,

    id_rollo integer NOT NULL,

    id_usuario uuid NOT NULL,

    tipo_movimiento varchar NOT NULL,

    variacion_metros numeric(12,2)
        NOT NULL,

    saldo_anterior numeric(12,2)
        NOT NULL,

    saldo_resultante numeric(12,2)
        NOT NULL,

    fecha_registro timestamptz
        NOT NULL DEFAULT now(),

    CONSTRAINT movimientos_existencias_pkey
        PRIMARY KEY (id_movimiento),

    CONSTRAINT fk_movimiento_rollo
        FOREIGN KEY (id_rollo)
        REFERENCES public.rollos (id_rollo)
        ON DELETE RESTRICT,

    CONSTRAINT fk_movimiento_usuario
        FOREIGN KEY (id_usuario)
        REFERENCES public.usuarios (id_usuario)
        ON DELETE RESTRICT,

    -- Tipos habilitados para el objetivo 4.4.
    -- Los movimientos de ventas se incorporarán
    -- durante el objetivo 4.5.

    CONSTRAINT chk_movimiento_tipo
        CHECK (
            tipo_movimiento IN (
                'RECEPCION',
                'AJUSTE_POSITIVO',
                'AJUSTE_NEGATIVO',
                'DESCARTE'
            )
        ),

    -- No permitir movimientos sin variación.

    CONSTRAINT chk_movimiento_variacion
        CHECK (
            variacion_metros <> 0
            AND variacion_metros <> 'NaN'::numeric
        ),

    -- El saldo anterior no puede ser negativo.

    CONSTRAINT chk_movimiento_saldo_anterior
        CHECK (
            saldo_anterior >= 0
            AND saldo_anterior <> 'NaN'::numeric
        ),

    -- El saldo resultante no puede ser negativo.

    CONSTRAINT chk_movimiento_saldo_resultante
        CHECK (
            saldo_resultante >= 0
            AND saldo_resultante <> 'NaN'::numeric
        ),

    -- Garantizar coherencia aritmética.

    CONSTRAINT chk_movimiento_coherencia_saldos
        CHECK (
            saldo_resultante =
                saldo_anterior + variacion_metros
        ),

    -- Validar el signo según el tipo de movimiento.
    -- La recepción representa el ingreso inicial.

    CONSTRAINT chk_movimiento_signo
        CHECK (
            (
                tipo_movimiento = 'RECEPCION'
                AND saldo_anterior = 0
                AND variacion_metros > 0
            )
            OR
            (
                tipo_movimiento = 'AJUSTE_POSITIVO'
                AND variacion_metros > 0
            )
            OR
            (
                tipo_movimiento IN (
                    'AJUSTE_NEGATIVO',
                    'DESCARTE'
                )
                AND variacion_metros < 0
            )
        )
);


-- ============================================================
-- 4. CREACIÓN DE AJUSTES DE EXISTENCIAS
-- ============================================================

CREATE TABLE public.ajustes_existencias (

    id_ajuste integer
        GENERATED ALWAYS AS IDENTITY,

    id_movimiento integer NOT NULL,

    motivo text NOT NULL,

    observaciones text,

    CONSTRAINT ajustes_existencias_pkey
        PRIMARY KEY (id_ajuste),

    CONSTRAINT uq_ajuste_movimiento
        UNIQUE (id_movimiento),

    CONSTRAINT fk_ajuste_movimiento
        FOREIGN KEY (id_movimiento)
        REFERENCES public.movimientos_existencias (
            id_movimiento
        )
        ON DELETE RESTRICT,

    CONSTRAINT chk_ajuste_motivo
        CHECK (
            btrim(
                regexp_replace(
                    motivo,
                    '[[:space:]]+',
                    ' ',
                    'g'
                )
            ) <> ''
        )
);


-- ============================================================
-- 5. CREACIÓN DE DESCARTES
-- ============================================================

CREATE TABLE public.descartes (

    id_descarte integer
        GENERATED ALWAYS AS IDENTITY,

    id_movimiento integer NOT NULL,

    id_motivo_descarte integer NOT NULL,

    descripcion text,

    CONSTRAINT descartes_pkey
        PRIMARY KEY (id_descarte),

    CONSTRAINT uq_descarte_movimiento
        UNIQUE (id_movimiento),

    CONSTRAINT fk_descarte_movimiento
        FOREIGN KEY (id_movimiento)
        REFERENCES public.movimientos_existencias (
            id_movimiento
        )
        ON DELETE RESTRICT,

    CONSTRAINT fk_descarte_motivo
        FOREIGN KEY (id_motivo_descarte)
        REFERENCES public.motivos_descarte (
            id_motivo_descarte
        )
        ON DELETE RESTRICT,

    CONSTRAINT chk_descarte_descripcion
        CHECK (
            descripcion IS NULL
            OR btrim(
                regexp_replace(
                    descripcion,
                    '[[:space:]]+',
                    ' ',
                    'g'
                )
            ) <> ''
        )
);


-- ============================================================
-- 6. ÍNDICES PARA CONSULTAS Y TRAZABILIDAD
-- ============================================================

-- Historial de movimientos de un rollo.

CREATE INDEX idx_movimientos_rollo_fecha
ON public.movimientos_existencias (
    id_rollo,
    fecha_registro DESC,
    id_movimiento DESC
);


-- Movimientos por usuario responsable.

CREATE INDEX idx_movimientos_usuario
ON public.movimientos_existencias (id_usuario);


-- Historial por tipo de movimiento.

CREATE INDEX idx_movimientos_tipo_fecha
ON public.movimientos_existencias (
    tipo_movimiento,
    fecha_registro DESC,
    id_movimiento DESC
);


-- Historial general de movimientos.

CREATE INDEX idx_movimientos_fecha
ON public.movimientos_existencias (
    fecha_registro DESC,
    id_movimiento DESC
);


-- Cada rollo solamente puede tener un
-- movimiento inicial de recepción.

CREATE UNIQUE INDEX uq_movimiento_recepcion_rollo
ON public.movimientos_existencias (id_rollo)
WHERE tipo_movimiento = 'RECEPCION';


-- Consultas de descartes por motivo.

CREATE INDEX idx_descartes_motivo
ON public.descartes (id_motivo_descarte);


-- ============================================================
-- 7. VALIDACIÓN DE AJUSTES DE EXISTENCIAS
-- ============================================================

CREATE OR REPLACE FUNCTION
    public.fn_validar_ajuste_existencias()

RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''

AS $function$

DECLARE

    v_tipo_movimiento varchar;

BEGIN

    SELECT m.tipo_movimiento

    INTO v_tipo_movimiento

    FROM public.movimientos_existencias AS m

    WHERE m.id_movimiento = NEW.id_movimiento

    FOR SHARE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'El movimiento de existencias no existe.'
            USING ERRCODE = '23503';

    END IF;


    IF v_tipo_movimiento NOT IN (
        'AJUSTE_POSITIVO',
        'AJUSTE_NEGATIVO'
    ) THEN

        RAISE EXCEPTION
            'El movimiento asociado no corresponde a un ajuste de existencias.'
            USING ERRCODE = '23514';

    END IF;


    NEW.motivo := btrim(
        regexp_replace(
            NEW.motivo,
            '[[:space:]]+',
            ' ',
            'g'
        )
    );


    NEW.observaciones := NULLIF(
        btrim(
            regexp_replace(
                NEW.observaciones,
                '[[:space:]]+',
                ' ',
                'g'
            )
        ),
        ''
    );


    RETURN NEW;

END;
$function$;


CREATE TRIGGER trg_validar_ajuste_existencias

BEFORE INSERT OR UPDATE

ON public.ajustes_existencias

FOR EACH ROW

EXECUTE FUNCTION
    public.fn_validar_ajuste_existencias();


-- ============================================================
-- 8. VALIDACIÓN DE DESCARTES
-- ============================================================

CREATE OR REPLACE FUNCTION
    public.fn_validar_descarte()

RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''

AS $function$

DECLARE

    v_tipo_movimiento varchar;

    v_requiere_descripcion boolean;

BEGIN

    SELECT m.tipo_movimiento

    INTO v_tipo_movimiento

    FROM public.movimientos_existencias AS m

    WHERE m.id_movimiento = NEW.id_movimiento

    FOR SHARE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'El movimiento de existencias no existe.'
            USING ERRCODE = '23503';

    END IF;


    IF v_tipo_movimiento <> 'DESCARTE' THEN

        RAISE EXCEPTION
            'El movimiento asociado no corresponde a un descarte.'
            USING ERRCODE = '23514';

    END IF;


    SELECT md.requiere_descripcion

    INTO v_requiere_descripcion

    FROM public.motivos_descarte AS md

    WHERE md.id_motivo_descarte =
          NEW.id_motivo_descarte

    FOR SHARE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'El motivo de descarte no existe.'
            USING ERRCODE = '23503';

    END IF;


    NEW.descripcion := NULLIF(
        btrim(
            regexp_replace(
                NEW.descripcion,
                '[[:space:]]+',
                ' ',
                'g'
            )
        ),
        ''
    );


    IF v_requiere_descripcion = true

       AND NEW.descripcion IS NULL THEN

        RAISE EXCEPTION
            'Debe proporcionar una descripción para el motivo de descarte seleccionado.'
            USING ERRCODE = '23514';

    END IF;


    RETURN NEW;

END;
$function$;


CREATE TRIGGER trg_validar_descarte

BEFORE INSERT OR UPDATE

ON public.descartes

FOR EACH ROW

EXECUTE FUNCTION
    public.fn_validar_descarte();


-- ============================================================
-- 9. SEGURIDAD A NIVEL DE FILA
-- ============================================================

ALTER TABLE public.motivos_descarte
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.movimientos_existencias
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.ajustes_existencias
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.descartes
ENABLE ROW LEVEL SECURITY;


-- ============================================================
-- 10. PRIVILEGIOS SOBRE LAS TABLAS
-- ============================================================

REVOKE ALL PRIVILEGES

ON TABLE
    public.motivos_descarte,
    public.movimientos_existencias,
    public.ajustes_existencias,
    public.descartes

FROM PUBLIC, anon, authenticated, service_role;


-- Mantener acceso de solo lectura hasta
-- completar las funciones transaccionales.

GRANT SELECT

ON TABLE
    public.motivos_descarte,
    public.movimientos_existencias,
    public.ajustes_existencias,
    public.descartes

TO service_role;


-- ============================================================
-- 11. PRIVILEGIOS SOBRE LAS SECUENCIAS
-- ============================================================

REVOKE ALL PRIVILEGES

ON SEQUENCE
    public.motivos_descarte_id_motivo_descarte_seq,
    public.movimientos_existencias_id_movimiento_seq,
    public.ajustes_existencias_id_ajuste_seq,
    public.descartes_id_descarte_seq

FROM PUBLIC, anon, authenticated, service_role;


-- ============================================================
-- 12. PRIVILEGIOS SOBRE FUNCIONES INTERNAS
-- ============================================================

REVOKE EXECUTE

ON FUNCTION
    public.fn_validar_ajuste_existencias(),
    public.fn_validar_descarte()

FROM PUBLIC, anon, authenticated;


GRANT EXECUTE

ON FUNCTION
    public.fn_validar_ajuste_existencias(),
    public.fn_validar_descarte()

TO service_role;


COMMIT;

-- ============================================================
-- FIN DE LA MIGRACIÓN 007
-- ============================================================
