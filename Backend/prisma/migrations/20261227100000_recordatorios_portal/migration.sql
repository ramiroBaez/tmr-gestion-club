-- Recordatorios de pago por mail y confirmación de email del portal. Solo agrega.
-- AlterTable
ALTER TABLE "ConfiguracionGeneral" ADD COLUMN     "recordatoriosActivos" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "CuentaPortal" ADD COLUMN     "emailVerificadoEn" TIMESTAMP(3),
ADD COLUMN     "recibeRecordatorios" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "RecordatorioPortal" (
    "id" TEXT NOT NULL,
    "cuentaId" TEXT NOT NULL,
    "anio" INTEGER NOT NULL,
    "mes" INTEGER NOT NULL,
    "tanda" INTEGER NOT NULL,
    "intentos" INTEGER NOT NULL DEFAULT 0,
    "enviadoEn" TIMESTAMP(3),

    CONSTRAINT "RecordatorioPortal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RecordatorioPortal_enviadoEn_idx" ON "RecordatorioPortal"("enviadoEn");

-- CreateIndex
CREATE UNIQUE INDEX "RecordatorioPortal_cuentaId_anio_mes_tanda_key" ON "RecordatorioPortal"("cuentaId", "anio", "mes", "tanda");

-- AddForeignKey
ALTER TABLE "RecordatorioPortal" ADD CONSTRAINT "RecordatorioPortal_cuentaId_fkey" FOREIGN KEY ("cuentaId") REFERENCES "CuentaPortal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

