import { Router } from 'express';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { requiereAutenticacion, requiereRol } from '../middleware/auth.middleware.js';
import { ROLES_GESTION } from '../constants/rolUsuario.constants.js';

// Registro de auditoría: solo el Admin lo ve. Es de solo lectura: no hay rutas para editar ni borrar
// registros (los de más de 2 años los borra solo el servidor, ver lib/auditoria.ts).
export const auditoriaRouter = Router();

auditoriaRouter.use(requiereAutenticacion, requiereRol(...ROLES_GESTION));

const LIMITE_MAXIMO = 1000;
const fecha = z.iso.date();

const filtrosSchema = z.object({
  usuarioId: z.string().max(100).optional(),
  seccion: z.string().max(100).optional(),
  accion: z.string().max(100).optional(),
  desde: fecha.optional(),
  hasta: fecha.optional(),
  limite: z.coerce.number().int().min(1).max(LIMITE_MAXIMO).default(500),
});

auditoriaRouter.get('/', async (req, res) => {
  const resultado = filtrosSchema.safeParse(req.query);
  if (!resultado.success) {
    res.status(400).json({ error: resultado.error.flatten() });
    return;
  }
  const { usuarioId, seccion, accion, desde, hasta, limite } = resultado.data;

  // "hasta" incluye todo ese día.
  const hastaFinDelDia = hasta ? new Date(new Date(hasta).getTime() + 24 * 60 * 60 * 1000) : undefined;
  const where: Prisma.RegistroAuditoriaWhereInput = {
    ...(usuarioId ? { usuarioId } : {}),
    ...(seccion ? { seccion } : {}),
    ...(accion ? { accion } : {}),
    ...(desde || hastaFinDelDia ? { fecha: { ...(desde ? { gte: new Date(desde) } : {}), ...(hastaFinDelDia ? { lt: hastaFinDelDia } : {}) } } : {}),
  };

  // Se pide uno más para saber si quedaron registros afuera del tope.
  const registros = await prisma.registroAuditoria.findMany({ where, orderBy: { fecha: 'desc' }, take: limite + 1 });
  res.json({ registros: registros.slice(0, limite), hayMas: registros.length > limite });
});

// Opciones para los filtros de la página: usuarios y secciones que aparecen en el registro.
auditoriaRouter.get('/filtros', async (_req, res) => {
  const [usuarios, secciones, acciones] = await Promise.all([
    prisma.registroAuditoria.findMany({
      where: { usuarioId: { not: null } },
      distinct: ['usuarioId'],
      select: { usuarioId: true, nombreUsuario: true },
      orderBy: { usuarioId: 'asc' },
    }),
    prisma.registroAuditoria.findMany({ distinct: ['seccion'], select: { seccion: true }, orderBy: { seccion: 'asc' } }),
    prisma.registroAuditoria.findMany({ distinct: ['accion'], select: { accion: true }, orderBy: { accion: 'asc' } }),
  ]);
  res.json({
    usuarios: usuarios.map((u) => ({ id: u.usuarioId!, nombreUsuario: u.nombreUsuario ?? '(sin nombre)' })),
    secciones: secciones.map((s) => s.seccion),
    acciones: acciones.map((a) => a.accion),
  });
});
