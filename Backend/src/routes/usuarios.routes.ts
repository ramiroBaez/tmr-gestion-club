import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { esDemo } from '../lib/entorno.js';
import { anotarAuditoria } from '../lib/auditoria.js';
import { anularEnlaces } from '../lib/recuperacion.js';
import { conflictoDeDatos, emailSchema, nombreUsuarioSchema, seleccionPublica } from '../lib/usuarios.js';
import { requiereAutenticacion, requiereRol } from '../middleware/auth.middleware.js';
import { NOMBRES_ROL, VALORES_ROL_USUARIO } from '../constants/rolUsuario.constants.js';
import { LARGO_MAXIMO_PASSWORD, problemaConPassword } from '../constants/password.constants.js';

// Usuarios y roles (decisión del usuario 2026-12-25, como en el sistema de la Escuela N°7): el Admin crea las
// cuentas con su email, les asigna el rol y las da de baja o reactiva. No se borran: se conserva quién hizo qué.
export const usuariosRouter = Router();

// Solo ADMIN, a propósito: el Jefe maneja todo lo demás, pero no las cuentas (decisión 2026-12-25).
usuariosRouter.use(requiereAutenticacion, requiereRol('ADMIN'));

// En la demo los usuarios son compartidos: se pueden ver, pero no tocar.
usuariosRouter.use((req, res, next) => {
  if (req.method !== 'GET' && esDemo()) {
    res.status(403).json({ error: 'En la demo no se pueden modificar los usuarios' });
    return;
  }
  next();
});

const rol = z.enum(VALORES_ROL_USUARIO, { error: 'Elegí un rol' });
const password = z.string().max(LARGO_MAXIMO_PASSWORD);

const crearSchema = z.object({ nombreUsuario: nombreUsuarioSchema, email: emailSchema, rol, password });
const editarSchema = z
  .object({ nombreUsuario: nombreUsuarioSchema, email: emailSchema, rol, activo: z.boolean(), password })
  .partial();

usuariosRouter.get('/', async (_req, res) => {
  res.json(await prisma.usuario.findMany({ select: seleccionPublica, orderBy: [{ activo: 'desc' }, { nombreUsuario: 'asc' }] }));
});

usuariosRouter.post('/', async (req, res) => {
  const resultado = crearSchema.safeParse(req.body);
  if (!resultado.success) {
    res.status(400).json({ error: resultado.error.flatten() });
    return;
  }
  const { password: nueva, ...datos } = resultado.data;
  const problema = problemaConPassword(nueva, datos.nombreUsuario);
  if (problema) {
    res.status(400).json({ error: problema });
    return;
  }
  const conflicto = await conflictoDeDatos(datos);
  if (conflicto) {
    res.status(409).json({ error: conflicto });
    return;
  }
  const usuario = await prisma.usuario.create({
    data: { ...datos, passwordHash: await bcrypt.hash(nueva, 12) },
    select: seleccionPublica,
  });
  anotarAuditoria(res, {
    registroId: usuario.id,
    despues: usuario,
    descripcion: `Creó la cuenta de ${usuario.nombreUsuario} (${NOMBRES_ROL[usuario.rol]})`,
  });
  res.status(201).json(usuario);
});

usuariosRouter.put('/:id', async (req, res) => {
  const resultado = editarSchema.safeParse(req.body);
  if (!resultado.success) {
    res.status(400).json({ error: resultado.error.flatten() });
    return;
  }
  const id = String(req.params.id);
  const antes = await prisma.usuario.findUnique({ where: { id }, select: seleccionPublica });
  if (!antes) {
    res.status(404).json({ error: 'Usuario no encontrado' });
    return;
  }

  const { password: nueva, ...datos } = resultado.data;
  const esPropio = id === req.usuario!.usuarioId;
  if (esPropio && datos.activo === false) {
    res.status(409).json({ error: 'No podés darte de baja a vos mismo' });
    return;
  }
  if (nueva !== undefined) {
    // La propia pide la contraseña actual (POST /auth/cambiar-password): con una sesión abierta ajena no alcanza.
    const problema = esPropio
      ? 'Para cambiar tu propia contraseña usá "Cambiar contraseña"'
      : problemaConPassword(nueva, datos.nombreUsuario ?? antes.nombreUsuario);
    if (problema) {
      res.status(400).json({ error: problema });
      return;
    }
  }
  const conflicto = await conflictoDeDatos(datos, id);
  if (conflicto) {
    res.status(409).json({ error: conflicto });
    return;
  }

  const passwordHash = nueva === undefined ? undefined : await bcrypt.hash(nueva, 12);
  // Una contraseña nueva o la baja cierran en el acto las sesiones abiertas de esa persona.
  const cierraSesiones = passwordHash !== undefined || (antes.activo && datos.activo === false);

  const usuario = await prisma.$transaction(async (tx) => {
    // Se bloquean los Admin activos: dos cambios simultáneos no pueden dejar el sistema sin ninguno.
    const admins = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Usuario" WHERE rol = 'ADMIN' AND activo ORDER BY id FOR UPDATE`;
    const dejaDeSerAdmin = datos.activo === false || (datos.rol !== undefined && datos.rol !== 'ADMIN');
    if (dejaDeSerAdmin && admins.some((a) => a.id === id) && admins.length === 1) return null;
    // Un enlace de recuperación mandado al email anterior deja de servir.
    if (cierraSesiones || (datos.email !== undefined && datos.email !== antes.email)) await anularEnlaces(id, tx);
    return tx.usuario.update({
      where: { id },
      data: { ...datos, ...(passwordHash ? { passwordHash } : {}), ...(cierraSesiones ? { sesionesDesde: new Date() } : {}) },
      select: seleccionPublica,
    });
  });
  if (!usuario) {
    res.status(409).json({ error: 'No se puede dejar el sistema sin un Administrador activo' });
    return;
  }

  const hechos = [
    antes.activo !== usuario.activo && (usuario.activo ? 'reactivó la cuenta' : 'dio de baja la cuenta'),
    antes.rol !== usuario.rol && `cambió el rol: ${NOMBRES_ROL[antes.rol]} → ${NOMBRES_ROL[usuario.rol]}`,
    passwordHash && 'le puso una contraseña nueva',
  ].filter(Boolean);
  anotarAuditoria(res, {
    registroId: id,
    antes,
    despues: usuario,
    descripcion: `Usuario ${usuario.nombreUsuario}: ${hechos.length > 0 ? hechos.join(', ') : 'editó sus datos'}`,
  });
  res.json(usuario);
});
