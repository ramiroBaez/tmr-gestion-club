-- Comprobantes de pago internos. Solo agrega.
-- CreateTable
CREATE TABLE "Recibo" (
    "id" TEXT NOT NULL,
    "numero" INTEGER NOT NULL,
    "alumnoId" TEXT,
    "nombreAlumno" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL,
    "medioDePago" TEXT,
    "total" DOUBLE PRECISION NOT NULL,
    "emitidoPor" TEXT,
    "emitidoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "anuladoEn" TIMESTAMP(3),
    "enviadoEn" TIMESTAMP(3),
    "intentos" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Recibo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ItemRecibo" (
    "id" TEXT NOT NULL,
    "reciboId" TEXT NOT NULL,
    "concepto" TEXT NOT NULL,
    "movimientoId" TEXT NOT NULL,
    "detalle" TEXT NOT NULL,
    "monto" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "ItemRecibo_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Recibo_numero_key" ON "Recibo"("numero");

-- CreateIndex
CREATE INDEX "Recibo_alumnoId_idx" ON "Recibo"("alumnoId");

-- CreateIndex
CREATE INDEX "Recibo_enviadoEn_emitidoEn_idx" ON "Recibo"("enviadoEn", "emitidoEn");

-- CreateIndex
CREATE INDEX "ItemRecibo_reciboId_idx" ON "ItemRecibo"("reciboId");

-- CreateIndex
CREATE INDEX "ItemRecibo_movimientoId_idx" ON "ItemRecibo"("movimientoId");

-- AddForeignKey
ALTER TABLE "Recibo" ADD CONSTRAINT "Recibo_alumnoId_fkey" FOREIGN KEY ("alumnoId") REFERENCES "Alumno"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemRecibo" ADD CONSTRAINT "ItemRecibo_reciboId_fkey" FOREIGN KEY ("reciboId") REFERENCES "Recibo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

