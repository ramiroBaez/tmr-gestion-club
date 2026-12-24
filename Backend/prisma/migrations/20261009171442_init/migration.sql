-- CreateEnum
CREATE TYPE "RolUsuario" AS ENUM ('ADMIN', 'AYUDANTE');

-- CreateTable
CREATE TABLE "Usuario" (
    "id" TEXT NOT NULL,
    "nombreUsuario" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "rol" "RolUsuario" NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Usuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Alumno" (
    "id" TEXT NOT NULL,
    "nombreCompleto" TEXT NOT NULL,
    "telefono" TEXT NOT NULL,
    "grupoFamiliar" TEXT,
    "esFamiliar" BOOLEAN NOT NULL DEFAULT false,
    "anioIngreso" INTEGER NOT NULL,
    "mesIngreso" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "categoriaDivision" TEXT NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Alumno_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Empleado" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "sueldoFijoMensual" DOUBLE PRECISION NOT NULL,
    "valorHoraExtra" DOUBLE PRECISION NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Empleado_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PagoCuota" (
    "id" TEXT NOT NULL,
    "alumnoId" TEXT NOT NULL,
    "anio" INTEGER NOT NULL,
    "mes" TEXT NOT NULL,
    "pago" BOOLEAN NOT NULL DEFAULT false,
    "fechaPago" TIMESTAMP(3),
    "medioDePago" TEXT,
    "cuota" DOUBLE PRECISION NOT NULL,
    "cobrado" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "estado" TEXT NOT NULL,
    "noVino" BOOLEAN NOT NULL DEFAULT false,
    "activoEseMes" BOOLEAN NOT NULL DEFAULT true,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PagoCuota_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClaseSuelta" (
    "id" TEXT NOT NULL,
    "alumnoId" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL,
    "mes" TEXT NOT NULL,
    "cantidadClases" INTEGER NOT NULL,
    "medioDePago" TEXT,
    "precioPorClase" DOUBLE PRECISION NOT NULL,
    "cobrado" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "estado" TEXT NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClaseSuelta_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Gasto" (
    "id" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL,
    "mes" TEXT NOT NULL,
    "categoria" TEXT NOT NULL,
    "detalle" TEXT,
    "monto" DOUBLE PRECISION NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Gasto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Sueldo" (
    "id" TEXT NOT NULL,
    "empleadoId" TEXT NOT NULL,
    "anio" INTEGER NOT NULL,
    "mes" TEXT NOT NULL,
    "horasExtra" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "pagado" BOOLEAN NOT NULL DEFAULT false,
    "fechaPago" TIMESTAMP(3),
    "medioDePago" TEXT,
    "sueldoFijo" DOUBLE PRECISION NOT NULL,
    "valorHoraExtra" DOUBLE PRECISION NOT NULL,
    "estado" TEXT NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Sueldo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Torneo" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "tipoInscripcion" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL,
    "lugar" TEXT NOT NULL,
    "costoInscripcion" DOUBLE PRECISION,
    "venceElPago" TIMESTAMP(3),
    "cerrado" BOOLEAN NOT NULL DEFAULT false,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Torneo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PrecioPorEdad" (
    "id" TEXT NOT NULL,
    "torneoId" TEXT NOT NULL,
    "categoriaEdad" TEXT NOT NULL,
    "precio" DOUBLE PRECISION NOT NULL,
    "precioDosCategorias" DOUBLE PRECISION,

    CONSTRAINT "PrecioPorEdad_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Inscripcion" (
    "id" TEXT NOT NULL,
    "torneoId" TEXT NOT NULL,
    "alumnoId" TEXT NOT NULL,
    "categoriaEdad1" TEXT NOT NULL,
    "categoriaEdad2" TEXT,
    "montoAPagar" DOUBLE PRECISION NOT NULL,
    "pagoParcial" DOUBLE PRECISION,
    "pagoTotal" BOOLEAN NOT NULL DEFAULT false,
    "fechaPago" TIMESTAMP(3),
    "estado" TEXT NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Inscripcion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConfiguracionGeneral" (
    "id" TEXT NOT NULL,
    "anioActivo" INTEGER NOT NULL,
    "mesActual" TEXT NOT NULL,
    "categoriasGasto" TEXT[],
    "categoriasEdadTorneo" TEXT[],

    CONSTRAINT "ConfiguracionGeneral_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConfiguracionAnual" (
    "id" TEXT NOT NULL,
    "anio" INTEGER NOT NULL,
    "descuentoFamiliar" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "ConfiguracionAnual_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CuotaMensualConfig" (
    "id" TEXT NOT NULL,
    "configuracionAnualId" TEXT NOT NULL,
    "mes" TEXT NOT NULL,
    "cuotaMensual" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "CuotaMensualConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PrecioClaseSueltaConfig" (
    "id" TEXT NOT NULL,
    "configuracionAnualId" TEXT NOT NULL,
    "mes" TEXT NOT NULL,
    "precio" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "PrecioClaseSueltaConfig_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Usuario_nombreUsuario_key" ON "Usuario"("nombreUsuario");

-- CreateIndex
CREATE UNIQUE INDEX "PagoCuota_alumnoId_anio_mes_key" ON "PagoCuota"("alumnoId", "anio", "mes");

-- CreateIndex
CREATE UNIQUE INDEX "Sueldo_empleadoId_anio_mes_key" ON "Sueldo"("empleadoId", "anio", "mes");

-- CreateIndex
CREATE UNIQUE INDEX "PrecioPorEdad_torneoId_categoriaEdad_key" ON "PrecioPorEdad"("torneoId", "categoriaEdad");

-- CreateIndex
CREATE UNIQUE INDEX "Inscripcion_torneoId_alumnoId_key" ON "Inscripcion"("torneoId", "alumnoId");

-- CreateIndex
CREATE UNIQUE INDEX "ConfiguracionAnual_anio_key" ON "ConfiguracionAnual"("anio");

-- CreateIndex
CREATE UNIQUE INDEX "CuotaMensualConfig_configuracionAnualId_mes_key" ON "CuotaMensualConfig"("configuracionAnualId", "mes");

-- CreateIndex
CREATE UNIQUE INDEX "PrecioClaseSueltaConfig_configuracionAnualId_mes_key" ON "PrecioClaseSueltaConfig"("configuracionAnualId", "mes");

-- AddForeignKey
ALTER TABLE "PagoCuota" ADD CONSTRAINT "PagoCuota_alumnoId_fkey" FOREIGN KEY ("alumnoId") REFERENCES "Alumno"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClaseSuelta" ADD CONSTRAINT "ClaseSuelta_alumnoId_fkey" FOREIGN KEY ("alumnoId") REFERENCES "Alumno"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Sueldo" ADD CONSTRAINT "Sueldo_empleadoId_fkey" FOREIGN KEY ("empleadoId") REFERENCES "Empleado"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrecioPorEdad" ADD CONSTRAINT "PrecioPorEdad_torneoId_fkey" FOREIGN KEY ("torneoId") REFERENCES "Torneo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Inscripcion" ADD CONSTRAINT "Inscripcion_torneoId_fkey" FOREIGN KEY ("torneoId") REFERENCES "Torneo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Inscripcion" ADD CONSTRAINT "Inscripcion_alumnoId_fkey" FOREIGN KEY ("alumnoId") REFERENCES "Alumno"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CuotaMensualConfig" ADD CONSTRAINT "CuotaMensualConfig_configuracionAnualId_fkey" FOREIGN KEY ("configuracionAnualId") REFERENCES "ConfiguracionAnual"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrecioClaseSueltaConfig" ADD CONSTRAINT "PrecioClaseSueltaConfig_configuracionAnualId_fkey" FOREIGN KEY ("configuracionAnualId") REFERENCES "ConfiguracionAnual"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
