import type { Alumno } from '@prisma/client';
import { prisma } from './prisma.js';
import { obtenerConfiguracionAnual, obtenerConfiguracionGeneral, obtenerMesActual } from './configuracion.js';
import { calcularCuotaVigente, calcularDesde } from './pagosCuota.js';
import { calcularDeudasPorAlumno } from './deudasAlumno.js';

// Columnas calculadas de las hojas Alumnos de los dos Excels: "Desde" y "Cuota actual" (sobre el
// año activo), torneos anotados/pagados y la deuda separada por concepto (ver lib/deudasAlumno.ts).
export async function conDerivados<T extends Alumno>(alumnos: T[]) {
  const deudas = await calcularDeudasPorAlumno(alumnos.map((a) => a.id));
  const { anioActivo } = await obtenerConfiguracionGeneral();
  const configuracion = await obtenerConfiguracionAnual(anioActivo);
  const mesActual = obtenerMesActual();
  const cuotas = await prisma.pagoCuota.findMany({
    where: { anio: anioActivo, alumnoId: { in: alumnos.map((a) => a.id) } },
    select: { alumnoId: true, mes: true, activoEseMes: true },
  });

  return alumnos.map((alumno) => ({
    ...alumno,
    desde: calcularDesde(
      alumno,
      cuotas.filter((c) => c.alumnoId === alumno.id),
      anioActivo,
    ),
    cuotaActual: calcularCuotaVigente(configuracion, mesActual, alumno.esFamiliar, alumno),
    ...deudas.get(alumno.id)!,
  }));
}
