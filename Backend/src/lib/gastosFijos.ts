import type { GastoFijo } from '@prisma/client';
import { prisma } from './prisma.js';
import { VALORES_MES } from '../constants/mes.constants.js';
import { obtenerConfiguracionGeneral, obtenerMesActual } from './configuracion.js';
import { indiceMes } from './pagosCuota.js';

// Gastos fijos (decisión del usuario 2026-10-15, no está en el Excel): como los sueldos de cada
// empleado, sus 12 meses del año se generan solos; solo hay que cambiarles el monto cuando haga falta.
// Los gastos generados son filas normales de Gasto (fecha = día 1 del mes), así que Panel y Resumen
// anual los cuentan sin cambios.

export const primerDiaDelMes = (anio: number, indice: number) => new Date(Date.UTC(anio, indice, 1));

// Primer día del mes actual dentro de la temporada activa: lo anterior es historia y no se toca.
export async function inicioMesActual(): Promise<Date> {
  const { anioActivo } = await obtenerConfiguracionGeneral();
  return primerDiaDelMes(anioActivo, indiceMes(obtenerMesActual()));
}

// Crea los meses que falten del año, desde `desdeIndice` (0 = enero) hasta diciembre.
export async function generarMesesDelFijo(fijo: GastoFijo, anio: number, desdeIndice = 0) {
  const existentes = await prisma.gasto.findMany({
    where: { gastoFijoId: fijo.id, fecha: { gte: primerDiaDelMes(anio, 0), lt: primerDiaDelMes(anio + 1, 0) } },
    select: { mes: true },
  });
  const yaTiene = new Set(existentes.map((g) => g.mes));
  const faltantes = VALORES_MES.map((mes, indice) => ({ mes, indice })).filter(
    ({ mes, indice }) => indice >= desdeIndice && !yaTiene.has(mes),
  );
  await prisma.gasto.createMany({
    data: faltantes.map(({ mes, indice }) => ({
      fecha: primerDiaDelMes(anio, indice),
      mes,
      categoria: fijo.categoria,
      detalle: fijo.detalle,
      monto: fijo.monto,
      gastoFijoId: fijo.id,
    })),
  });
}

// Al cambiar de temporada: los meses del año nuevo de cada gasto fijo activo.
export async function generarGastosFijosDelAnio(anio: number) {
  const fijos = await prisma.gastoFijo.findMany({ where: { activo: true } });
  for (const fijo of fijos) await generarMesesDelFijo(fijo, anio);
}

// Los meses desde `desde` que nadie tocó a mano siguen al gasto fijo.
export function sinTocarDesde(gastoFijoId: string, desde: Date, inclusive: boolean) {
  return { gastoFijoId, editadoAMano: false, fecha: inclusive ? { gte: desde } : { gt: desde } };
}
