import type { NextFunction, Request, Response } from 'express';
import { verificarTokenPortal } from '../lib/jwt.js';
import { esDemo } from '../lib/entorno.js';
import { ErrorPortal } from '../lib/portal.js';
import { prisma } from '../lib/prisma.js';

export const COOKIE_PORTAL = 'token_portal';

// Sesión del portal de alumnos. Como en requiereAutenticacion, el token solo no alcanza: la cuenta tiene que
// seguir existiendo y el token ser posterior al último cierre de sesiones.
export async function requiereCuentaPortal(req: Request, res: Response, next: NextFunction) {
  let verificado;
  try {
    verificado = verificarTokenPortal(String(req.cookies?.[COOKIE_PORTAL] ?? ''));
  } catch {
    res.status(401).json({ error: 'No autenticado' });
    return;
  }
  const cuenta = await prisma.cuentaPortal.findUnique({
    where: { id: verificado.cuentaId },
    select: { id: true, nombre: true, email: true, sesionesDesde: true },
  });
  if (!cuenta || verificado.iat < Math.floor(cuenta.sesionesDesde.getTime() / 1000)) {
    res.status(401).json({ error: 'La sesión ya no es válida. Volvé a ingresar.' });
    return;
  }
  req.cuentaPortal = { id: cuenta.id, nombre: cuenta.nombre, email: cuenta.email };
  next();
}

// La demo es pública: se entra con las cuentas ficticias, pero no se crean cuentas (datos de personas reales) ni
// se cambian contraseñas compartidas.
const PERMITIDO_EN_DEMO = /^\/(login|logout|alumnos\/[^/]+\/avisos)$/;

export function sinPortalEnDemo(req: Request, res: Response, next: NextFunction) {
  if (req.method !== 'GET' && !PERMITIDO_EN_DEMO.test(req.path) && esDemo()) {
    res.status(403).json({ error: 'En la demo no se pueden crear ni modificar cuentas del portal' });
    return;
  }
  next();
}

export function manejarErrorPortal(error: unknown, _req: Request, res: Response, next: NextFunction) {
  if (error instanceof ErrorPortal) {
    res.status(error.status).json({ error: error.message });
    return;
  }
  next(error);
}
