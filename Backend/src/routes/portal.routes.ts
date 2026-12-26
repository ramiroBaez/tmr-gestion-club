import { Router, type CookieOptions, type Response } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { LARGO_MAXIMO_PASSWORD, problemaConPassword } from '../constants/password.constants.js';
import { ACCIONES_AUDITORIA, anotarAuditoria } from '../lib/auditoria.js';
import { obtenerConfiguracionGeneral } from '../lib/configuracion.js';
import { correoConfigurado } from '../lib/correo.js';
import { obtenerDetalleAlumno } from '../lib/detalleAlumno.js';
import { esProduccion } from '../lib/entorno.js';
import { DIAS_SESION_PORTAL, firmarTokenPortal } from '../lib/jwt.js';
import { LimiteIntentos, LimitesDeIngreso, minutosParaReintentar, QUINCE_MINUTOS } from '../lib/limiteIntentos.js';
import {
  activarInvitacion,
  anularEnlacesPortal,
  buscarInvitacion,
  confirmarEmail,
  darDeBajaRecordatorios,
  datosDeCuenta,
  detalleParaPortal,
  enviarConfirmacionDeEmail,
  ErrorPortal,
  restablecerPasswordPortal,
  solicitarRecuperacionPortal,
} from '../lib/portal.js';
import { prisma } from '../lib/prisma.js';
import { emailSchema } from '../lib/usuarios.js';
import { COOKIE_PORTAL, manejarErrorPortal, requiereCuentaPortal, sinPortalEnDemo } from '../middleware/portal.middleware.js';
import { limitarPorIp } from '../middleware/seguridad.middleware.js';

// Portal de alumnos: todo lo que puede pedir una cuenta de alumno o tutor está en este archivo.
export const portalRouter = Router();
portalRouter.use(sinPortalEnDemo);

const opcionesCookie = (): CookieOptions => ({ httpOnly: true, secure: esProduccion(), sameSite: 'strict', path: '/' });
const abrirSesion = (res: Response, cuentaId: string) =>
  res.cookie(COOKIE_PORTAL, firmarTokenPortal(cuentaId), { ...opcionesCookie(), maxAge: DIAS_SESION_PORTAL * 24 * 60 * 60 * 1000 });

const limitesDeIngreso = new LimitesDeIngreso();
const HASH_DE_RELLENO = bcrypt.hashSync('relleno-para-igualar-tiempos', 12);
const passwordSchema = z.string().min(1).max(LARGO_MAXIMO_PASSWORD);
const tokenSchema = z.string().min(1).max(200);

const avisarFalloDeCorreo = (error: unknown) => console.error('Confirmación de email del portal:', error instanceof Error ? error.message : error);

function responderBloqueo(res: Response, espera: number) {
  res.setHeader('Retry-After', String(Math.ceil(espera / 1000)));
  res.status(429).json({ error: `Demasiados intentos fallidos. Probá de nuevo en ${minutosParaReintentar(espera)} minutos.` });
}

// ---- Invitación ----

// Los topes por IP son amplios: en el club, muchas familias comparten el mismo wifi.
portalRouter.post('/invitacion', limitarPorIp(60), async (req, res) => {
  const datos = z.object({ token: tokenSchema }).safeParse(req.body);
  if (!datos.success) throw new ErrorPortal(400, 'La invitación está incompleta. Abrila de nuevo desde el mensaje.');
  const { alumno, tipo } = await buscarInvitacion(datos.data.token);
  res.json({ nombreAlumno: alumno.nombreCompleto, tipo });
});

const activarSchema = z.object({
  token: tokenSchema,
  nombre: z.string().trim().max(100).optional(),
  email: emailSchema,
  password: passwordSchema,
});

portalRouter.post('/activar', limitarPorIp(30), async (req, res) => {
  const datos = activarSchema.safeParse(req.body);
  if (!datos.success) {
    res.status(400).json({ error: datos.error.flatten() });
    return;
  }
  const { email } = datos.data;
  const ip = req.ip ?? 'desconocida';
  // Con un email que ya tiene cuenta se pide su contraseña: cuenta como un intento de ingreso.
  const espera = limitesDeIngreso.bloqueadoPor(ip, email);
  if (espera > 0) return responderBloqueo(res, espera);
  let cuenta;
  try {
    cuenta = await activarInvitacion(datos.data);
  } catch (error) {
    if (error instanceof ErrorPortal && error.passwordIncorrecta) limitesDeIngreso.registrarFallido(ip, email);
    throw error;
  }
  const respuesta = await datosDeCuenta(cuenta.id);
  abrirSesion(res, cuenta.id);
  // En segundo plano: si el correo falla, la cuenta queda igual y se puede pedir de nuevo desde el portal.
  if (!cuenta.emailVerificadoEn && correoConfigurado()) enviarConfirmacionDeEmail(cuenta).catch(avisarFalloDeCorreo);
  anotarAuditoria(res, {
    nombreUsuario: cuenta.nombre,
    registroId: cuenta.id,
    descripcion: `${cuenta.nombre} (${cuenta.email}) aceptó la invitación al portal`,
    sinDatos: true,
  });
  res.status(201).json(respuesta);
});

