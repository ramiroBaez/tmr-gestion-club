-- Pago de la cuota por clases (alumnos que vienen pocas veces por semana): cantidad de clases pagadas.
ALTER TABLE "PagoCuota" ADD COLUMN "clasesPagadas" INTEGER;
