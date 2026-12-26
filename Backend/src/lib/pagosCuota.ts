import type { Alumno, PagoCuota } from '@prisma/client';
import { prisma } from './prisma.js';
import { obtenerConfiguracionGeneral, type ConfiguracionAnualConMeses } from './configuracion.js';
import { VALORES_MES, type Mes } from '../constants/mes.constants.js';
import { ESTADOS_PAGO_CUOTA, type EstadoPagoCuota } from '../constants/estadoPagoCuota.constants.js';
import { TIPOS_CUOTA } from '../constants/tipoCuota.constants.js';
import { calcularPrecioClaseVigente } from './clasesSueltas.js';

// Lógica de la hoja "Pagos" del Excel (tblPagos).

type AlumnoParaCuota = Pick<Alumno, 'id' | 'activo' | 'esFamiliar' | 'anioIngreso' | 'mesIngreso'>;

// Tarifa de la cuota: la del alumno, y una copia en cada fila de PagoCuota (así un cambio rige del
// mes actual en adelante y los meses pasados sin pagar conservan la que tenían).
export type TarifaCuota = Pick<Alumno, 'tipoCuota' | 'becaMonto' | 'becaPorcentaje'>;
export const tarifaDe = ({ tipoCuota, becaMonto, becaPorcentaje }: TarifaCuota): TarifaCuota => ({ tipoCuota, becaMonto, becaPorcentaje });

export const indiceMes = (mes: string) => VALORES_MES.indexOf(mes as Mes);

// < 0 si (anio1, mes1) es anterior a (anio2, mes2), 0 si es el mismo período, > 0 si es posterior.
function compararPeriodo(anio1: number, mes1: string, anio2: number, mes2: string) {
  return anio1 !== anio2 ? anio1 - anio2 : indiceMes(mes1) - indiceMes(mes2);
}

function periodoDeHoy() {
  const hoy = new Date();
  return { anio: hoy.getFullYear(), mes: VALORES_MES[hoy.getMonth()] };
}

export function esPeriodoAnterior(anio: number, mes: string) {
  const hoy = periodoDeHoy();
  return compararPeriodo(anio, mes, hoy.anio, hoy.mes) < 0;
}

// Columna "Activo ese mes" (al calcularla por primera vez o al cambiar el alumno):
// - "No vino" fuerza No.
// - Antes del mes en que empezó: No.
// - Meses ya pasados: Sí (el Excel no mira "Activo" para meses anteriores sin valor previo).
// - Mes actual y futuros: lo que diga Alumno.activo.
export function calcularActivoEseMes(alumno: AlumnoParaCuota, anio: number, mes: string, noVino: boolean): boolean {
  if (noVino) return false;
  if (compararPeriodo(anio, mes, alumno.anioIngreso, alumno.mesIngreso) < 0) return false;
  if (esPeriodoAnterior(anio, mes)) return true;
  return alumno.activo;
}

// Columna "Estado": Pagó → Inactivo (no vino / no activo ese mes) → Por vencer (el mes todavía
// no empezó) → Debe. El mes en curso ya cuenta como "Debe", igual que en el Excel.
export function calcularEstadoPagoCuota(
  cuota: Pick<PagoCuota, 'pago' | 'noVino' | 'activoEseMes' | 'anio' | 'mes'> & { tipoCuota?: string },
): EstadoPagoCuota {
  if (cuota.pago) return ESTADOS_PAGO_CUOTA.PAGO;
  if (cuota.noVino || !cuota.activoEseMes) return ESTADOS_PAGO_CUOTA.INACTIVO;
  // Alumno exento: viene y está activo, pero no tiene cuota para cobrar (ni deuda).
  if (cuota.tipoCuota === TIPOS_CUOTA.EXENTA) return ESTADOS_PAGO_CUOTA.EXENTO;
  const primerDiaDelMes = new Date(cuota.anio, indiceMes(cuota.mes), 1);
  return primerDiaDelMes > new Date() ? ESTADOS_PAGO_CUOTA.POR_VENCER : ESTADOS_PAGO_CUOTA.DEBE;
}

// Columna "Cuota": cuota del mes en Configuración, menos el descuento familiar si corresponde.
// Tarifa especial (decisión del usuario): Exenta = 0; Becada = monto fijo o porcentaje de descuento
// sobre la cuota del mes, y la beca reemplaza al descuento familiar (no se acumulan).
export function calcularCuotaVigente(
  configuracion: ConfiguracionAnualConMeses,
  mes: string,
  esFamiliar: boolean,
  tarifa: Partial<TarifaCuota> = {},
) {
  const cuotaDelMes = configuracion.cuotasMensuales.find((c) => c.mes === mes)?.cuotaMensual ?? 0;
  if (tarifa.tipoCuota === TIPOS_CUOTA.EXENTA) return 0;
  if (tarifa.tipoCuota === TIPOS_CUOTA.BECADA) {
    if (tarifa.becaMonto != null) return tarifa.becaMonto;
    return cuotaDelMes * (1 - (tarifa.becaPorcentaje ?? 0));
  }
  return cuotaDelMes * (1 - (esFamiliar ? configuracion.descuentoFamiliar : 0));
}

