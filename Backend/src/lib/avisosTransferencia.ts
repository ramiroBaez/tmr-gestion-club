// "Ya transferí" (decisión del usuario 2026-12-26): la familia avisa desde el portal qué pagó, con el número de
// operación o una foto. La deuda no cambia hasta que Admin o Jefe lo confirman. Sin pagos parciales.
import type { Alumno, Prisma } from '@prisma/client';
import { ESTADOS_AVISO_TRANSFERENCIA } from '../constants/estadoAvisoTransferencia.constants.js';
import { ESTADOS_PAGO_CUOTA } from '../constants/estadoPagoCuota.constants.js';
import { FORMATO_PESOS } from '../constants/formato.constants.js';
import { MEDIOS_DE_PAGO } from '../constants/medioDePago.constants.js';
import { obtenerDetalleAlumno } from './detalleAlumno.js';
import { esDemo } from './entorno.js';
import { calcularEstadoPagoCuota } from './pagosCuota.js';
import { ErrorPortal } from './portal.js';
import { prisma } from './prisma.js';
import { emitirRecibo } from './recibos.js';

const { EN_REVISION, CONFIRMADO, RECHAZADO } = ESTADOS_AVISO_TRANSFERENCIA;
const UN_DIA_MS = 24 * 60 * 60 * 1000;
const DIAS_DE_FOTO = 90; // después de confirmar o rechazar
const DIAS_PARA_ATRAS = 90; // fecha más vieja que se acepta para una transferencia
const DIAS_VISIBLE_EL_RECHAZO = 30;
const MAXIMO_EN_REVISION = 10; // por cuenta
const MAXIMO_BYTES_FOTO = 700_000;
export const MAXIMO_BASE64_FOTO = Math.ceil(MAXIMO_BYTES_FOTO / 3) * 4;

const FORMATO_DIA = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' });
const diaArgentina = (fecha: Date) => FORMATO_DIA.format(fecha);
const describir = (aviso: { total: number; items: { detalle: string }[] }, alumno: string) =>
  `${FORMATO_PESOS.format(aviso.total)} de ${alumno} (${aviso.items.map((i) => i.detalle).join(', ')})`;

// Ids de cuotas, clases e inscripciones que alguien avisó como transferidas y el club todavía no revisó.
export async function movimientosEnRevision(filtro: Prisma.AvisoTransferenciaWhereInput = {}, tx: Prisma.TransactionClient = prisma) {
  const items = await tx.itemAvisoTransferencia.findMany({ where: { aviso: { ...filtro, estado: EN_REVISION } }, select: { movimientoId: true } });
  return new Set(items.map((i) => i.movimientoId));
}

// Solo JPEG (la página convierte la foto antes de mandarla): se mira el contenido, no lo que diga el pedido.
function leerFoto(base64: string) {
  const datos = Buffer.from(base64, 'base64');
  if (datos.length > MAXIMO_BYTES_FOTO) throw new ErrorPortal(400, 'La foto es demasiado pesada');
  if (datos.length < 4 || datos[0] !== 0xff || datos[1] !== 0xd8 || datos[2] !== 0xff) throw new ErrorPortal(400, 'La foto no se pudo leer. Probá con una captura de pantalla.');
  return new Uint8Array(datos);
}

// ---- Portal ----

