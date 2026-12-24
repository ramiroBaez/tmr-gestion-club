-- AlterTable
ALTER TABLE "ClaseSuelta" DROP COLUMN "cantidadClases",
DROP COLUMN "estado",
ADD COLUMN     "pago" BOOLEAN NOT NULL DEFAULT false,
ALTER COLUMN "precioPorClase" SET DEFAULT 0;