// ---- Sesión ----

portalRouter.post('/login', async (req, res) => {
  const datos = z.object({ email: emailSchema, password: passwordSchema }).safeParse(req.body);
  if (!datos.success) throw new ErrorPortal(400, 'Ingresá tu email y tu contraseña');
  const { email, password } = datos.data;
  const ip = req.ip ?? 'desconocida';
  const espera = limitesDeIngreso.bloqueadoPor(ip, email);
  if (espera > 0) return responderBloqueo(res, espera);

  const cuenta = await prisma.cuentaPortal.findUnique({ where: { email } });
  // Sin cuenta se compara igual contra algo: la demora no delata qué emails existen.
  const valida = await bcrypt.compare(password, cuenta?.passwordHash ?? HASH_DE_RELLENO);
  if (!cuenta || !valida) {
    limitesDeIngreso.registrarFallido(ip, email);
    anotarAuditoria(res, {
      accion: ACCIONES_AUDITORIA.INGRESO_FALLIDO,
      nombreUsuario: email.slice(0, 50),
      descripcion: `Intento de ingreso fallido al portal como "${email.slice(0, 50)}"`,
      sinDatos: true,
    });
    res.status(401).json({ error: 'El email o la contraseña no son correctos' });
    return;
  }
  limitesDeIngreso.registrarIngreso(ip, email);
  await prisma.cuentaPortal.update({ where: { id: cuenta.id }, data: { ultimoIngreso: new Date() } });
  abrirSesion(res, cuenta.id);
  res.json(await datosDeCuenta(cuenta.id));
});

portalRouter.post('/logout', (_req, res) => {
  res.clearCookie(COOKIE_PORTAL, opcionesCookie());
  res.status(204).send();
});

portalRouter.get('/me', requiereCuentaPortal, async (req, res) => {
  res.json(await datosDeCuenta(req.cuentaPortal!.id));
});

// ---- Mi cuenta ----

portalRouter.get('/alumnos/:id', requiereCuentaPortal, async (req, res) => {
  const anio = req.query.anio === undefined ? undefined : Number(req.query.anio);
  if (anio !== undefined && !Number.isInteger(anio)) throw new ErrorPortal(400, 'Año inválido');
  // El alumno se busca siempre a través del vínculo: de uno ajeno se responde igual que si no existiera.
  const vinculo = await prisma.vinculoPortal.findUnique({
    where: { cuentaId_alumnoId: { cuentaId: req.cuentaPortal!.id, alumnoId: String(req.params.id) } },
    include: { alumno: true },
  });
  if (!vinculo) throw new ErrorPortal(404, 'Alumno no encontrado');
  const detalle = await obtenerDetalleAlumno(vinculo.alumno, anio);
  if (!detalle) throw new ErrorPortal(404, 'No hay movimientos en ese año');
  const { aliasTransferencia, cbuTransferencia, titularTransferencia } = await obtenerConfiguracionGeneral();
  res.json({
    ...detalleParaPortal(detalle),
    transferencia:
      aliasTransferencia || cbuTransferencia ? { alias: aliasTransferencia, cbu: cbuTransferencia, titular: titularTransferencia } : null,
  });
});

// ---- Contraseña ----

const fallidosCambioPassword = new LimiteIntentos(5, QUINCE_MINUTOS);

portalRouter.post('/cambiar-password', requiereCuentaPortal, async (req, res) => {
  const datos = z.object({ passwordActual: passwordSchema, passwordNueva: z.string().max(LARGO_MAXIMO_PASSWORD) }).safeParse(req.body);
  if (!datos.success) throw new ErrorPortal(400, 'Completá la contraseña actual y la nueva');
  const { id } = req.cuentaPortal!;
  const espera = fallidosCambioPassword.bloqueadoPor(id);
  if (espera > 0) return responderBloqueo(res, espera);
  const cuenta = await prisma.cuentaPortal.findUniqueOrThrow({ where: { id } });
  const { passwordActual, passwordNueva } = datos.data;
  if (!(await bcrypt.compare(passwordActual, cuenta.passwordHash))) {
    fallidosCambioPassword.registrar(id);
    throw new ErrorPortal(400, 'La contraseña actual no es correcta');
  }
  const problema = problemaConPassword(passwordNueva, '', passwordActual);
  if (problema) throw new ErrorPortal(400, problema);
  fallidosCambioPassword.reiniciar(id);
  await prisma.cuentaPortal.update({ where: { id }, data: { passwordHash: await bcrypt.hash(passwordNueva, 12), sesionesDesde: new Date() } });
  await anularEnlacesPortal(id);
  abrirSesion(res, id); // este dispositivo sigue adentro; los demás, no
  anotarAuditoria(res, { accion: ACCIONES_AUDITORIA.CAMBIAR_PASSWORD, nombreUsuario: cuenta.nombre, registroId: id, descripcion: `${cuenta.nombre} cambió su contraseña del portal`, sinDatos: true });
  res.status(204).send();
});

