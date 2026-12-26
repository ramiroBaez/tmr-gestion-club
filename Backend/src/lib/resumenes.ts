import { prisma } from './prisma.js';
import { obtenerConfiguracionAnual } from './configuracion.js';
import { calcularCuotaVigente, calcularEstadoPagoCuota, completarCuotasSiEsElAnioActivo } from './pagosCuota.js';
import { calcularPrecioClaseVigente } from './clasesSueltas.js';
import { calcularTotalesSueldo, incluirRelaciones } from './sueldos.js';
import { VALORES_MES, type Mes } from '../constants/mes.constants.js';
import { MEDIOS_DE_PAGO } from '../constants/medioDePago.constants.js';
import { ESTADOS_PAGO_CUOTA } from '../constants/estadoPagoCuota.constants.js';
import { CATEGORIAS_GASTO_SEMILLA } from '../constants/categoriaGasto.constants.js';

// Hojas derivadas del Excel de balance: Panel, Cobrar y Resumen anual. No se persisten:
// se calculan sobre Cuotas, Clases, Gastos y Sueldos de un año.

const ALQUILER_CANCHA = CATEGORIAS_GASTO_SEMILLA[0]; // 'Alquiler cancha', fila propia en el Panel
const sumar = (valores: number[]) => valores.reduce((total, v) => total + v, 0);

export async function cargarDatosDelAnio(anio: number) {
  await completarCuotasSiEsElAnioActivo(anio);
  const rangoDelAnio = { gte: new Date(`${anio}-01-01`), lt: new Date(`${anio + 1}-01-01`) };
  const [configuracion, cuotas, clases, gastos, sueldos] = await Promise.all([
    obtenerConfiguracionAnual(anio),
    prisma.pagoCuota.findMany({
      where: { anio },
      include: { alumno: { select: { id: true, nombreCompleto: true, telefono: true, esFamiliar: true } } },
    }),
    prisma.claseSuelta.findMany({
      where: { fecha: rangoDelAnio },
      include: { alumno: { select: { id: true, nombreCompleto: true, telefono: true } } },
    }),
    prisma.gasto.findMany({ where: { fecha: rangoDelAnio } }),
    prisma.sueldo.findMany({ where: { anio }, include: incluirRelaciones }),
  ]);

  // Montos efectivos de cada fila, con el mismo criterio que sus pantallas
  // (congelado si está pagado; si no, el vigente de Configuración / del empleado).
  return {
    anio,
    cuotas: cuotas.map((c) => {
      const cuota = c.pago ? c.cuota : calcularCuotaVigente(configuracion, c.mes, c.alumno.esFamiliar, c);
      return { ...c, cuota, cobrado: c.pago ? cuota : 0, estado: calcularEstadoPagoCuota(c), precioClase: calcularPrecioClaseVigente(configuracion, c.mes) };
    }),
    clases: clases.map((c) => {
      const precio = c.pago ? c.precioPorClase : calcularPrecioClaseVigente(configuracion, c.mes);
      return { ...c, cobrado: c.pago ? precio : 0, debe: !c.pago ? precio : 0 };
    }),
    gastos,
    sueldos: sueldos.map((s) => ({ ...s, totalAPagar: calcularTotalesSueldo(s).totalAPagar })),
  };
}

type DatosDelAnio = Awaited<ReturnType<typeof cargarDatosDelAnio>>;

// Hoja "Cobrar" (y lista "¿Quién me debe este mes?" del Panel): alumnos activos ese mes con la
// cuota sin pagar (Debe o Por vencer, el Excel no mira la fecha acá). Decisión del usuario: se suman
// aparte las clases sueltas impagas de ese mes. Ordenados por alumno, como el SORT del Excel.
export function calcularDeudoresDelMes(datos: DatosDelAnio, mes: Mes) {
  const deudores = new Map<
    string,
    { alumno: { id: string; nombreCompleto: string; telefono: string | null }; debeCuota: number; estadoCuota: string | null; cuotaId: string | null; precioClase: number; debeClases: number }
  >();
  const fila = (alumno: { id: string; nombreCompleto: string; telefono: string | null }) => {
    if (!deudores.has(alumno.id)) {
      deudores.set(alumno.id, {
        alumno: { id: alumno.id, nombreCompleto: alumno.nombreCompleto, telefono: alumno.telefono },
        debeCuota: 0,
        estadoCuota: null,
        cuotaId: null, // para registrar el pago desde Cobrar
        precioClase: 0, // precio de la clase suelta del mes, para el pago por clases
        debeClases: 0,
      });
    }
    return deudores.get(alumno.id)!;
  };

  for (const c of datos.cuotas) {
    const pendiente = c.estado === ESTADOS_PAGO_CUOTA.DEBE || c.estado === ESTADOS_PAGO_CUOTA.POR_VENCER;
    if (c.mes === mes && pendiente && c.cuota > 0) {
      const f = fila(c.alumno);
      f.debeCuota = c.cuota;
      f.estadoCuota = c.estado;
      f.cuotaId = c.id;
      f.precioClase = c.precioClase;
    }
  }
  for (const c of datos.clases) {
    if (c.mes === mes && c.debe > 0) fila(c.alumno).debeClases += c.debe;
  }

  return [...deudores.values()]
    .map((d) => ({ ...d, total: d.debeCuota + d.debeClases }))
    .sort((a, b) => a.alumno.nombreCompleto.localeCompare(b.alumno.nombreCompleto, 'es'));
}

