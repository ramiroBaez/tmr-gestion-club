-- Cuota por alumno: Normal / Becada (monto fijo o porcentaje) / Exenta. Todo queda en Normal por defecto.
ALTER TABLE "Alumno" ADD COLUMN "tipoCuota" TEXT NOT NULL DEFAULT 'Normal',
ADD COLUMN "becaMonto" DOUBLE PRECISION,
ADD COLUMN "becaPorcentaje" DOUBLE PRECISION,
ADD COLUMN "motivoCuota" TEXT;

ALTER TABLE "PagoCuota" ADD COLUMN "tipoCuota" TEXT NOT NULL DEFAULT 'Normal',
ADD COLUMN "becaMonto" DOUBLE PRECISION,
ADD COLUMN "becaPorcentaje" DOUBLE PRECISION;
