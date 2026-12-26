// Efectivo que recibió cada persona en un mes (pedido del usuario 2026-12-26): sirve para calcular cuánto pagarle al
// ayudante. Cuenta por la fecha en que se pagó, no por el mes de la cuota: una cuota de noviembre pagada en
// diciembre es plata recibida en diciembre. Por eso puede diferir del "Efectivo" del Panel, que va por mes de la cuota.
import { MEDIOS_DE_PAGO } from '../constants/medioDePago.constants.js';
import { VALORES_MES, type Mes } from '../constants/mes.constants.js';
import { VALORES_RECIBIDO_POR } from '../constants/recibidoPor.constants.js';
import { prisma } from './prisma.js';

export const ERROR_FALTA_QUIEN_RECIBIO = 'Elegí quién recibió el efectivo';

type Pago = { pago: boolean; medioDePago?: string | null; recibidoPor?: string | null };

// Es obligatorio en efectivo. Excepción: los pagos anteriores que no lo tienen se pueden seguir editando.
export function faltaQuienRecibio(datos: Pago, existente?: Pago) {
  if (!datos.pago || datos.medioDePago !== MEDIOS_DE_PAGO.EFECTIVO || datos.recibidoPor) return false;
  return !(existente?.pago && existente.medioDePago === MEDIOS_DE_PAGO.EFECTIVO && !existente.recibidoPor);
}

export async function calcularEfectivoRecibido(anio: number, mes: Mes) {
  const indice = VALORES_MES.indexOf(mes);
  const fecha = { gte: new Date(Date.UTC(anio, indice, 1)), lt: new Date(Date.UTC(anio, indice + 1, 1)) };
  const enEfectivo = { pago: true, medioDePago: MEDIOS_DE_PAGO.EFECTIVO };
  const alumno = { select: { nombreCompleto: true } };
  const [cuotas, clases] = await Promise.all([
    prisma.pagoCuota.findMany({ where: { ...enEfectivo, fechaPago: fecha }, include: { alumno } }),
    // De una clase suelta no se guarda cuándo se pagó: cuenta el día de la clase.
    prisma.claseSuelta.findMany({ where: { ...enEfectivo, fecha }, include: { alumno } }),
  ]);
  const cobros = [
    ...cuotas.map((c) => ({ id: c.id, recibidoPor: c.recibidoPor, alumno: c.alumno.nombreCompleto, detalle: `Cuota de ${c.mes} ${c.anio}`, fecha: c.fechaPago!, monto: c.cobrado })),
    ...clases.map((c) => ({ id: c.id, recibidoPor: c.recibidoPor, alumno: c.alumno.nombreCompleto, detalle: 'Clase suelta', fecha: c.fecha, monto: c.cobrado })),
  ]
    .map((c) => ({ ...c, fecha: c.fecha.toISOString().slice(0, 10) }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.alumno.localeCompare(b.alumno, 'es'));

  // `nombre` null = sin anotar (pagos anteriores a que se pidiera).
  const personas = [...VALORES_RECIBIDO_POR, null].map((nombre) => {
    const suyos = cobros.filter((c) => c.recibidoPor === nombre).map(({ recibidoPor: _, ...cobro }) => cobro);
    return { nombre, total: suyos.reduce((total, c) => total + c.monto, 0), cobros: suyos };
  });
  return { anio, mes, personas };
}