// Una cuota como la devuelve la API (hoja Cuotas, Cobrar y ficha del alumno), con sus columnas calculadas.
export function aRespuestaCuota<T extends PagoCuota & { alumno: Pick<Alumno, 'esFamiliar'> }>(
  cuota: T,
  configuracion: ConfiguracionAnualConMeses,
) {
  const precioClase = calcularPrecioClaseVigente(configuracion, cuota.mes);
  // Pagada: monto congelado al pagar. Sin pagar: sigue a la Configuración y al descuento actuales.
  const montoCuota = cuota.pago ? cuota.cuota : calcularCuotaVigente(configuracion, cuota.mes, cuota.alumno.esFamiliar, cuota);
  return {
    ...cuota,
    precioClase, // para calcular el pago por clases en pantalla
    cuota: montoCuota,
    cobrado: cuota.pago ? montoCuota : 0,
    fechaPago: cuota.fechaPago ? cuota.fechaPago.toISOString().slice(0, 10) : null,
    estado: calcularEstadoPagoCuota(cuota),
  };
}

// Columna "Desde" de Alumnos: el mes siguiente al último mes (hasta el actual) en que no estuvo
// activo, con tope en el mes actual. Vacío si el alumno no está activo.
export function calcularDesde(
  alumno: Pick<Alumno, 'activo'>,
  cuotasDelAnio: Pick<PagoCuota, 'mes' | 'activoEseMes'>[],
  anio: number,
): Mes | null {
  if (!alumno.activo) return null;
  const hoy = periodoDeHoy();
  const indiceTope = anio < hoy.anio ? 11 : anio > hoy.anio ? 0 : indiceMes(hoy.mes);
  const ultimoInactivo = Math.max(
    -1,
    ...cuotasDelAnio.filter((c) => !c.activoEseMes && indiceMes(c.mes) <= indiceTope).map((c) => indiceMes(c.mes)),
  );
  return VALORES_MES[Math.min(ultimoInactivo + 1, indiceTope)];
}

// Igual que la hoja Pagos: cada alumno tiene sus 12 meses cargados. Crea las filas de los
// alumnos que todavía no las tienen en ese año (los que empiezan después de ese año no).
export async function generarCuotasDelAnio(anio: number, alumnoIds?: string[]) {
  const alumnos = await prisma.alumno.findMany({
    where: {
      anioIngreso: { lte: anio },
      pagosCuota: { none: { anio } },
      ...(alumnoIds ? { id: { in: alumnoIds } } : {}),
    },
  });
  if (alumnos.length === 0) return;

  await prisma.pagoCuota.createMany({
    data: alumnos.flatMap((alumno) =>
      VALORES_MES.map((mes) => ({
        alumnoId: alumno.id,
        anio,
        mes,
        activoEseMes: calcularActivoEseMes(alumno, anio, mes, false),
        ...tarifaDe(alumno),
      })),
    ),
    skipDuplicates: true,
  });
}

// Antes de mostrar un año: completa las cuotas que falten, pero solo si es la temporada activa. Mirar otro
// año no crea nada (antes cada año que se escribía en el filtro dejaba 12 cuotas por alumno en la base).
export async function completarCuotasSiEsElAnioActivo(anio: number) {
  const { anioActivo } = await obtenerConfiguracionGeneral();
  if (anio === anioActivo) await generarCuotasDelAnio(anio);
}

// Al editar un alumno (activo, mes/año de ingreso), se recalcula "Activo ese mes" del mes actual
// en adelante. Los meses ya pasados quedan congelados, como en el Excel.
export async function sincronizarActivoEseMes(alumno: AlumnoParaCuota) {
  const hoy = periodoDeHoy();
  const cuotas = await prisma.pagoCuota.findMany({ where: { alumnoId: alumno.id, anio: { gte: hoy.anio } } });

  const cambios = cuotas
    .filter((c) => !esPeriodoAnterior(c.anio, c.mes))
    .map((c) => ({ id: c.id, activoEseMes: calcularActivoEseMes(alumno, c.anio, c.mes, c.noVino), anterior: c.activoEseMes }))
    .filter((c) => c.activoEseMes !== c.anterior);

  await prisma.$transaction(
    cambios.map((c) => prisma.pagoCuota.update({ where: { id: c.id }, data: { activoEseMes: c.activoEseMes } })),
  );
}

// Al cambiar la tarifa del alumno, las cuotas SIN PAGAR del mes actual en adelante pasan a la tarifa
// nueva. Los meses ya pasados y las cuotas pagadas quedan como estaban.
export async function sincronizarTarifaCuotas(alumno: Pick<Alumno, 'id'> & TarifaCuota) {
  const hoy = periodoDeHoy();
  const cuotas = await prisma.pagoCuota.findMany({ where: { alumnoId: alumno.id, pago: false, anio: { gte: hoy.anio } } });
  const tarifa = tarifaDe(alumno);
  const ids = cuotas
    .filter((c) => !esPeriodoAnterior(c.anio, c.mes))
    .filter((c) => c.tipoCuota !== tarifa.tipoCuota || c.becaMonto !== tarifa.becaMonto || c.becaPorcentaje !== tarifa.becaPorcentaje)
    .map((c) => c.id);
  if (ids.length > 0) await prisma.pagoCuota.updateMany({ where: { id: { in: ids } }, data: tarifa });
}
