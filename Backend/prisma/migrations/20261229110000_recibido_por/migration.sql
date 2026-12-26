-- Quién recibió un pago en efectivo. Solo agrega: los pagos anteriores quedan sin anotar.
ALTER TABLE "PagoCuota" ADD COLUMN "recibidoPor" TEXT;
ALTER TABLE "ClaseSuelta" ADD COLUMN "recibidoPor" TEXT;
