-- Avisos de "Ya transferí" del portal. Solo agrega.
-- CreateTable
CREATE TABLE "AvisoTransferencia" (
    "id" TEXT NOT NULL,
    "alumnoId" TEXT NOT NULL,
    "cuentaId" TEXT,
    "nombreCuenta" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL,
    "numeroOperacion" TEXT,
    "total" DOUBLE PRECISION NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'En revisión',
    "motivoRechazo" TEXT,
    "resueltoPor" TEXT,
    "resueltoEn" TIMESTAMP(3),
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AvisoTransferencia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ItemAvisoTransferencia" (
    "id" TEXT NOT NULL,
    "avisoId" TEXT NOT NULL,
    "concepto" TEXT NOT NULL,
    "movimientoId" TEXT NOT NULL,
    "detalle" TEXT NOT NULL,
    "monto" DOUBLE PRECISION NOT NULL,
    "pagadoAntes" DOUBLE PRECISION NOT NULL DEFAULT 0,

    CONSTRAINT "ItemAvisoTransferencia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FotoTransferencia" (
    "avisoId" TEXT NOT NULL,
    "datos" BYTEA NOT NULL,

    CONSTRAINT "FotoTransferencia_pkey" PRIMARY KEY ("avisoId")
);

-- CreateIndex
CREATE INDEX "AvisoTransferencia_estado_idx" ON "AvisoTransferencia"("estado");

-- CreateIndex
CREATE INDEX "AvisoTransferencia_alumnoId_idx" ON "AvisoTransferencia"("alumnoId");

-- CreateIndex
CREATE INDEX "ItemAvisoTransferencia_avisoId_idx" ON "ItemAvisoTransferencia"("avisoId");

-- CreateIndex
CREATE INDEX "ItemAvisoTransferencia_movimientoId_idx" ON "ItemAvisoTransferencia"("movimientoId");

-- AddForeignKey
ALTER TABLE "AvisoTransferencia" ADD CONSTRAINT "AvisoTransferencia_alumnoId_fkey" FOREIGN KEY ("alumnoId") REFERENCES "Alumno"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AvisoTransferencia" ADD CONSTRAINT "AvisoTransferencia_cuentaId_fkey" FOREIGN KEY ("cuentaId") REFERENCES "CuentaPortal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemAvisoTransferencia" ADD CONSTRAINT "ItemAvisoTransferencia_avisoId_fkey" FOREIGN KEY ("avisoId") REFERENCES "AvisoTransferencia"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FotoTransferencia" ADD CONSTRAINT "FotoTransferencia_avisoId_fkey" FOREIGN KEY ("avisoId") REFERENCES "AvisoTransferencia"("id") ON DELETE CASCADE ON UPDATE CASCADE;

