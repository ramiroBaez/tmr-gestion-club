// Portal de alumnos (decisión del usuario 2026-12-26): cuentas propias, por invitación, para ver lo que se debe.
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Prisma, type CuentaPortal } from '@prisma/client';
import { problemaConPassword } from '../constants/password.constants.js';
import { TIPOS_VINCULO_PORTAL, type TipoVinculoPortal } from '../constants/tipoVinculoPortal.constants.js';
import { correoDeConfirmacion, correoDeRecuperacion, enviarCorreo } from './correo.js';
import type { obtenerDetalleAlumno } from './detalleAlumno.js';
import { firmarEnlacePortal, USOS_ENLACE, verificarEnlacePortal } from './jwt.js';
import { prisma } from './prisma.js';
import { armarEnlace, ENLACE_INVALIDO, hashDeToken, MAXIMO_POR_HORA, MINUTOS_DE_VALIDEZ, UNA_HORA_MS } from './recuperacion.js';

export const DIAS_DE_INVITACION = 7;
const INVITACION_INVALIDA = 'La invitación no es válida, ya se usó o venció. Pedile una nueva al club.';

// Problema para mostrarle a la persona. Lanzarlo dentro de una transacción deshace todo.
export class ErrorPortal extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly passwordIncorrecta = false,
  ) {
    super(message);
  }
}

// ---- Invitaciones (las manejan Admin y Jefe) ----

// Devuelve el enlace: es la única vez que se conoce, en la base queda solo su hash.
export async function crearInvitacion(alumnoId: string, tipo: TipoVinculoPortal) {
  const token = randomBytes(32).toString('hex');
  const invitacion = await prisma.$transaction(async (tx) => {
    const filas = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Alumno" WHERE id = ${alumnoId} FOR UPDATE`;
    if (filas.length === 0) throw new ErrorPortal(404, 'Alumno no encontrado');
    if (tipo === TIPOS_VINCULO_PORTAL.ALUMNO && (await tx.vinculoPortal.count({ where: { alumnoId, tipo } })) > 0) {
      throw new ErrorPortal(409, 'El alumno ya tiene su cuenta. Si no puede entrar, que use "Olvidé mi contraseña" o quitale el acceso e invitalo de nuevo.');
    }
    // La cuenta del alumno es una sola: vale la última invitación. Los tutores pueden ser varios.
    if (tipo === TIPOS_VINCULO_PORTAL.ALUMNO) await tx.invitacionPortal.deleteMany({ where: { alumnoId, tipo, usadoEn: null } });
    return tx.invitacionPortal.create({
      data: { alumnoId, tipo, tokenHash: hashDeToken(token), venceEn: new Date(Date.now() + DIAS_DE_INVITACION * 24 * UNA_HORA_MS) },
    });
  });
  return { id: invitacion.id, tipo, venceEn: invitacion.venceEn, enlace: armarEnlace('/portal/invitacion', token) };
}

export async function buscarInvitacion(token: string) {
  const invitacion = await prisma.invitacionPortal.findUnique({ where: { tokenHash: hashDeToken(token) }, include: { alumno: true } });
  if (!invitacion || invitacion.usadoEn || invitacion.venceEn <= new Date()) throw new ErrorPortal(400, INVITACION_INVALIDA);
  return invitacion;
}

