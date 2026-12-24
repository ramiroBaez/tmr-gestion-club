import type { NextFunction, Request, Response } from 'express';
import type { RolUsuario } from '@prisma/client';
import { verificarToken, type PayloadToken } from '../lib/jwt.js';
import { prisma } from '../lib/prisma.js';

// Solo para desarrollo: con AUTH_DESACTIVADA=true se omite el login y cada request
// actúa como el primer ADMIN activo de la base. Exige NODE_ENV=development explícito:
// si en el servidor público faltara NODE_ENV, el login sigue activo igual.
const authDesactivada = process.env.AUTH_DESACTIVADA === 'true' && process.env.NODE_ENV === 'development';
let usuarioDesarrollo: (PayloadToken & { nombreUsuario: string }) | null = null;

if (authDesactivada) {
  console.warn('⚠️  AUTH_DESACTIVADA=true: login omitido, todas las requests actúan como ADMIN.');
}

async function obtenerUsuarioDesarrollo() {
  if (!usuarioDesarrollo) {
    const admin = await prisma.usuario.findFirst({
      where: { rol: 'ADMIN', activo: true },
      orderBy: { creadoEn: 'asc' },
    });
    if (admin) usuarioDesarrollo = { usuarioId: admin.id, rol: admin.rol, nombreUsuario: admin.nombreUsuario };
  }
  return usuarioDesarrollo;
}

export async function requiereAutenticacion(req: Request, res: Response, next: NextFunction) {
  if (authDesactivada) {
    const usuario = await obtenerUsuarioDesarrollo();
    if (!usuario) {
      res.status(401).json({ error: 'AUTH_DESACTIVADA: no hay ningún ADMIN activo, creá uno con npm run crear-usuario' });
      return;
    }
    req.usuario = usuario;
    next();
    return;
  }

  const token = req.cookies?.token as string | undefined;
  if (!token) {
    res.status(401).json({ error: 'No autenticado' });
    return;
  }

  let verificado;
  try {
    verificado = verificarToken(token);
  } catch {
    res.status(401).json({ error: 'Token inválido o expirado' });
    return;
  }

  // El token solo no alcanza: el usuario tiene que seguir existiendo y activo, y el token tiene que ser
  // posterior al último cierre de sesiones (cambio de contraseña o desactivación). El rol sale de la base,
  // así un cambio de rol aplica en el acto.
  const usuario = await prisma.usuario.findUnique({
    where: { id: verificado.usuarioId },
    select: { id: true, nombreUsuario: true, rol: true, activo: true, sesionesDesde: true },
  });
  const sesionCerrada = !usuario || verificado.iat < Math.floor(usuario.sesionesDesde.getTime() / 1000);
  if (!usuario || !usuario.activo || sesionCerrada) {
    res.status(401).json({ error: 'La sesión ya no es válida. Volvé a ingresar.' });
    return;
  }

  req.usuario = { usuarioId: usuario.id, rol: usuario.rol, nombreUsuario: usuario.nombreUsuario };
  next();
}

export function requiereRol(...rolesPermitidos: RolUsuario[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.usuario || !rolesPermitidos.includes(req.usuario.rol)) {
      res.status(403).json({ error: 'No tenés permiso para esta acción' });
      return;
    }
    next();
  };
}
