-- DropForeignKey
ALTER TABLE "PrecioPorEdad" DROP CONSTRAINT "PrecioPorEdad_torneoId_fkey";

-- AlterTable
ALTER TABLE "Inscripcion" DROP COLUMN "estado",
ALTER COLUMN "categoriaEdad1" DROP NOT NULL,
ALTER COLUMN "montoAPagar" SET DEFAULT 0;

-- AddForeignKey
ALTER TABLE "PrecioPorEdad" ADD CONSTRAINT "PrecioPorEdad_torneoId_fkey" FOREIGN KEY ("torneoId") REFERENCES "Torneo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