// Crea la cuenta y la vincula al alumno. Si el email ya tiene cuenta (un padre con otro hijo), se suma el
// alumno a esa cuenta, siempre que la contraseña sea la correcta.
export async function activarInvitacion(datos: { token: string; nombre?: string; email: string; password: string }): Promise<CuentaPortal> {
  const invitacion = await buscarInvitacion(datos.token);
  const { alumnoId, alumno } = invitacion;
  const tipo = invitacion.tipo as TipoVinculoPortal;
  const existente = await prisma.cuentaPortal.findUnique({ where: { email: datos.email } });
  const nombre = tipo === TIPOS_VINCULO_PORTAL.ALUMNO ? alumno.nombreCompleto : datos.nombre;

  let passwordHash = '';
  if (existente) {
    if (!(await bcrypt.compare(datos.password, existente.passwordHash))) {
      throw new ErrorPortal(400, 'Ese email ya tiene una cuenta. Escribí la contraseña de esa cuenta o usá otro email.', true);
    }
  } else {
    if (!nombre) throw new ErrorPortal(400, 'Escribí tu nombre');
    const problema = problemaConPassword(datos.password, '');
    if (problema) throw new ErrorPortal(400, problema);
    passwordHash = await bcrypt.hash(datos.password, 12);
  }

  try {
    return await prisma.$transaction(async (tx) => {
      // Bloquea al alumno: dos activaciones simultáneas no le crean dos cuentas propias.
      await tx.$queryRaw`SELECT id FROM "Alumno" WHERE id = ${alumnoId} FOR UPDATE`;
      const { count } = await tx.invitacionPortal.updateMany({
        where: { id: invitacion.id, usadoEn: null, venceEn: { gt: new Date() } },
        data: { usadoEn: new Date() },
      });
      if (count !== 1) throw new ErrorPortal(400, INVITACION_INVALIDA);

      if (existente) {
        // Bloquea la cuenta por si se está activando otra invitación con el mismo email.
        await tx.$queryRaw`SELECT id FROM "CuentaPortal" WHERE id = ${existente.id} FOR UPDATE`;
        const vinculos = await tx.vinculoPortal.findMany({ where: { cuentaId: existente.id } });
        if (vinculos.some((v) => v.alumnoId === alumnoId)) throw new ErrorPortal(409, 'Esa cuenta ya tiene acceso a este alumno. Ingresá con tu email.');
        if (tipo === TIPOS_VINCULO_PORTAL.ALUMNO && vinculos.some((v) => v.tipo === tipo)) {
          throw new ErrorPortal(409, 'Ese email ya es la cuenta de otro alumno. Cada alumno necesita su propio email.');
        }
      }
      if (tipo === TIPOS_VINCULO_PORTAL.ALUMNO && (await tx.vinculoPortal.count({ where: { alumnoId, tipo } })) > 0) {
        throw new ErrorPortal(409, 'Este alumno ya tiene su cuenta. Ingresá con tu email.');
      }
      const cuenta =
        existente ?? (await tx.cuentaPortal.create({ data: { nombre: nombre!, email: datos.email, passwordHash } }));
      await tx.vinculoPortal.create({ data: { cuentaId: cuenta.id, alumnoId, tipo } });
      return tx.cuentaPortal.update({ where: { id: cuenta.id }, data: { ultimoIngreso: new Date() } });
    });
  } catch (error) {
    // Dos altas simultáneas con el mismo email: la segunda choca con el índice único.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ErrorPortal(409, 'Ese email ya tiene una cuenta. Probá de nuevo con la contraseña de esa cuenta.');
    }
    throw error;
  }
}

// Una cuenta sin alumnos no ve nada: se borra, y el email queda libre para otra invitación.
export const borrarCuentasSinAlumnos = (tx: Prisma.TransactionClient = prisma) =>
  tx.cuentaPortal.deleteMany({ where: { vinculos: { none: {} } } });

// ---- Lo que ve cada cuenta ----

export async function datosDeCuenta(id: string) {
  const cuenta = await prisma.cuentaPortal.findUniqueOrThrow({
    where: { id },
    select: {
      id: true,
      nombre: true,
      email: true,
      emailVerificadoEn: true,
      recibeRecordatorios: true,
      vinculos: {
        select: {
          tipo: true,
          alumno: { select: { id: true, nombreCompleto: true, _count: { select: { vinculosPortal: { where: { tipo: TIPOS_VINCULO_PORTAL.TUTOR } } } } } },
        },
      },
    },
  });
  const { vinculos, emailVerificadoEn, ...resto } = cuenta;
  return {
    ...resto,
    emailConfirmado: emailVerificadoEn !== null,
    // Mismo criterio que lib/recordatorios.ts: si hay un tutor con cuenta, los recordatorios le llegan solo a él.
    recordatoriosAlTutor: vinculos.length > 0 && vinculos.every((v) => v.tipo === TIPOS_VINCULO_PORTAL.ALUMNO && v.alumno._count.vinculosPortal > 0),
    alumnos: vinculos
      .map((v) => ({ id: v.alumno.id, nombreCompleto: v.alumno.nombreCompleto, tipo: v.tipo }))
      // Primero uno mismo; después, los hijos por orden alfabético.
      .sort((a, b) => a.tipo.localeCompare(b.tipo) || a.nombreCompleto.localeCompare(b.nombreCompleto, 'es')),
  };
}

type Detalle = NonNullable<Awaited<ReturnType<typeof obtenerDetalleAlumno>>>;

// Lista cerrada de campos: lo que se agregue a la ficha del club (tarifa, beca, motivos, notas) no llega
// al portal salvo que se lo ponga acá a propósito.
export function detalleParaPortal(d: Detalle) {
  return {
    anio: d.anio,
    aniosDisponibles: d.aniosDisponibles,
    cuotas: d.cuotas.map((c) => ({
      id: c.id,
      anio: c.anio,
      mes: c.mes,
      pago: c.pago,
      fechaPago: c.fechaPago,
      medioDePago: c.medioDePago,
      clasesPagadas: c.clasesPagadas,
      cuota: c.cuota,
      estado: c.estado,
    })),
    clases: d.clases.map((c) => ({ id: c.id, fecha: c.fecha, total: c.total, cobrado: c.cobrado, medioDePago: c.medioDePago, estado: c.estado })),
    torneos: d.torneos.map((t) => ({
      id: t.id,
      nombre: t.nombre,
      fecha: t.fecha,
      categorias: t.categorias,
      montoAPagar: t.montoAPagar,
      pagado: t.pagado,
      saldo: t.saldo,
      estado: t.estado,
    })),
    pagadoEnElAnio: d.pagadoEnElAnio,
    pendientes: d.pendientes.map((p) => ({ id: p.id, concepto: p.concepto, detalle: p.detalle, fecha: p.fecha, monto: p.monto })),
    totalPendiente: d.pendientes.reduce((total, p) => total + p.monto, 0),
  };
}