export async function crearAviso(
  alumno: Alumno,
  cuenta: { id: string; nombre: string },
  datos: { movimientos: string[]; fecha: string; numeroOperacion: string | null; foto?: string | null },
) {
  const { fecha, numeroOperacion } = datos;
  if (!numeroOperacion && !datos.foto) throw new ErrorPortal(400, 'Poné el número de operación o subí una foto del comprobante');
  if (datos.foto && esDemo()) throw new ErrorPortal(403, 'En la demo no se pueden subir fotos: poné un número de operación');
  const foto = datos.foto ? leerFoto(datos.foto) : null;
  if (fecha > diaArgentina(new Date())) throw new ErrorPortal(400, 'La fecha de la transferencia no puede ser futura');
  if (fecha < diaArgentina(new Date(Date.now() - DIAS_PARA_ATRAS * UN_DIA_MS))) throw new ErrorPortal(400, 'Esa fecha es muy vieja. Hablá con el club.');

  // Los montos salen de la deuda que calcula el sistema, nunca de lo que mande el navegador.
  const detalle = await obtenerDetalleAlumno(alumno);
  const pendientes = new Map((detalle?.pendientes ?? []).map((p) => [p.id, p]));
  const elegidos = [...new Set(datos.movimientos)].map((id) => {
    const pendiente = pendientes.get(id);
    if (!pendiente) throw new ErrorPortal(409, 'Algo de lo que elegiste ya no figura como pendiente. Recargá la página.');
    return pendiente;
  });
  const inscripciones = await prisma.inscripcion.findMany({ where: { id: { in: elegidos.map((p) => p.id) } }, select: { id: true, pagoParcial: true } });
  const pagadoAntes = new Map(inscripciones.map((i) => [i.id, i.pagoParcial ?? 0]));

  const aviso = await prisma.$transaction(async (tx) => {
    // Bloquea al alumno: dos avisos simultáneos (la madre y el padre) no incluyen lo mismo.
    await tx.$queryRaw`SELECT id FROM "Alumno" WHERE id = ${alumno.id} FOR UPDATE`;
    const enRevision = await movimientosEnRevision({ alumnoId: alumno.id }, tx);
    if (elegidos.some((p) => enRevision.has(p.id))) throw new ErrorPortal(409, 'Ya hay un aviso en revisión por algo de lo que elegiste. Recargá la página.');
    if ((await tx.avisoTransferencia.count({ where: { cuentaId: cuenta.id, estado: EN_REVISION } })) >= MAXIMO_EN_REVISION) {
      throw new ErrorPortal(409, 'Tenés muchos avisos en revisión. Esperá a que el club los confirme.');
    }
    return tx.avisoTransferencia.create({
      data: {
        alumnoId: alumno.id,
        cuentaId: cuenta.id,
        nombreCuenta: cuenta.nombre,
        fecha: new Date(fecha),
        numeroOperacion,
        total: elegidos.reduce((total, p) => total + p.monto, 0),
        items: {
          create: elegidos.map((p) => ({ concepto: p.concepto, movimientoId: p.id, detalle: p.detalle, monto: p.monto, pagadoAntes: pagadoAntes.get(p.id) ?? 0 })),
        },
        ...(foto ? { foto: { create: { datos: foto } } } : {}),
      },
      include: { items: true },
    });
  });
  return { id: aviso.id, descripcion: `Avisó una transferencia de ${describir(aviso, alumno.nombreCompleto)}` };
}

// La familia se equivocó: se puede retirar mientras el club no lo haya resuelto.
export async function retirarAviso(id: string, cuentaId: string) {
  const aviso = await prisma.avisoTransferencia.findFirst({ where: { id, cuentaId }, include: { items: true, alumno: true } });
  if (!aviso) throw new ErrorPortal(404, 'Aviso no encontrado');
  const { count } = await prisma.avisoTransferencia.deleteMany({ where: { id, cuentaId, estado: EN_REVISION } });
  if (count !== 1) throw new ErrorPortal(409, 'El club ya revisó este aviso. Recargá la página.');
  return `Retiró el aviso de transferencia de ${describir(aviso, aviso.alumno.nombreCompleto)}`;
}

// Los que están en revisión y los rechazados hace poco por algo que se sigue debiendo y no se volvió a avisar.
export async function avisosParaPortal(alumnoId: string, cuentaId: string, pendientes: string[]) {
  const avisos = await prisma.avisoTransferencia.findMany({
    where: { alumnoId, OR: [{ estado: EN_REVISION }, { estado: RECHAZADO, resueltoEn: { gt: new Date(Date.now() - DIAS_VISIBLE_EL_RECHAZO * UN_DIA_MS) } }] },
    include: { items: true },
    orderBy: { creadoEn: 'desc' },
  });
  const debe = new Set(pendientes);
  const yaMostrados = new Set<string>();
  return avisos
    .filter((a) => {
      const vigente = a.estado === EN_REVISION || a.items.some((i) => debe.has(i.movimientoId) && !yaMostrados.has(i.movimientoId));
      a.items.forEach((i) => yaMostrados.add(i.movimientoId));
      return vigente;
    })
    .map((a) => ({
      id: a.id,
      estado: a.estado,
      fecha: a.fecha.toISOString().slice(0, 10),
      total: a.total,
      detalle: a.items.map((i) => i.detalle),
      motivoRechazo: a.motivoRechazo,
      puedeRetirar: a.estado === EN_REVISION && a.cuentaId === cuentaId,
    }));
}

// ---- Club (Admin y Jefe) ----

