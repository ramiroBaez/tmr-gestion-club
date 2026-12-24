import { prisma } from './prisma.js';
import { obtenerConfiguracionAnual, type ConfiguracionAnualConMeses } from './configuracion.js';
import { calcularCuotaVigente, calcularEstadoPagoCuota } from './pagosCuota.js';
import { calcularPrecioClaseVigente } from './clasesSueltas.js';
import { cargarInscripciones } from './inscripciones.js';
import { ESTADOS_PAGO_CUOTA } from '../constants/estadoPagoCuota.constants.js';
import { ESTADOS_INSCRIPCION } from '../constants/estadoInscripcion.constants.js';

// Columnas de alumnos que cruzan módulos, a través de todos los años:
// - "Torneos anotados" / "Torneos pagados" / "Deuda total" de la hoja Alumnos del Excel de torneos.
// - Decisión del usuario: la deuda va separada por concepto (cuotas, clases, torneos) más el total.
//   Cuotas: las que están en "Debe" (activo ese mes, mes ya empezado, sin pagar).
//   Clases: las sueltas sin pagar con precio cargado. Torneos: saldo de las inscripciones.
export async function calcularDeudasPorAlumno(alumnoIds: string[]) {
  const [cuotas, clases, inscripciones] = await Promise.all([
    prisma.pagoCuota.findMany({
      where: { alumnoId: { in: alumnoIds }, pago: false },
      include: { alumno: { select: { esFamiliar: true } } },
    }),
    prisma.claseSuelta.findMany({ where: { alumnoId: { in: alumnoIds }, pago: false } }),
    cargarInscripciones({ alumnoId: { in: alumnoIds } }),
  ]);

  const configuraciones = new Map<number, Promise<ConfiguracionAnualConMeses>>();
  const configuracionDe = (anio: number) => {
    if (!configuraciones.has(anio)) configuraciones.set(anio, obtenerConfiguracionAnual(anio));
    return configuraciones.get(anio)!;
  };

  const resultado = new Map(
    alumnoIds.map((id) => [id, { torneosAnotados: 0, torneosPagados: 0, debeCuotas: 0, debeClases: 0, debeTorneos: 0 }]),
  );

  for (const c of cuotas) {
    if (calcularEstadoPagoCuota(c) !== ESTADOS_PAGO_CUOTA.DEBE) continue;
    resultado.get(c.alumnoId)!.debeCuotas += calcularCuotaVigente(await configuracionDe(c.anio), c.mes, c.alumno.esFamiliar, c);
  }
  for (const c of clases) {
    const anio = Number(c.fecha.toISOString().slice(0, 4));
    resultado.get(c.alumnoId)!.debeClases += calcularPrecioClaseVigente(await configuracionDe(anio), c.mes);
  }
  for (const i of inscripciones) {
    const fila = resultado.get(i.alumnoId)!;
    fila.torneosAnotados += 1;
    if (i.estado === ESTADOS_INSCRIPCION.PAGADO) fila.torneosPagados += 1;
    fila.debeTorneos += i.saldo;
  }

  return new Map(
    [...resultado].map(([id, d]) => [id, { ...d, deudaTotal: d.debeCuotas + d.debeClases + d.debeTorneos }]),
  );
}