function ingresosDelMes(datos: DatosDelAnio, mes: Mes, medio?: string) {
  const filtro = (f: { mes: string; medioDePago: string | null }) => f.mes === mes && (!medio || f.medioDePago === medio);
  return sumar(datos.cuotas.filter(filtro).map((c) => c.cobrado)) + sumar(datos.clases.filter(filtro).map((c) => c.cobrado));
}

const gastosDelMes = (datos: DatosDelAnio, mes: Mes) => sumar(datos.gastos.filter((g) => g.mes === mes).map((g) => g.monto));

const sueldosDelMes = (datos: DatosDelAnio, mes: Mes, pagado: boolean) =>
  sumar(datos.sueldos.filter((s) => s.mes === mes && s.pagado === pagado).map((s) => s.totalAPagar));

// Hoja "Panel": ingresos por medio de pago, egresos, ganancia y alumnos/pendientes del mes.
export function calcularPanelDelMes(datos: DatosDelAnio, mes: Mes) {
  const efectivo = ingresosDelMes(datos, mes, MEDIOS_DE_PAGO.EFECTIVO);
  const transferencia = ingresosDelMes(datos, mes, MEDIOS_DE_PAGO.TRANSFERENCIA);
  const totalIngresos = ingresosDelMes(datos, mes);

  const alquilerCancha = sumar(datos.gastos.filter((g) => g.mes === mes && g.categoria === ALQUILER_CANCHA).map((g) => g.monto));
  const otrosGastos = gastosDelMes(datos, mes) - alquilerCancha;
  const sueldosPagados = sueldosDelMes(datos, mes, true);
  const totalEgresos = alquilerCancha + otrosGastos + sueldosPagados;

  const deudores = calcularDeudoresDelMes(datos, mes);
  // Los alumnos exentos vienen pero no tienen cuota: no cuentan como "pagaron" ni como "deben".
  const exentos = datos.cuotas.filter((c) => c.mes === mes && c.activoEseMes && c.estado === ESTADOS_PAGO_CUOTA.EXENTO).length;
  const alumnosActivos = datos.cuotas.filter((c) => c.mes === mes && c.activoEseMes).length - exentos;
  const debenCuota = deudores.filter((d) => d.debeCuota > 0).length;

  return {
    anio: datos.anio,
    mes,
    ingresos: { efectivo, transferencia, total: totalIngresos },
    egresos: { alquilerCancha, otrosGastos, sueldosPagados, total: totalEgresos },
    ganancia: totalIngresos - totalEgresos,
    alumnos: {
      activos: alumnosActivos,
      exentos,
      pagaron: alumnosActivos - debenCuota,
      deben: debenCuota,
      totalPorCobrar: sumar(deudores.map((d) => d.total)),
      sueldosPendientes: sueldosDelMes(datos, mes, false),
    },
    deudores,
  };
}

// Hoja "Resumen anual": una fila por mes + "TOTAL AÑO". "Por cobrar" son solo cuotas (como el
// Excel) de alumnos activos, y solo de meses ya empezados (= estado Debe).
export function calcularResumenAnual(datos: DatosDelAnio) {
  const meses = VALORES_MES.map((mes) => {
    const ingresos = ingresosDelMes(datos, mes);
    const gastos = gastosDelMes(datos, mes);
    const sueldos = sueldosDelMes(datos, mes, true);
    const porCobrar = sumar(
      datos.cuotas.filter((c) => c.mes === mes && c.estado === ESTADOS_PAGO_CUOTA.DEBE).map((c) => c.cuota),
    );
    return { mes, ingresos, gastos, sueldos, totalEgresos: gastos + sueldos, ganancia: ingresos - gastos - sueldos, porCobrar };
  });

  const total = (campo: 'ingresos' | 'gastos' | 'sueldos' | 'totalEgresos' | 'ganancia' | 'porCobrar') =>
    sumar(meses.map((m) => m[campo]));

  return {
    anio: datos.anio,
    meses,
    totalAnual: {
      ingresos: total('ingresos'),
      gastos: total('gastos'),
      sueldos: total('sueldos'),
      totalEgresos: total('totalEgresos'),
      ganancia: total('ganancia'),
      porCobrar: total('porCobrar'),
    },
  };
}
