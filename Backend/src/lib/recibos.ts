// Comprobante de pago (decisión del usuario 2026-12-26): recibo interno numerado para cada pago nuevo, en efectivo o
// por transferencia. No es una factura. Un recibo no se edita: si el pago se corrige o se deshace, se anula y, si
// corresponde, se hace otro. Los pagos anteriores a esta función no tienen recibo.
import type { Prisma } from '@prisma/client';
import { TIPOS_VINCULO_PORTAL } from '../constants/tipoVinculoPortal.constants.js';
import { correoConfigurado, correoDeRecibo, enviarCorreo } from './correo.js';
import { esDemo } from './entorno.js';
import { firmarEnlacePortal, USOS_ENLACE } from './jwt.js';
import { prisma } from './prisma.js';
import { armarEnlace, urlPublica } from './recuperacion.js';

type Tx = Prisma.TransactionClient;
type ItemNuevo = { concepto: string; movimientoId: string; detalle: string; monto: number };

const CANDADO = 7314001; // número propio para el candado: los recibos se numeran de a uno
const FORMATO_DIA = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' });
const hoyArgentina = () => new Date(FORMATO_DIA.format(new Date()));
const dia = (fecha: Date | null) => fecha?.toISOString().slice(0, 10) ?? null;

export const numeroDeRecibo = (numero: number) => String(numero).padStart(6, '0');