// ---- Olvidé mi contraseña: mismas reglas que las cuentas del club (lib/recuperacion.ts) ----

export const anularEnlacesPortal = (cuentaId: string, tx: Prisma.TransactionClient = prisma) =>
  tx.recuperacionPortal.updateMany({ where: { cuentaId, usadoEn: null }, data: { usadoEn: new Date() } });

export async function solicitarRecuperacionPortal(email: string): Promise<void> {
  const cuenta = await prisma.cuentaPortal.findUnique({ where: { email } });
  if (!cuenta) return;
  const token = randomBytes(32).toString('hex');
  const ahora = Date.now();
  const creado = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "CuentaPortal" WHERE id = ${cuenta.id} FOR UPDATE`;
    await tx.recuperacionPortal.deleteMany({ where: { cuentaId: cuenta.id, creadoEn: { lt: new Date(ahora - 24 * UNA_HORA_MS) } } });
    const recientes = await tx.recuperacionPortal.count({ where: { cuentaId: cuenta.id, creadoEn: { gt: new Date(ahora - UNA_HORA_MS) } } });
    if (recientes >= MAXIMO_POR_HORA) return false;
    await anularEnlacesPortal(cuenta.id, tx);
    await tx.recuperacionPortal.create({
      data: { cuentaId: cuenta.id, tokenHash: hashDeToken(token), venceEn: new Date(ahora + MINUTOS_DE_VALIDEZ * 60_000) },
    });
    return true;
  });
  if (!creado) return;
  await enviarCorreo({
    para: email,
    ...correoDeRecuperacion({ nombre: cuenta.nombre, enlace: armarEnlace('/portal/restablecer-password', token), minutos: MINUTOS_DE_VALIDEZ }),
  });
}

export async function restablecerPasswordPortal(token: string, passwordNueva: string): Promise<CuentaPortal> {
  const registro = await prisma.recuperacionPortal.findUnique({ where: { tokenHash: hashDeToken(token) } });
  if (!registro || registro.usadoEn || registro.venceEn <= new Date()) throw new ErrorPortal(400, ENLACE_INVALIDO);
  const problema = problemaConPassword(passwordNueva, '');
  if (problema) throw new ErrorPortal(400, problema);
  const passwordHash = await bcrypt.hash(passwordNueva, 12);
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.recuperacionPortal.updateMany({
      where: { id: registro.id, usadoEn: null, venceEn: { gt: new Date() } },
      data: { usadoEn: new Date() },
    });
    if (count !== 1) throw new ErrorPortal(400, ENLACE_INVALIDO);
    return tx.cuentaPortal.update({ where: { id: registro.cuentaId }, data: { passwordHash, sesionesDesde: new Date(), emailVerificadoEn: new Date() } }); // el enlace le llegó: el email es suyo
  });
}

// ---- Confirmar el email y dejar de recibir recordatorios (enlaces de los correos) ----

export const enviarConfirmacionDeEmail = ({ id, nombre, email }: Pick<CuentaPortal, 'id' | 'nombre' | 'email'>) =>
  enviarCorreo({ para: email, ...correoDeConfirmacion({ nombre, enlace: armarEnlace('/portal/confirmar-email', firmarEnlacePortal(USOS_ENLACE.CONFIRMAR, id, email)) }) });

async function cuentaDelEnlace(uso: Parameters<typeof verificarEnlacePortal>[0], token: string) {
  let datos;
  try {
    datos = verificarEnlacePortal(uso, token);
  } catch {
    throw new ErrorPortal(400, 'El enlace no es válido o venció. Podés hacerlo desde el portal, con tu cuenta.');
  }
  const cuenta = await prisma.cuentaPortal.findUnique({ where: { id: datos.cuentaId } });
  if (!cuenta || cuenta.email !== datos.email) throw new ErrorPortal(400, 'El enlace es de una cuenta que ya no existe.');
  return cuenta;
}

export async function confirmarEmail(token: string) {
  const { id, emailVerificadoEn } = await cuentaDelEnlace(USOS_ENLACE.CONFIRMAR, token);
  return prisma.cuentaPortal.update({ where: { id }, data: { emailVerificadoEn: emailVerificadoEn ?? new Date() } });
}

export async function darDeBajaRecordatorios(token: string) {
  const { id } = await cuentaDelEnlace(USOS_ENLACE.BAJA, token);
  return prisma.cuentaPortal.update({ where: { id }, data: { recibeRecordatorios: false } });
}
