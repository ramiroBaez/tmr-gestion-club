import { Router } from 'express';
import { z } from 'zod';
import { ROLES_GESTION } from '../constants/rolUsuario.constants.js';
import { ACCIONES_AUDITORIA, anotarAuditoria } from '../lib/auditoria.js';
import { confirmarAviso, listarAvisosEnRevision, rechazarAviso } from '../lib/avisosTransferencia.js';
import { prisma } from '../lib/prisma.js';
import { requiereAutenticacion, requiereRol } from '../middleware/auth.middleware.js';
import { manejarErrorPortal } from '../middleware/portal.middleware.js';

// Avisos de "Ya transferí". Solo Admin y Jefe: para confirmarlos hay que mirar la cuenta del banco.
export const avisosTransferenciaRouter = Router();

avisosTransferenciaRouter.use(requiereAutenticacion, requiereRol(...ROLES_GESTION));

avisosTransferenciaRouter.get('/', async (_req, res) => {
  res.json(await listarAvisosEnRevision());
});

avisosTransferenciaRouter.get('/:id/foto', async (req, res) => {
  const foto = await prisma.fotoTransferencia.findUnique({ where: { avisoId: String(req.params.id) } });
  if (!foto) {
    res.status(404).json({ error: 'El aviso no tiene foto' });
    return;
  }
  res.type('image/jpeg').send(Buffer.from(foto.datos));
});

avisosTransferenciaRouter.post('/:id/confirmar', async (req, res) => {
  const id = String(req.params.id);
  const descripcion = await confirmarAviso(id, req.usuario!.nombreUsuario ?? null);
  anotarAuditoria(res, { accion: ACCIONES_AUDITORIA.CONFIRMAR_TRANSFERENCIA, registroId: id, descripcion, sinDatos: true });
  res.status(204).send();
});

avisosTransferenciaRouter.post('/:id/rechazar', async (req, res) => {
  const datos = z.object({ motivo: z.string().trim().min(3, 'Escribí el motivo: lo va a ver la familia').max(300) }).safeParse(req.body);
  if (!datos.success) {
    res.status(400).json({ error: datos.error.flatten() });
    return;
  }
  const id = String(req.params.id);
  const descripcion = await rechazarAviso(id, req.usuario!.nombreUsuario ?? null, datos.data.motivo);
  anotarAuditoria(res, { accion: ACCIONES_AUDITORIA.RECHAZAR_TRANSFERENCIA, registroId: id, descripcion, sinDatos: true });
  res.status(204).send();
});

avisosTransferenciaRouter.use(manejarErrorPortal);
