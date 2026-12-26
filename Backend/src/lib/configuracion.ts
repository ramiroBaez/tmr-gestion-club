import type { ConfiguracionGeneral, Prisma } from '@prisma/client';
import { prisma } from './prisma.js';
import { VALORES_MES, type Mes } from '../constants/mes.constants.js';
import { CATEGORIAS_GASTO_SEMILLA } from '../constants/categoriaGasto.constants.js';
import { CATEGORIAS_EDAD_TORNEO_SEMILLA } from '../constants/categoriaEdadTorneo.constants.js';

const incluirMeses = {
  cuotasMensuales: true,
  preciosClaseSuelta: true,
} satisfies Prisma.ConfiguracionAnualInclude;

type ConfiguracionAnualGuardada = Prisma.ConfiguracionAnualGetPayload<{ include: typeof incluirMeses }>;

export interface ConfiguracionAnualConMeses {
  anio: number;
  descuentoFamiliar: number;
  cuotasMensuales: { mes: string; cuotaMensual: number }[];
  preciosClaseSuelta: { mes: string; precio: number }[];
}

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

const ordenMes = (mes: string) => VALORES_MES.indexOf(mes as Mes);
function conMesesOrdenados<T extends ConfiguracionAnualConMeses>(configuracion: T): T {
  configuracion.cuotasMensuales.sort((a, b) => ordenMes(a.mes) - ordenMes(b.mes));
  configuracion.preciosClaseSuelta.sort((a, b) => ordenMes(a.mes) - ordenMes(b.mes));
  return configuracion;
}

// Configuración del año con sus 12 meses ordenados. Solo lee: si el año todavía no tiene una propia, usa los
// valores del año anterior más cercano (o 0 si no hay ninguno) sin guardarlos. Así mirar otro año no deja
// nada en la base, y los aumentos que se carguen después también valen para los años que no empezaron.
export async function obtenerConfiguracionAnual(anio: number): Promise<ConfiguracionAnualConMeses> {
  const propia = await prisma.configuracionAnual.findUnique({ where: { anio }, include: incluirMeses });
  if (propia) return conMesesOrdenados(propia);

  const anterior = await prisma.configuracionAnual.findFirst({
    where: { anio: { lt: anio } },
    orderBy: { anio: 'desc' },
    include: incluirMeses,
  });
  return {
    anio,
    descuentoFamiliar: anterior?.descuentoFamiliar ?? 0,
    cuotasMensuales: VALORES_MES.map((mes) => ({ mes, cuotaMensual: anterior?.cuotasMensuales.find((c) => c.mes === mes)?.cuotaMensual ?? 0 })),
    preciosClaseSuelta: VALORES_MES.map((mes) => ({ mes, precio: anterior?.preciosClaseSuelta.find((p) => p.mes === mes)?.precio ?? 0 })),
  };
}

// Lo mismo, pero si el año no tiene configuración propia la crea. Para la temporada activa y para editarla.
export async function prepararConfiguracionAnual(anio: number): Promise<ConfiguracionAnualGuardada> {
  const propia = await prisma.configuracionAnual.findUnique({ where: { anio }, include: incluirMeses });
  if (propia) return conMesesOrdenados(propia);

  const { descuentoFamiliar, cuotasMensuales, preciosClaseSuelta } = await obtenerConfiguracionAnual(anio);
  const creada = await prisma.configuracionAnual.create({
    data: { anio, descuentoFamiliar, cuotasMensuales: { create: cuotasMensuales }, preciosClaseSuelta: { create: preciosClaseSuelta } },
    include: incluirMeses,
  });
  return conMesesOrdenados(creada);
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