portalRouter.post('/olvide-password', limitarPorIp(10), (req, res) => {
  const datos = z.object({ email: emailSchema }).safeParse(req.body);
  if (!datos.success) throw new ErrorPortal(400, 'Ingresá un email válido');
  if (!correoConfigurado()) throw new ErrorPortal(503, 'El envío de correos todavía no está activado. Avisale al club.');
  const { email } = datos.data;
  // Se responde sin esperar y siempre igual, exista o no la cuenta.
  solicitarRecuperacionPortal(email).catch((error: unknown) =>
    console.error('Recuperación de contraseña del portal:', error instanceof Error ? error.message : error),
  );
  anotarAuditoria(res, { accion: ACCIONES_AUDITORIA.PEDIR_RECUPERACION, nombreUsuario: email.slice(0, 50), descripcion: `Se pidió recuperar la contraseña del portal de "${email}"`, sinDatos: true });
  res.json({ mensaje: 'Si el email tiene una cuenta, en unos minutos vas a recibir un enlace para elegir una contraseña nueva.' });
});

portalRouter.post('/restablecer-password', limitarPorIp(20), async (req, res) => {
  const datos = z.object({ token: tokenSchema, passwordNueva: z.string().max(LARGO_MAXIMO_PASSWORD) }).safeParse(req.body);
  if (!datos.success) throw new ErrorPortal(400, 'El enlace o la contraseña no son válidos');
  const cuenta = await restablecerPasswordPortal(datos.data.token, datos.data.passwordNueva);
  limitesDeIngreso.desbloquear(req.ip ?? 'desconocida', cuenta.email);
  anotarAuditoria(res, { accion: ACCIONES_AUDITORIA.RESTABLECER_PASSWORD, nombreUsuario: cuenta.nombre, registroId: cuenta.id, descripcion: `${cuenta.nombre} restableció su contraseña del portal con el enlace del correo`, sinDatos: true });
  res.status(204).send();
});

// ---- Email confirmado y recordatorios de pago ----

const pedidosDeConfirmacion = new LimiteIntentos(3, 60 * 60 * 1000);

portalRouter.post('/reenviar-confirmacion', requiereCuentaPortal, async (req, res) => {
  const cuenta = req.cuentaPortal!;
  if (!correoConfigurado()) throw new ErrorPortal(503, 'El envío de correos todavía no está activado. Avisale al club.');
  const espera = pedidosDeConfirmacion.bloqueadoPor(cuenta.id);
  if (espera > 0) throw new ErrorPortal(429, `Ya te lo mandamos varias veces. Probá de nuevo en ${minutosParaReintentar(espera)} minutos.`);
  pedidosDeConfirmacion.registrar(cuenta.id);
  enviarConfirmacionDeEmail(cuenta).catch(avisarFalloDeCorreo);
  anotarAuditoria(res, { nombreUsuario: cuenta.nombre, registroId: cuenta.id, descripcion: `${cuenta.nombre} pidió de nuevo el correo para confirmar su email`, sinDatos: true });
  res.status(204).send();
});

const leerToken = (cuerpo: unknown) => {
  const datos = z.object({ token: z.string().min(1).max(1000) }).safeParse(cuerpo);
  if (!datos.success) throw new ErrorPortal(400, 'El enlace está incompleto. Abrilo de nuevo desde el correo.');
  return datos.data.token;
};

portalRouter.post('/confirmar-email', limitarPorIp(60), async (req, res) => {
  const cuenta = await confirmarEmail(leerToken(req.body));
  anotarAuditoria(res, { accion: ACCIONES_AUDITORIA.EDITAR, nombreUsuario: cuenta.nombre, registroId: cuenta.id, descripcion: `${cuenta.nombre} confirmó su email (${cuenta.email})`, sinDatos: true });
  res.status(204).send();
});

// Desde el enlace del correo, sin ingresar: quien no se acuerda la contraseña también puede darse de baja.
portalRouter.post('/baja-recordatorios', limitarPorIp(60), async (req, res) => {
  const cuenta = await darDeBajaRecordatorios(leerToken(req.body));
  anotarAuditoria(res, { accion: ACCIONES_AUDITORIA.EDITAR, nombreUsuario: cuenta.nombre, registroId: cuenta.id, descripcion: `${cuenta.nombre} dejó de recibir los recordatorios de pago`, sinDatos: true });
  res.status(204).send();
});

portalRouter.put('/recordatorios', requiereCuentaPortal, async (req, res) => {
  const datos = z.object({ recibeRecordatorios: z.boolean() }).safeParse(req.body);
  if (!datos.success) throw new ErrorPortal(400, 'Indicá si querés recibir los recordatorios');
  const { id, nombre } = req.cuentaPortal!;
  await prisma.cuentaPortal.update({ where: { id }, data: datos.data });
  anotarAuditoria(res, {
    nombreUsuario: nombre,
    registroId: id,
    descripcion: `${nombre} ${datos.data.recibeRecordatorios ? 'volvió a recibir' : 'dejó de recibir'} los recordatorios de pago`,
    sinDatos: true,
  });
  res.json(await datosDeCuenta(id));
});

portalRouter.use(manejarErrorPortal);
