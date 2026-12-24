-- CreateTable
CREATE TABLE "RegistroAuditoria" (
    "id" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "usuarioId" TEXT,
    "nombreUsuario" TEXT,
    "accion" TEXT NOT NULL,
    "seccion" TEXT NOT NULL,
    "registroId" TEXT,
    "descripcion" TEXT NOT NULL,
    "cambios" JSONB,
    "metodo" TEXT NOT NULL,
    "ruta" TEXT NOT NULL,
    "estado" INTEGER NOT NULL,
    "ip" TEXT,

    CONSTRAINT "RegistroAuditoria_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RegistroAuditoria_fecha_idx" ON "RegistroAuditoria"("fecha");

-- CreateIndex
CREATE INDEX "RegistroAuditoria_seccion_fecha_idx" ON "RegistroAuditoria"("seccion", "fecha");

-- CreateIndex
CREATE INDEX "RegistroAuditoria_usuarioId_fecha_idx" ON "RegistroAuditoria"("usuarioId", "fecha");