export async function emitirRecibo(tx: Tx, datos: { alumnoId: string; fecha: Date | null; medioDePago: string | null; emitidoPor: string | null; items: ItemNuevo[] }) {
  const { alumnoId, fecha, medioDePago, emitidoPor, items } = datos;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${CANDADO})`;
  const { nombreCompleto } = await tx.alumno.findUniqueOrThrow({ where: { id: alumnoId }, select: { nombreCompleto: true } });
  const { _max } = await tx.recibo.aggregate({ _max: { numero: true } });
  return tx.recibo.create({
    data: {
      numero: (_max.numero ?? 0) + 1,
      alumnoId,
      nombreAlumno: nombreCompleto,
      fecha: new Date(dia(fecha ?? hoyArgentina())!),
      medioDePago,
      emitidoPor,
      total: items.reduce((total, i) => total + i.monto, 0),
      items: { create: items.map(({ concepto, movimientoId, detalle, monto }) => ({ concepto, movimientoId, detalle, monto })) },
    },
  });
}

// Cómo está el pago de una cuota, clase o inscripción. `fecha` y `medio` en null = no se guardan para ese concepto.
export interface EstadoDePago {
  alumnoId: string;
  detalle: string;
  pagado: number;
  completo: boolean; // false = pago parcial de un torneo
  fecha: Date | null;
  medio: string | null;
}

// Se llama en la misma transacción que cambia el pago, con el antes y el después (null = no existe).
export async function actualizarRecibos(
  tx: Tx,
  movimiento: { concepto: 'Cuota' | 'Clase' | 'Torneo'; id: string },
  antes: EstadoDePago | null,
  despues: EstadoDePago | null,
  usuario: string | null,
) {
  const pagadoAntes = antes?.pagado ?? 0;
  const pagado = despues?.pagado ?? 0;
  const mismosDatos =
    !antes || !despues || (antes.alumnoId === despues.alumnoId && antes.detalle === despues.detalle && antes.medio === despues.medio && dia(antes.fecha) === dia(despues.fecha));
  const emitir = (monto: number, fecha: Date | null, medioDePago: string | null) => {
    if (!despues || monto <= 0) return null;
    const aclaracion = !despues.completo ? ' (pago parcial)' : monto < pagado ? ' (saldo)' : '';
    return emitirRecibo(tx, {
      alumnoId: despues.alumnoId,
      fecha,
      medioDePago,
      emitidoPor: usuario,
      items: [{ concepto: movimiento.concepto, movimientoId: movimiento.id, detalle: despues.detalle + aclaracion, monto }],
    });
  };

  // Pago nuevo: primera vez, o una entrega más de un torneo.
  const mismoDestino = !antes || !despues || (antes.alumnoId === despues.alumnoId && antes.detalle === despues.detalle);
  if (pagado > pagadoAntes && mismoDestino && (pagadoAntes === 0 || movimiento.concepto === 'Torneo')) {
    await emitir(pagado - pagadoAntes, despues!.fecha, despues!.medio);
    return;
  }
  if (pagado === pagadoAntes && (pagado === 0 || mismosDatos)) return;

  // Corrección: se anulan los recibos de este pago y se hace uno nuevo por lo que esos recibos cubrían.
  const vigentes = await tx.recibo.findMany({
    where: { anuladoEn: null, items: { some: { movimientoId: movimiento.id } } },
    include: { items: true },
    orderBy: { numero: 'asc' },
  });
  if (vigentes.length === 0) return;
  await tx.recibo.updateMany({ where: { id: { in: vigentes.map((r) => r.id) } }, data: { anuladoEn: new Date() } });
  for (const { items, alumnoId, fecha, medioDePago, emitidoPor } of vigentes) {
    // Un recibo de transferencia puede cubrir varias cosas: las que siguen pagas pasan a uno nuevo.
    const otros = items.filter((i) => i.movimientoId !== movimiento.id);
    if (otros.length > 0 && alumnoId) await emitirRecibo(tx, { alumnoId, fecha, medioDePago, emitidoPor, items: otros });
  }
  const cubierto = vigentes.flatMap((r) => r.items).reduce((total, i) => (i.movimientoId === movimiento.id ? total + i.monto : total), 0);
  const ultimo = vigentes.at(-1)!;
  await emitir(pagado - (pagadoAntes - cubierto), despues?.fecha ?? ultimo.fecha, despues?.medio ?? ultimo.medioDePago);
}

// Todos los recibos de un alumno, de más nuevo a más viejo. El portal ve solo los vigentes; el club, también los anulados.
export async function recibosDelAlumno(alumnoId: string, conAnulados = false) {
  const recibos = await prisma.recibo.findMany({
    where: { alumnoId, ...(conAnulados ? {} : { anuladoEn: null }) },
    include: { items: { select: { detalle: true } } },
    orderBy: { numero: 'desc' },
  });
  return recibos.map((r) => ({
    id: r.id,
    numero: numeroDeRecibo(r.numero),
    fecha: dia(r.fecha)!,
    total: r.total,
    medioDePago: r.medioDePago,
    detalle: r.items.map((i) => i.detalle),
    anulado: r.anuladoEn !== null,
  }));
}

// ---- Envío por mail ----

const MINUTOS_DE_ESPERA = 5; // margen para deshacer un pago cargado por error antes de que salga el correo
const DIAS_PARA_ENVIAR = 3;
const INTENTOS_MAXIMOS = 3;
const POR_TANDA = 40;

let enviando = false;

// A quién: los mismos que reciben los recordatorios (email confirmado, sin baja; si hay tutor, solo al tutor).
export async function enviarRecibosPendientes(ahora = new Date()): Promise<number> {
  if (enviando || esDemo() || !correoConfigurado()) return 0;
  enviando = true;
  let enviados = 0;
  try {
    const recibos = await prisma.recibo.findMany({
      where: {
        anuladoEn: null,
        enviadoEn: null,
        intentos: { lt: INTENTOS_MAXIMOS },
        emitidoEn: { lt: new Date(ahora.getTime() - MINUTOS_DE_ESPERA * 60_000), gt: new Date(ahora.getTime() - DIAS_PARA_ENVIAR * 86_400_000) },
        alumno: { vinculosPortal: { some: { cuenta: { emailVerificadoEn: { not: null }, recibeRecordatorios: true } } } },
      },
      include: { items: true, alumno: { include: { vinculosPortal: { include: { cuenta: true } } } } },
      orderBy: { numero: 'asc' },
      take: POR_TANDA,
    });
    for (const recibo of recibos) {
      const vinculos = recibo.alumno!.vinculosPortal;
      const tutores = vinculos.filter((v) => v.tipo === TIPOS_VINCULO_PORTAL.TUTOR);
      const cuentas = (tutores.length > 0 ? tutores : vinculos).map((v) => v.cuenta).filter((c) => c.emailVerificadoEn && c.recibeRecordatorios);
      if (cuentas.length === 0) continue;
      // Se anota antes de mandar, de forma atómica: dos servidores a la vez no lo mandan dos veces.
      const { count } = await prisma.recibo.updateMany({
        where: { id: recibo.id, enviadoEn: null, anuladoEn: null, intentos: recibo.intentos },
        data: { enviadoEn: ahora, intentos: { increment: 1 } },
      });
      if (count !== 1) continue;
      let algunoSalio = false;
      for (const cuenta of cuentas) {
        try {
          await enviarCorreo({
            para: cuenta.email,
            ...correoDeRecibo({
              nombre: cuenta.nombre,
              alumno: recibo.nombreAlumno,
              numero: numeroDeRecibo(recibo.numero),
              fecha: dia(recibo.fecha)!.split('-').reverse().join('/'),
              medioDePago: recibo.medioDePago,
              items: recibo.items,
              total: recibo.total,
              enlacePortal: urlPublica('/portal'),
              enlaceBaja: armarEnlace('/portal/baja-recordatorios', firmarEnlacePortal(USOS_ENLACE.BAJA, cuenta.id, cuenta.email)),
            }),
          });
          algunoSalio = true;
          enviados++;
        } catch (error) {
          console.error('Comprobante de pago:', error instanceof Error ? error.message : error);
        }
      }
      if (!algunoSalio) await prisma.recibo.updateMany({ where: { id: recibo.id }, data: { enviadoEn: null } });
    }
    return enviados;
  } finally {
    enviando = false;
  }
}
