import { Router, type CookieOptions } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { firmarToken } from '../lib/jwt.js';
import { esDemo, esProduccion } from '../lib/entorno.js';
import { LimiteIntentos, minutosParaReintentar } from '../lib/limiteIntentos.js';
import { requiereAutenticacion } from '../middleware/auth.middleware.js';
import { ACCIONES_AUDITORIA, anotarAuditoria } from '../lib/auditoria.js';
import { LARGO_MAXIMO_PASSWORD, problemaConPassword } from '../constants/password.constants.js';

export const authRouter = Router();

const loginSchema = z.object({
  nombreUsuario: z.string().trim().min(1).max(100),
  // bcrypt solo usa los primeros 72 bytes; el tope evita cuerpos gigantes.
  password: z.string().min(1).max(200),
});

const QUINCE_MINUTOS = 15 * 60_000;
// Intentos FALLIDOS (los exitosos no cuentan):
// - 5 por usuario desde una misma IP: frena a quien prueba contraseñas contra una cuenta.
// - 20 por IP en total: frena a quien prueba muchos usuarios distintos.
// - 50 por usuario desde cualquier IP: frena un ataque repartido entre muchas IPs.
const fallidosPorIpYUsuario = new LimiteIntentos(5, QUINCE_MINUTOS);
const fallidosPorIp = new LimiteIntentos(20, QUINCE_MINUTOS);
const fallidosPorUsuario = new LimiteIntentos(50, QUINCE_MINUTOS);

// Hash de relleno: si el usuario no existe se compara igual contra algo, para que la respuesta tarde
// lo mismo y no se pueda averiguar qué usuarios existen midiendo el tiempo.
const HASH_DE_RELLENO = bcrypt.hashSync('relleno-para-igualar-tiempos', 12); // mismo costo que crearUsuario.ts

const SIETE_DIAS_MS = 7 * 24 * 60 * 60 * 1000;
// strict: el navegador nunca manda la cookie en pedidos que nacen en otro sitio (CSRF).
const opcionesCookie = (): CookieOptions => ({
  httpOnly: true,
  secure: esProduccion(),
  sameSite: 'strict',
  path: '/',
});

authRouter.post('/login', async (req, res) => {
  const resultado = loginSchema.safeParse(req.body);
  if (!resultado.success) {
    res.status(400).json({ error: 'Usuario y contraseña son obligatorios' });
    return;
  }

  const { nombreUsuario, password } = resultado.data;
  const ip = req.ip ?? 'desconocida';
  const claveUsuario = nombreUsuario.toLowerCase();
  const claveIpUsuario = `${ip}|${claveUsuario}`;

  const espera = Math.max(
    fallidosPorIpYUsuario.bloqueadoPor(claveIpUsuario),
    fallidosPorIp.bloqueadoPor(ip),
    fallidosPorUsuario.bloqueadoPor(claveUsuario),
  );
  if (espera > 0) {
    res.setHeader('Retry-After', String(Math.ceil(espera / 1000)));
    res.status(429).json({
      error: `Demasiados intentos fallidos. Probá de nuevo en ${minutosParaReintentar(espera)} minutos.`,
    });
    return;
  }

  const usuario = await prisma.usuario.findUnique({ where: { nombreUsuario } });
  const passwordValida = await bcrypt.compare(password, usuario?.passwordHash ?? HASH_DE_RELLENO);

  if (!usuario || !usuario.activo || !passwordValida) {
    fallidosPorIpYUsuario.registrar(claveIpUsuario);
    fallidosPorIp.registrar(ip);
    fallidosPorUsuario.registrar(claveUsuario);
    // Queda en el log del servidor para detectar ataques (nunca se loguea la contraseña).
    console.warn(`Login fallido para "${nombreUsuario.slice(0, 50)}" desde ${ip}`);
    anotarAuditoria(res, {
      accion: ACCIONES_AUDITORIA.INGRESO_FALLIDO,
      usuarioId: usuario?.id,
      nombreUsuario: nombreUsuario.slice(0, 50),
      descripcion: usuario && !usuario.activo
        ? `Intento de ingreso de un usuario desactivado ("${usuario.nombreUsuario}")`
        : `Intento de ingreso fallido como "${nombreUsuario.slice(0, 50)}"`,
      sinDatos: true,
    });
    res.status(401).json({ error: 'Credenciales inválidas' });
    return;
  }

  fallidosPorIpYUsuario.reiniciar(claveIpUsuario);
  anotarAuditoria(res, {
    accion: ACCIONES_AUDITORIA.INGRESO,
    usuarioId: usuario.id,
    nombreUsuario: usuario.nombreUsuario,
    registroId: usuario.id,
    descripcion: `${usuario.nombreUsuario} ingresó a la página`,
    sinDatos: true,
  });

  const token = firmarToken({ usuarioId: usuario.id, rol: usuario.rol });
  res.cookie('token', token, { ...opcionesCookie(), maxAge: SIETE_DIAS_MS });

  res.json({ id: usuario.id, nombreUsuario: usuario.nombreUsuario, rol: usuario.rol });
});