export async function listarAvisosEnRevision() {
  const avisos = await prisma.avisoTransferencia.findMany({
    where: { estado: EN_REVISION },
    include: { items: true, alumno: { select: { id: true, nombreCompleto: true } }, foto: { select: { avisoId: true } } },
    orderBy: { creadoEn: 'asc' },
  });
  // El mismo número en otro aviso puede ser un hermano (una transferencia por los dos) o un comprobante repetido.
  const numeros = avisos.map((a) => a.numeroOperacion).filter((n): n is string => n !== null);
  const otros = await prisma.avisoTransferencia.findMany({
    where: { numeroOperacion: { in: numeros }, estado: { not: RECHAZADO } },
    select: { id: true, numeroOperacion: true, estado: true, alumno: { select: { nombreCompleto: true } } },
  });
  return avisos.map(({ cuentaId: _cuenta, foto, items, ...a }) => ({
    ...a,
    fecha: a.fecha.toISOString().slice(0, 10),
    items: items.map(({ id, detalle, monto }) => ({ id, detalle, monto })),
    tieneFoto: foto !== null,
    mismoNumero: a.numeroOperacion
      ? otros.filter((o) => o.numeroOperacion === a.numeroOperacion && o.id !== a.id).map((o) => ({ alumno: o.alumno.nombreCompleto, estado: o.estado }))
      : [],
  }));
}

// Marca como pagado cada concepto por el monto avisado (si la cuota aumentó después, vale lo que se transfirió).
// Todo o nada: si algo ya no se debe, no se toca nada y se explica qué.
export async function confirmarAviso(id: string, usuario: string | null) {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.avisoTransferencia.updateMany({
      where: { id, estado: EN_REVISION },
      data: { estado: CONFIRMADO, resueltoPor: usuario, resueltoEn: new Date() },
    });
    if (count !== 1) throw new ErrorPortal(409, 'Este aviso ya no está en revisión. Recargá la página.');
    const aviso = await tx.avisoTransferencia.findUniqueOrThrow({ where: { id }, include: { items: true, alumno: true } });
    const { alumnoId, fecha: fechaPago } = aviso;

    for (const { concepto, movimientoId, detalle, monto, pagadoAntes } of aviso.items) {
      const propio = { id: movimientoId, alumnoId };
      let registrados = 0;
      if (concepto === 'Cuota') {
        const cuota = await tx.pagoCuota.findFirst({ where: propio });
        if (cuota && calcularEstadoPagoCuota(cuota) === ESTADOS_PAGO_CUOTA.DEBE) {
          ({ count: registrados } = await tx.pagoCuota.updateMany({
            where: { ...propio, pago: false, noVino: false },
            data: { pago: true, fechaPago, medioDePago: MEDIOS_DE_PAGO.TRANSFERENCIA, cuota: monto, cobrado: monto, clasesPagadas: null },
          }));
        }
      } else if (concepto === 'Clase') {
        ({ count: registrados } = await tx.claseSuelta.updateMany({
          where: { ...propio, pago: false },
          data: { pago: true, medioDePago: MEDIOS_DE_PAGO.TRANSFERENCIA, precioPorClase: monto, cobrado: monto },
        }));
      } else {
        // Torneo: lo que ya estaba pago tiene que ser lo mismo que al avisar; si no, el saldo es otro.
        ({ count: registrados } = await tx.inscripcion.updateMany({
          where: { ...propio, pagoTotal: false, ...(pagadoAntes > 0 ? { pagoParcial: pagadoAntes } : { OR: [{ pagoParcial: null }, { pagoParcial: 0 }] }) },
          data: { pagoTotal: true, pagoParcial: null, montoAPagar: pagadoAntes + monto, fechaPago },
        }));
      }
      if (registrados !== 1) {
        throw new ErrorPortal(409, `"${detalle}" ya no figura como pendiente o cambió desde el aviso. No se registró nada: revisá la ficha y, si corresponde, rechazá el aviso.`);
      }
    }
    await emitirRecibo(tx, { alumnoId, fecha: fechaPago, medioDePago: MEDIOS_DE_PAGO.TRANSFERENCIA, emitidoPor: usuario, items: aviso.items });
    return `Confirmó la transferencia de ${describir(aviso, aviso.alumno.nombreCompleto)}`;
  });
}

export async function rechazarAviso(id: string, usuario: string | null, motivo: string) {
  const { count } = await prisma.avisoTransferencia.updateMany({
    where: { id, estado: EN_REVISION },
    data: { estado: RECHAZADO, motivoRechazo: motivo, resueltoPor: usuario, resueltoEn: new Date() },
  });
  if (count !== 1) throw new ErrorPortal(409, 'Este aviso ya no está en revisión. Recargá la página.');
  const aviso = await prisma.avisoTransferencia.findUniqueOrThrow({ where: { id }, include: { items: true, alumno: true } });
  return `Rechazó la transferencia de ${describir(aviso, aviso.alumno.nombreCompleto)}: ${motivo}`;
}

export const borrarFotosVencidas = (ahora = new Date()) =>
  prisma.fotoTransferencia.deleteMany({ where: { aviso: { resueltoEn: { lt: new Date(ahora.getTime() - DIAS_DE_FOTO * UN_DIA_MS) } } } });
