-- Gastos fijos: se generan solos cada mes y se les cambia el monto cuando haga falta.
CREATE TABLE "GastoFijo" (
    "id" TEXT NOT NULL,
    "categoria" TEXT NOT NULL,
    "detalle" TEXT,
    "monto" DOUBLE PRECISION NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GastoFijo_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Gasto" ADD COLUMN "gastoFijoId" TEXT,
ADD COLUMN "editadoAMano" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "Gasto_gastoFijoId_idx" ON "Gasto"("gastoFijoId");

ALTER TABLE "Gasto" ADD CONSTRAINT "Gasto_gastoFijoId_fkey" FOREIGN KEY ("gastoFijoId") REFERENCES "GastoFijo"("id") ON DELETE SET NULL ON UPDATE CASCADE;
