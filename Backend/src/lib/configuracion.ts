import type { ConfiguracionGeneral, Prisma } from '@prisma/client';
import { prisma } from './prisma.js';
import { VALORES_MES, type Mes } from '../constants/mes.constants.js';
import { CATEGORIAS_GASTO_SEMILLA } from '../constants/categoriaGasto.constants.js';
import { CATEGORIAS_EDAD_TORNEO_SEMILLA } from '../constants/categoriaEdadTorneo.constants.js';

const incluirMeses = {
  cuotasMensuales: true,
  preciosClaseSuelta: true,
} satisfies Prisma.ConfiguracionAnualInclude;

export type ConfiguracionAnualConMeses = Prisma.ConfiguracionAnualGetPayload<{ include: typeof incluirMeses }>;

// Igual que Config!B7 del Excel: =INDEX(lstMeses, MONTH(TODAY())).
export function obtenerMesActual(): Mes {
  return VALORES_MES[new Date().getMonth()];
}

// ConfiguracionGeneral es un singleton (un solo registro). Si todavía no existe,
// se crea con el año actual y los catálogos semilla.
export async function obtenerConfiguracionGeneral(): Promise<ConfiguracionGeneral> {
  const existente = await prisma.configuracionGeneral.findFirst();
  if (existente) return existente;

  return prisma.configuracionGeneral.create({
    data: {
      anioActivo: new Date().getFullYear(),
      categoriasGasto: [...CATEGORIAS_GASTO_SEMILLA],
      categoriasEdadTorneo: [...CATEGORIAS_EDAD_TORNEO_SEMILLA],
    },
  });
}

// Devuelve la configuración del año con sus 12 meses ordenados. Si no existe, la crea
// copiando la del año anterior más cercano (cambio de temporada) o en 0 si no hay ninguna.
export async function obtenerConfiguracionAnual(anio: number): Promise<ConfiguracionAnualConMeses> {
  let configuracion = await prisma.configuracionAnual.findUnique({ where: { anio }, include: incluirMeses });

  if (!configuracion) {
    const anterior = await prisma.configuracionAnual.findFirst({
      where: { anio: { lt: anio } },
      orderBy: { anio: 'desc' },
      include: incluirMeses,
    });
    const cuotaDe = (mes: Mes) => anterior?.cuotasMensuales.find((c) => c.mes === mes)?.cuotaMensual ?? 0;
    const precioDe = (mes: Mes) => anterior?.preciosClaseSuelta.find((p) => p.mes === mes)?.precio ?? 0;

    configuracion = await prisma.configuracionAnual.create({
      data: {
        anio,
        descuentoFamiliar: anterior?.descuentoFamiliar ?? 0,
        cuotasMensuales: { create: VALORES_MES.map((mes) => ({ mes, cuotaMensual: cuotaDe(mes) })) },
        preciosClaseSuelta: { create: VALORES_MES.map((mes) => ({ mes, precio: precioDe(mes) })) },
      },
      include: incluirMeses,
    });
  }

  const ordenMes = (mes: string) => VALORES_MES.indexOf(mes as Mes);
  configuracion.cuotasMensuales.sort((a, b) => ordenMes(a.mes) - ordenMes(b.mes));
  configuracion.preciosClaseSuelta.sort((a, b) => ordenMes(a.mes) - ordenMes(b.mes));
  return configuracion;
}

// Catálogo editable: una categoría de gasto nueva queda disponible para las próximas cargas.
export async function registrarCategoriaGasto(categoria: string): Promise<void> {
  const configuracion = await obtenerConfiguracionGeneral();
  if (configuracion.categoriasGasto.includes(categoria)) return;
  await prisma.configuracionGeneral.update({
    where: { id: configuracion.id },
    data: { categoriasGasto: { push: categoria } },
  });
}
