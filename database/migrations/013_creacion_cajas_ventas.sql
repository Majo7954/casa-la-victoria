
-- ============================================================
-- CASA LA VICTORIA
-- MIGRACIÓN 013: CREACIÓN DE CAJAS Y VENTAS
-- Objetivo 4.5
-- ============================================================

BEGIN;

-- ============================================================
-- 1. SESIONES DE CAJA
-- ============================================================

CREATE TABLE public.cajas (

    id_caja integer
        GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    codigo_caja varchar
        GENERATED ALWAYS AS (
            'CAJ-' || lpad(
                id_caja::text,
                greatest(6, length(id_caja::text)),
                '0'
            )
        ) STORED NOT NULL UNIQUE,

    id_sucursal integer NOT NULL,

    id_usuario_apertura uuid NOT NULL,

    fecha_apertura timestamptz NOT NULL DEFAULT now(),

    monto_inicial numeric(14,2) NOT NULL,

    estado varchar NOT NULL DEFAULT 'ABIERTA',

    id_usuario_cierre uuid,

    fecha_cierre timestamptz,

    total_ventas_efectivo numeric(14,2),

    total_ventas_qr numeric(14,2),

    efectivo_esperado numeric(14,2),

    efectivo_contado numeric(14,2),

    diferencia numeric(14,2),

    motivo_diferencia text,

    CONSTRAINT fk_caja_sucursal
        FOREIGN KEY (id_sucursal)
        REFERENCES public.sucursales(id_sucursal)
        ON DELETE RESTRICT,

    CONSTRAINT fk_caja_usuario_apertura
        FOREIGN KEY (id_usuario_apertura)
        REFERENCES public.usuarios(id_usuario)
        ON DELETE RESTRICT,

    CONSTRAINT fk_caja_usuario_cierre
        FOREIGN KEY (id_usuario_cierre)
        REFERENCES public.usuarios(id_usuario)
        ON DELETE RESTRICT,

    CONSTRAINT chk_caja_estado
        CHECK (estado IN ('ABIERTA', 'CERRADA')),

    CONSTRAINT chk_caja_monto_inicial
        CHECK (
            monto_inicial >= 0
            AND monto_inicial <> 'NaN'::numeric
        ),

    CONSTRAINT chk_caja_fecha_apertura
        CHECK (isfinite(fecha_apertura)),

    CONSTRAINT chk_caja_fecha_cierre
        CHECK (
            fecha_cierre IS NULL
            OR (
                isfinite(fecha_cierre)
                AND fecha_cierre >= fecha_apertura
            )
        ),

    CONSTRAINT chk_caja_importes_cierre
        CHECK (
            (
                total_ventas_efectivo IS NULL
                OR (
                    total_ventas_efectivo >= 0
                    AND total_ventas_efectivo <> 'NaN'::numeric
                )
            )
            AND
            (
                total_ventas_qr IS NULL
                OR (
                    total_ventas_qr >= 0
                    AND total_ventas_qr <> 'NaN'::numeric
                )
            )
            AND
            (
                efectivo_esperado IS NULL
                OR (
                    efectivo_esperado >= 0
                    AND efectivo_esperado <> 'NaN'::numeric
                )
            )
            AND
            (
                efectivo_contado IS NULL
                OR (
                    efectivo_contado >= 0
                    AND efectivo_contado <> 'NaN'::numeric
                )
            )
            AND
            (
                diferencia IS NULL
                OR diferencia <> 'NaN'::numeric
            )
        ),

    -- Una caja abierta no dispone de datos de cierre.
    -- Una caja cerrada debe conservar todos sus importes.

    CONSTRAINT chk_caja_datos_segun_estado
        CHECK (
            (
                estado = 'ABIERTA'

                AND id_usuario_cierre IS NULL
                AND fecha_cierre IS NULL
                AND total_ventas_efectivo IS NULL
                AND total_ventas_qr IS NULL
                AND efectivo_esperado IS NULL
                AND efectivo_contado IS NULL
                AND diferencia IS NULL
                AND motivo_diferencia IS NULL
            )
            OR
            (
                estado = 'CERRADA'

                AND id_usuario_cierre IS NOT NULL
                AND fecha_cierre IS NOT NULL
                AND total_ventas_efectivo IS NOT NULL
                AND total_ventas_qr IS NOT NULL
                AND efectivo_esperado IS NOT NULL
                AND efectivo_contado IS NOT NULL
                AND diferencia IS NOT NULL
            )
        ),

    CONSTRAINT chk_caja_efectivo_esperado
        CHECK (
            efectivo_esperado IS NULL
            OR efectivo_esperado =
                monto_inicial + total_ventas_efectivo
        ),

    CONSTRAINT chk_caja_diferencia
        CHECK (
            diferencia IS NULL
            OR diferencia =
                efectivo_contado - efectivo_esperado
        ),

    CONSTRAINT chk_caja_motivo_diferencia
        CHECK (
            diferencia IS NULL
            OR diferencia = 0
            OR (
                motivo_diferencia IS NOT NULL
                AND btrim(motivo_diferencia) <> ''
            )
        )
);