authRouter.post('/logout', (_req, res) => {
  // Mismas opciones que al crearla: si no, algunos navegadores no la borran.
  res.clearCookie('token', opcionesCookie());
  res.status(204).send();
});

authRouter.get('/me', requiereAutenticacion, async (req, res) => {
  const usuario = await prisma.usuario.findUnique({
    where: { id: req.usuario!.usuarioId },
    select: { id: true, nombreUsuario: true, rol: true, activo: true },
  });
  if (!usuario) {
    res.status(401).json({ error: 'No autenticado' });
    return;
  }
  res.json(usuario);
});

// ---- Cambiar mi contraseña (cada persona la suya, desde la página) ----
// Pide la actual: si alguien encuentra una sesión abierta, no puede cambiarla. Al cambiarla se cierran las
// sesiones en los demás dispositivos (sesionesDesde) y en este se emite una cookie nueva para seguir adentro.
const cambiarPasswordSchema = z.object({
  passwordActual: z.string().min(1, 'Ingresá tu contraseña actual').max(LARGO_MAXIMO_PASSWORD),
  passwordNueva: z.string().max(LARGO_MAXIMO_PASSWORD),
});

// Intentos fallidos de la contraseña actual por usuario: frena a quien adivina con una sesión robada.
const fallidosCambioPassword = new LimiteIntentos(5, QUINCE_MINUTOS);

authRouter.post('/cambiar-password', requiereAutenticacion, async (req, res) => {
  // En la demo los usuarios son compartidos: si alguien cambia la contraseña, deja afuera al resto.
  if (esDemo()) {
    res.status(403).json({ error: 'En la demo no se puede cambiar la contraseña' });
    return;
  }
  const resultado = cambiarPasswordSchema.safeParse(req.body);
  if (!resultado.success) {
    res.status(400).json({ error: 'Completá la contraseña actual y la nueva' });
    return;
  }
  const usuarioId = req.usuario!.usuarioId;
  const espera = fallidosCambioPassword.bloqueadoPor(usuarioId);
  if (espera > 0) {
    res.setHeader('Retry-After', String(Math.ceil(espera / 1000)));
    res.status(429).json({
      error: `Demasiados intentos con la contraseña actual incorrecta. Probá de nuevo en ${minutosParaReintentar(espera)} minutos.`,
    });
    return;
  }

  const usuario = await prisma.usuario.findUnique({ where: { id: usuarioId } });
  if (!usuario) {
    res.status(401).json({ error: 'No autenticado' });
    return;
  }
  const { passwordActual, passwordNueva } = resultado.data;
  if (!(await bcrypt.compare(passwordActual, usuario.passwordHash))) {
    fallidosCambioPassword.registrar(usuarioId);
    res.status(400).json({ error: 'La contraseña actual no es correcta' });
    return;
  }
  const problema = problemaConPassword(passwordNueva, usuario.nombreUsuario, passwordActual);
  if (problema) {
    res.status(400).json({ error: problema });
    return;
  }

  fallidosCambioPassword.reiniciar(usuarioId);
  const actualizado = await prisma.usuario.update({
    where: { id: usuario.id },
    data: { passwordHash: await bcrypt.hash(passwordNueva, 12), sesionesDesde: new Date() },
  });
  // Este dispositivo sigue con sesión: token nuevo, emitido después del cierre de sesiones.
  res.cookie('token', firmarToken({ usuarioId: actualizado.id, rol: actualizado.rol }), { ...opcionesCookie(), maxAge: SIETE_DIAS_MS });
  anotarAuditoria(res, {
    accion: ACCIONES_AUDITORIA.CAMBIAR_PASSWORD,
    seccion: 'Usuarios',
    registroId: actualizado.id,
    descripcion: `${actualizado.nombreUsuario} cambió su contraseña (se cerraron sus otras sesiones)`,
    sinDatos: true,
  });
  res.status(204).send();
});
