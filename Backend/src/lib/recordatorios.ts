// Recordatorios de pago por mail a las cuentas del portal (decisión del usuario 2026-12-26): el día 5 a quien
// tenga algo pendiente y el 15 a quien siga debiendo. Incluyen cuotas, clases y torneos, y el alias.
import { TIPOS_VINCULO_PORTAL } from '../constants/tipoVinculoPortal.constants.js';
import { ACCIONES_AUDITORIA } from './auditoria.js';
import { movimientosEnRevision } from './avisosTransferencia.js';
import { obtenerConfiguracionGeneral } from './configuracion.js';
import { correoConfigurado, correoDeRecordatorio, enviarCorreo } from './correo.js';
import { obtenerDetalleAlumno } from './detalleAlumno.js';
import { esDemo } from './entorno.js';
import { firmarEnlacePortal, USOS_ENLACE } from './jwt.js';
import { prisma } from './prisma.js';
import { armarEnlace, urlPublica } from './recuperacion.js';

const TANDAS = [5, 15];
// El servidor gratis puede estar dormido ese día: la tanda sale con la primera visita, hasta 4 días después.
const DIAS_PARA_ENVIAR = 5;
const HORA_DESDE = 9;
const HORA_HASTA = 21;
const INTENTOS_MAXIMOS = 3;
const MAXIMO_POR_DIA = 250; // Brevo gratis permite 300: queda margen para "Olvidé mi contraseña"
const UN_DIA_MS = 24 * 60 * 60 * 1000;

const FORMATO_ARGENTINA = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Argentina/Buenos_Aires',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  hourCycle: 'h23',
});

// Tanda que corresponde mandar en este momento (hora argentina), o null.
export function tandaVigente(ahora: Date) {
  const p = Object.fromEntries(FORMATO_ARGENTINA.formatToParts(ahora).map(({ type, value }) => [type, Number(value)]));
  const tanda = TANDAS.find((dia) => p.day >= dia && p.day < dia + DIAS_PARA_ENVIAR);
  if (!tanda || p.hour < HORA_DESDE || p.hour >= HORA_HASTA) return null;
  return { anio: p.year, mes: p.month, tanda };
}

const RECIBEN = { emailVerificadoEn: { not: null }, recibeRecordatorios: true };

let enviando = false;

export async function enviarRecordatorios(ahora = new Date()): Promise<number> {
  const periodo = tandaVigente(ahora);
  if (!periodo || enviando || esDemo() || !correoConfigurado()) return 0;
  enviando = true;
  let enviados = 0;
  try {
    const { recordatoriosActivos, aliasTransferencia, cbuTransferencia, titularTransferencia } = await obtenerConfiguracionGeneral();
    if (!recordatoriosActivos) return 0;
    let cupo = MAXIMO_POR_DIA - (await prisma.recordatorioPortal.count({ where: { enviadoEn: { gt: new Date(ahora.getTime() - UN_DIA_MS) } } }));

    const cuentas = await prisma.cuentaPortal.findMany({
      where: { ...RECIBEN, recordatorios: { none: { ...periodo, OR: [{ enviadoEn: { not: null } }, { intentos: { gte: INTENTOS_MAXIMOS } }] } } },
      include: { vinculos: { include: { alumno: { include: { vinculosPortal: { select: { tipo: true } } } } } } },
      orderBy: { creadoEn: 'asc' },
    });
    for (const cuenta of cuentas) {
      if (cupo <= 0) break; // el resto sale mañana
      const alumnos = [];
      for (const { tipo, alumno } of cuenta.vinculos) {
        // Si el alumno tiene un tutor con cuenta, el recordatorio es solo para el tutor.
        if (tipo === TIPOS_VINCULO_PORTAL.ALUMNO && alumno.vinculosPortal.some((v) => v.tipo === TIPOS_VINCULO_PORTAL.TUTOR)) continue;
        // Lo que ya avisaron que transfirieron no se reclama mientras el club lo revisa.
        const enRevision = await movimientosEnRevision({ alumnoId: alumno.id });
        const pendientes = ((await obtenerDetalleAlumno(alumno))?.pendientes ?? []).filter((p) => !enRevision.has(p.id));
        if (pendientes.length > 0) alumnos.push({ nombreCompleto: alumno.nombreCompleto, pendientes });
      }
      if (alumnos.length === 0) continue;

      // Se anota el intento antes de mandar, de forma atómica: dos servidores a la vez no lo mandan dos veces.
      const clave = { cuentaId: cuenta.id, ...periodo };
      await prisma.recordatorioPortal.createMany({ data: clave, skipDuplicates: true });
      const registro = await prisma.recordatorioPortal.findUnique({ where: { cuentaId_anio_mes_tanda: clave } });
      if (!registro) continue;
      const { count } = await prisma.recordatorioPortal.updateMany({
        where: { id: registro.id, enviadoEn: null, intentos: registro.intentos },
        data: { intentos: { increment: 1 }, enviadoEn: ahora },
      });
      if (count !== 1 || registro.enviadoEn) continue;
      try {
        await enviarCorreo({
          para: cuenta.email,
          ...correoDeRecordatorio({
            nombre: cuenta.nombre,
            alumnos,
            transferencia: { alias: aliasTransferencia, cbu: cbuTransferencia, titular: titularTransferencia },
            enlacePortal: urlPublica('/portal'),
            enlaceBaja: armarEnlace('/portal/baja-recordatorios', firmarEnlacePortal(USOS_ENLACE.BAJA, cuenta.id, cuenta.email)),
          }),
        });
        enviados++;
        cupo--;
      } catch (error) {
        await prisma.recordatorioPortal.updateMany({ where: { id: registro.id }, data: { enviadoEn: null } });
        console.error('Recordatorio de pago:', error instanceof Error ? error.message : error);
      }
    }
    return enviados;
  } finally {
    enviando = false;
    if (enviados > 0) {
      await prisma.registroAuditoria.create({
        data: {
          nombreUsuario: 'Sistema',
          accion: ACCIONES_AUDITORIA.ENVIAR_RECORDATORIOS,
          seccion: 'Portal de alumnos',
          descripcion: `Se mandaron ${enviados} recordatorios de pago por mail (tanda del día ${periodo.tanda})`,
          metodo: 'AUTO',
          ruta: '',
          estado: 200,
        },
      });
    }
  }
}

// Para la tarjeta de Configuración.
export async function estadoDeRecordatorios(ahora = new Date()) {
  const [{ recordatoriosActivos }, total, reciben, sinConfirmar, ultimo] = await Promise.all([
    obtenerConfiguracionGeneral(),
    prisma.cuentaPortal.count(),
    prisma.cuentaPortal.count({ where: RECIBEN }),
    prisma.cuentaPortal.count({ where: { emailVerificadoEn: null } }),
    prisma.recordatorioPortal.findFirst({ where: { enviadoEn: { not: null } }, orderBy: { enviadoEn: 'desc' } }),
  ]);
  const ultimoEnvio = ultimo && {
    fecha: ultimo.enviadoEn,
    cantidad: await prisma.recordatorioPortal.count({ where: { anio: ultimo.anio, mes: ultimo.mes, tanda: ultimo.tanda, enviadoEn: { not: null } } }),
  };
  return { recordatoriosActivos, cuentas: { total, reciben, sinConfirmar, dadosDeBaja: total - reciben - sinConfirmar }, ultimoEnvio, saleAhora: tandaVigente(ahora) !== null };
}