-- ============================================================
-- 2. UNA SOLA CAJA ABIERTA POR SUCURSAL
-- ============================================================

CREATE UNIQUE INDEX uq_caja_abierta_sucursal

ON public.cajas (id_sucursal)

WHERE estado = 'ABIERTA';


CREATE INDEX idx_cajas_sucursal_fecha

ON public.cajas (
    id_sucursal,
    fecha_apertura DESC
);


-- ============================================================
-- 3. TABLA DE VENTAS
-- ============================================================

CREATE TABLE public.ventas (

    id_venta integer
        GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    codigo_venta varchar
        GENERATED ALWAYS AS (
            'VEN-' || lpad(
                id_venta::text,
                greatest(6, length(id_venta::text)),
                '0'
            )
        ) STORED NOT NULL UNIQUE,

    id_caja integer NOT NULL,

    id_usuario uuid NOT NULL,

    referencia_cliente varchar,

    total_venta numeric(14,2) NOT NULL,

    fecha_registro timestamptz NOT NULL DEFAULT now(),

    id_solicitud uuid NOT NULL UNIQUE,

    huella_solicitud text NOT NULL,

    CONSTRAINT fk_venta_caja
        FOREIGN KEY (id_caja)
        REFERENCES public.cajas(id_caja)
        ON DELETE RESTRICT,

    CONSTRAINT fk_venta_usuario
        FOREIGN KEY (id_usuario)
        REFERENCES public.usuarios(id_usuario)
        ON DELETE RESTRICT,

    CONSTRAINT chk_venta_total
        CHECK (
            total_venta > 0
            AND total_venta <> 'NaN'::numeric
        ),

    CONSTRAINT chk_venta_referencia_cliente
        CHECK (
            referencia_cliente IS NULL
            OR btrim(referencia_cliente) <> ''
        ),

    CONSTRAINT chk_venta_fecha_registro
        CHECK (isfinite(fecha_registro)),

    CONSTRAINT chk_venta_huella_solicitud
        CHECK (
            huella_solicitud ~ '^[0-9a-f]{64}$'
        )
);


CREATE INDEX idx_ventas_caja_fecha

ON public.ventas (
    id_caja,
    fecha_registro DESC
);


CREATE INDEX idx_ventas_usuario

ON public.ventas (id_usuario);


-- ============================================================
-- 4. DETALLES DE VENTA
-- ============================================================

