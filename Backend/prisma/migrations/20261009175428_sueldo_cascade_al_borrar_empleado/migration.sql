-- DropForeignKey
ALTER TABLE "Sueldo" DROP CONSTRAINT "Sueldo_empleadoId_fkey";

-- AddForeignKey
ALTER TABLE "Sueldo" ADD CONSTRAINT "Sueldo_empleadoId_fkey" FOREIGN KEY ("empleadoId") REFERENCES "Empleado"("id") ON DELETE CASCADE ON UPDATE CASCADE;
