-- Sueldo por hora: el empleado cobra horas trabajadas × valor de la hora + extras.

-- Los meses ya pagados conservan su total: el sueldo fijo anterior pasa a ser un extra.
CREATE TABLE "ExtraSueldo" (
    "id" TEXT NOT NULL,
    "sueldoId" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL,
    "monto" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "ExtraSueldo_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ExtraSueldo_sueldoId_idx" ON "ExtraSueldo"("sueldoId");

ALTER TABLE "ExtraSueldo" ADD CONSTRAINT "ExtraSueldo_sueldoId_fkey" FOREIGN KEY ("sueldoId") REFERENCES "Sueldo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "ExtraSueldo" ("id", "sueldoId", "descripcion", "monto")
SELECT gen_random_uuid()::text, "id", 'Sueldo fijo (esquema anterior)', "sueldoFijo"
FROM "Sueldo" WHERE "pagado" = true AND "sueldoFijo" > 0;

ALTER TABLE "Sueldo" DROP COLUMN "sueldoFijo";
ALTER TABLE "Sueldo" RENAME COLUMN "horasExtra" TO "horasTrabajadas";
ALTER TABLE "Sueldo" RENAME COLUMN "valorHoraExtra" TO "valorHora";

ALTER TABLE "Empleado" DROP COLUMN "sueldoFijoMensual";
ALTER TABLE "Empleado" RENAME COLUMN "valorHoraExtra" TO "valorHora";
