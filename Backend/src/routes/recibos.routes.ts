import { Router, type Response } from 'express';
import type { Prisma } from '@prisma/client';
import { ROLES_GESTION } from '../constants/rolUsuario.constants.js';
import { pdfDeRecibo } from '../lib/pdfRecibo.js';
import { prisma } from '../lib/prisma.js';
import { numeroDeRecibo } from '../lib/recibos.js';
import { requiereAutenticacion, requiereRol } from '../middleware/auth.middleware.js';

// Manda el PDF del recibo que cumpla el filtro, o 404. La usan el club y el portal (cada uno con su filtro).
export async function responderPdf(res: Response, filtro: Prisma.ReciboWhereInput) {
  const recibo = await prisma.recibo.findFirst({ where: filtro, include: { items: true } });
  if (!recibo) {
    res.status(404).json({ error: 'Comprobante no encontrado' });
    return;
  }
  res
    .type('application/pdf')
    .setHeader('Content-Disposition', `attachment; filename="recibo-tmr-${numeroDeRecibo(recibo.numero)}.pdf"`)
    .send(pdfDeRecibo(recibo));
}

// Comprobantes de pago para el club. Se listan en la ficha del alumno (solo Admin y Jefe).
export const recibosRouter = Router();

recibosRouter.get('/:id/pdf', requiereAutenticacion, requiereRol(...ROLES_GESTION), (req, res) => responderPdf(res, { id: String(req.params.id) }));
