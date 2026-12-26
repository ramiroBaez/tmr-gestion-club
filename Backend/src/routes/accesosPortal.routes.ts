import { Router } from 'express';
import { z } from 'zod';
import { ROLES_GESTION } from '../constants/rolUsuario.constants.js';
import { VALORES_TIPO_VINCULO_PORTAL } from '../constants/tipoVinculoPortal.constants.js';
import { anotarAuditoria } from '../lib/auditoria.js';
import { borrarCuentasSinAlumnos, crearInvitacion } from '../lib/portal.js';
import { prisma } from '../lib/prisma.js';
import { requiereAutenticacion, requiereRol } from '../middleware/auth.middleware.js';
import { manejarErrorPortal, sinPortalEnDemo } from '../middleware/portal.middleware.js';

// Quién puede entrar al portal por cada alumno: lo manejan Admin y Jefe desde la ficha del alumno.
export const accesosPortalRouter = Router();

accesosPortalRouter.use(requiereAutenticacion, requiereRol(...ROLES_GESTION), sinPortalEnDemo);

accesosPortalRouter.get('/alumnos/:id', async (req, res) => {
  const alumnoId = String(req.params.id);
  const [vinculos, invitaciones] = await Promise.all([
    prisma.vinculoPortal.findMany({
      where: { alumnoId },
      orderBy: { creadoEn: 'asc' },
      select: { id: true, tipo: true, cuenta: { select: { nombre: true, email: true, ultimoIngreso: true, emailVerificadoEn: true, recibeRecordatorios: true } } },
    }),
    prisma.invitacionPortal.findMany({
      where: { alumnoId, usadoEn: null, venceEn: { gt: new Date() } },
      orderBy: { creadoEn: 'asc' },
      select: { id: true, tipo: true, venceEn: true },
    }),
  ]);
  res.json({ accesos: vinculos.map(({ cuenta: { emailVerificadoEn, ...cuenta }, ...v }) => ({ ...v, ...cuenta, emailConfirmado: emailVerificadoEn !== null })), invitaciones });
});

accesosPortalRouter.post('/alumnos/:id/invitaciones', async (req, res) => {
  const resultado = z.object({ tipo: z.enum(VALORES_TIPO_VINCULO_PORTAL) }).safeParse(req.body);
  if (!resultado.success) {
    res.status(400).json({ error: 'Elegí para quién es la invitación' });
    return;
  }
  const alumnoId = String(req.params.id);
  const invitacion = await crearInvitacion(alumnoId, resultado.data.tipo);
  const { nombreCompleto } = await prisma.alumno.findUniqueOrThrow({ where: { id: alumnoId } });
  anotarAuditoria(res, {
    registroId: alumnoId,
    descripcion: `Creó una invitación al portal de ${nombreCompleto} (${resultado.data.tipo})`,
    sinDatos: true, // el enlace nunca queda en el registro
  });
  res.status(201).json(invitacion);
});

accesosPortalRouter.delete('/invitaciones/:id', async (req, res) => {
  const invitacion = await prisma.invitacionPortal.findUnique({ where: { id: String(req.params.id) }, include: { alumno: true } });
  if (!invitacion || invitacion.usadoEn) {
    res.status(404).json({ error: 'Esa invitación ya no está pendiente' });
    return;
  }
  await prisma.invitacionPortal.deleteMany({ where: { id: invitacion.id, usadoEn: null } });
  anotarAuditoria(res, { registroId: invitacion.alumnoId, descripcion: `Anuló una invitación al portal de ${invitacion.alumno.nombreCompleto} (${invitacion.tipo})`, sinDatos: true });
  res.status(204).send();
});

accesosPortalRouter.delete('/vinculos/:id', async (req, res) => {
  const vinculo = await prisma.vinculoPortal.findUnique({ where: { id: String(req.params.id) }, include: { alumno: true, cuenta: true } });
  if (!vinculo) {
    res.status(404).json({ error: 'Ese acceso ya no existe' });
    return;
  }
  await prisma.$transaction([prisma.vinculoPortal.delete({ where: { id: vinculo.id } }), borrarCuentasSinAlumnos()]);
  anotarAuditoria(res, {
    registroId: vinculo.alumnoId,
    descripcion: `Quitó a ${vinculo.cuenta.nombre} (${vinculo.cuenta.email}) el acceso al portal de ${vinculo.alumno.nombreCompleto}`,
    sinDatos: true,
  });
  res.status(204).send();
});

accesosPortalRouter.use(manejarErrorPortal);