CREATE TABLE public.detalles_venta (

    id_detalle_venta integer
        GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    id_venta integer NOT NULL,

    id_rollo integer NOT NULL,

    id_movimiento integer NOT NULL UNIQUE,

    metros_vendidos numeric(12,2) NOT NULL,

    precio_venta_metro numeric(14,2) NOT NULL,

    subtotal numeric(14,2)
        GENERATED ALWAYS AS (
            round(
                metros_vendidos * precio_venta_metro,
                2
            )
        ) STORED NOT NULL,

    CONSTRAINT fk_detalle_venta
        FOREIGN KEY (id_venta)
        REFERENCES public.ventas(id_venta)
        ON DELETE RESTRICT,

    CONSTRAINT fk_detalle_venta_rollo
        FOREIGN KEY (id_rollo)
        REFERENCES public.rollos(id_rollo)
        ON DELETE RESTRICT,

    CONSTRAINT fk_detalle_venta_movimiento
        FOREIGN KEY (id_movimiento)
        REFERENCES public.movimientos_existencias(id_movimiento)
        ON DELETE RESTRICT,

    CONSTRAINT uq_detalle_venta_rollo
        UNIQUE (id_venta, id_rollo),

    CONSTRAINT chk_detalle_venta_metros
        CHECK (
            metros_vendidos > 0
            AND metros_vendidos <> 'NaN'::numeric
        ),

    CONSTRAINT chk_detalle_venta_precio
        CHECK (
            precio_venta_metro > 0
            AND precio_venta_metro <> 'NaN'::numeric
        ),

    CONSTRAINT chk_detalle_venta_subtotal
        CHECK (
            subtotal >= 0
            AND subtotal <> 'NaN'::numeric
        )
);


CREATE INDEX idx_detalles_venta_rollo

ON public.detalles_venta (id_rollo);


-- ============================================================
-- 5. PAGOS DE VENTA
-- ============================================================

CREATE TABLE public.pagos_venta (

    id_pago_venta integer
        GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    id_venta integer NOT NULL,

    metodo_pago varchar NOT NULL,

    monto numeric(14,2) NOT NULL,

    CONSTRAINT fk_pago_venta
        FOREIGN KEY (id_venta)
        REFERENCES public.ventas(id_venta)
        ON DELETE RESTRICT,

    CONSTRAINT chk_pago_venta_metodo
        CHECK (
            metodo_pago IN ('EFECTIVO', 'QR')
        ),

    CONSTRAINT chk_pago_venta_monto
        CHECK (
            monto > 0
            AND monto <> 'NaN'::numeric
        ),

    CONSTRAINT uq_pago_venta_metodo
        UNIQUE (id_venta, metodo_pago)
);


-- ============================================================
-- 6. HABILITAR SEGURIDAD A NIVEL DE FILA
-- ============================================================

ALTER TABLE public.cajas
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.ventas
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.detalles_venta
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.pagos_venta
    ENABLE ROW LEVEL SECURITY;


-- ============================================================
-- 7. RESTRINGIR EL ACCESO DIRECTO
-- ============================================================

REVOKE ALL PRIVILEGES ON TABLE

    public.cajas,
    public.ventas,
    public.detalles_venta,
    public.pagos_venta

FROM PUBLIC, anon, authenticated, service_role;


GRANT SELECT ON TABLE

    public.cajas,
    public.ventas,
    public.detalles_venta,
    public.pagos_venta

TO service_role;


-- ============================================================
-- 8. PROTEGER LAS SECUENCIAS
-- ============================================================

REVOKE ALL PRIVILEGES ON SEQUENCE

    public.cajas_id_caja_seq,
    public.ventas_id_venta_seq,
    public.detalles_venta_id_detalle_venta_seq,
    public.pagos_venta_id_pago_venta_seq

FROM PUBLIC, anon, authenticated, service_role;


COMMIT;


-- ============================================================
-- 9. CONFIRMACIÓN
-- ============================================================

SELECT
    'MIGRACIÓN 013 COMPLETADA' AS resultado,
    COUNT(*) AS total_tablas_publicas
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_type = 'BASE TABLE';
