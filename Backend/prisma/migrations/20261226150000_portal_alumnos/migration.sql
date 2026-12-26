-- Portal de alumnos: cuentas propias (separadas de Usuario), invitaciones y datos para transferir. Solo agrega.
-- AlterTable
ALTER TABLE "ConfiguracionGeneral" ADD COLUMN     "aliasTransferencia" TEXT,
ADD COLUMN     "cbuTransferencia" TEXT,
ADD COLUMN     "titularTransferencia" TEXT;

-- CreateTable
CREATE TABLE "CuentaPortal" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ultimoIngreso" TIMESTAMP(3),
    "sesionesDesde" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CuentaPortal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VinculoPortal" (
    "id" TEXT NOT NULL,
    "cuentaId" TEXT NOT NULL,
    "alumnoId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VinculoPortal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InvitacionPortal" (
    "id" TEXT NOT NULL,
    "alumnoId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "venceEn" TIMESTAMP(3) NOT NULL,
    "usadoEn" TIMESTAMP(3),
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InvitacionPortal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecuperacionPortal" (
    "id" TEXT NOT NULL,
    "cuentaId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "venceEn" TIMESTAMP(3) NOT NULL,
    "usadoEn" TIMESTAMP(3),
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecuperacionPortal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CuentaPortal_email_key" ON "CuentaPortal"("email");

-- CreateIndex
CREATE INDEX "VinculoPortal_alumnoId_idx" ON "VinculoPortal"("alumnoId");

-- CreateIndex
CREATE UNIQUE INDEX "VinculoPortal_cuentaId_alumnoId_key" ON "VinculoPortal"("cuentaId", "alumnoId");

-- CreateIndex
CREATE UNIQUE INDEX "InvitacionPortal_tokenHash_key" ON "InvitacionPortal"("tokenHash");

-- CreateIndex
CREATE INDEX "InvitacionPortal_alumnoId_idx" ON "InvitacionPortal"("alumnoId");

-- CreateIndex
CREATE UNIQUE INDEX "RecuperacionPortal_tokenHash_key" ON "RecuperacionPortal"("tokenHash");

-- CreateIndex
CREATE INDEX "RecuperacionPortal_cuentaId_creadoEn_idx" ON "RecuperacionPortal"("cuentaId", "creadoEn");

-- AddForeignKey
ALTER TABLE "VinculoPortal" ADD CONSTRAINT "VinculoPortal_cuentaId_fkey" FOREIGN KEY ("cuentaId") REFERENCES "CuentaPortal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VinculoPortal" ADD CONSTRAINT "VinculoPortal_alumnoId_fkey" FOREIGN KEY ("alumnoId") REFERENCES "Alumno"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvitacionPortal" ADD CONSTRAINT "InvitacionPortal_alumnoId_fkey" FOREIGN KEY ("alumnoId") REFERENCES "Alumno"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecuperacionPortal" ADD CONSTRAINT "RecuperacionPortal_cuentaId_fkey" FOREIGN KEY ("cuentaId") REFERENCES "CuentaPortal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

