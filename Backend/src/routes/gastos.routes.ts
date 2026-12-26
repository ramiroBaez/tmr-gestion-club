import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requiereAutenticacion, requiereRol } from '../middleware/auth.middleware.js';
import { ROLES_GESTION } from '../constants/rolUsuario.constants.js';
import { anotarAuditoria } from '../lib/auditoria.js';
import { FORMATO_PESOS } from '../constants/formato.constants.js';
import { VALORES_MES } from '../constants/mes.constants.js';
import { inicioMesActual, sinTocarDesde } from '../lib/gastosFijos.js';
import { registrarCategoriaGasto } from '../lib/configuracion.js';

export const gastosRouter = Router();

const gastoInputSchema = z.object({
  fecha: z.iso.date(),
  mes: z.enum(VALORES_MES),
  categoria: z.string().min(1, 'La categoría es obligatoria'),
  detalle: z.string().optional(),
  monto: z.number().nonnegative(),
});

// Cuotas/Gastos son solo de Admin y Jefe, incluso para lectura (ver permisos por rol en el README).
gastosRouter.use(requiereAutenticacion, requiereRol(...ROLES_GESTION));

gastosRouter.get('/', async (_req, res) => {
  const gastos = await prisma.gasto.findMany({ orderBy: { fecha: 'desc' } });
  res.json(gastos);
});

gastosRouter.get('/:id', async (req, res) => {
  const gasto = await prisma.gasto.findUnique({ where: { id: String(req.params.id) } });
  if (!gasto) {
    res.status(404).json({ error: 'Gasto no encontrado' });
    return;
  }
  res.json(gasto);
});

gastosRouter.post('/', async (req, res) => {
  const resultado = gastoInputSchema.safeParse(req.body);
  if (!resultado.success) {
    res.status(400).json({ error: resultado.error.flatten() });
    return;
  }
  // Prisma espera un DateTime completo; z.iso.date() valida un "YYYY-MM-DD" sin hora.
  const gasto = await prisma.gasto.create({ data: { ...resultado.data, fecha: new Date(resultado.data.fecha) } });
  await registrarCategoriaGasto(gasto.categoria);
  anotarAuditoria(res, { registroId: gasto.id, despues: gasto, descripcion: `Cargó un gasto de ${gasto.categoria}: ${FORMATO_PESOS.format(gasto.monto)}` });
  res.status(201).json(gasto);
});

gastosRouter.put('/:id', async (req, res) => {
  const resultado = gastoInputSchema.partial().safeParse(req.body);
  if (!resultado.success) {
    res.status(400).json({ error: resultado.error.flatten() });
    return;
  }
  const { fecha, ...resto } = resultado.data;
  const antes = await prisma.gasto.findUnique({ where: { id: String(req.params.id) } });
  if (!antes) {
    res.status(404).json({ error: 'Gasto no encontrado' });
    return;
  }
  const gasto = await prisma.gasto.update({
    where: { id: String(req.params.id) },
    // Un gasto que viene de un fijo queda marcado como tocado a mano: los cambios del fijo ya no lo pisan.
    data: { ...resto, ...(fecha ? { fecha: new Date(fecha) } : {}), ...(antes.gastoFijoId ? { editadoAMano: true } : {}) },
  });
  // Si cambió el monto de un mes que no es pasado, el nuevo monto sigue en los meses siguientes sin tocar
  // y pasa a ser el monto del gasto fijo (para los meses nuevos). Corregir un mes pasado no propaga.
  if (gasto.gastoFijoId && gasto.monto !== antes.monto && gasto.fecha >= (await inicioMesActual())) {
    await prisma.gasto.updateMany({
      where: sinTocarDesde(gasto.gastoFijoId, gasto.fecha, false),
      data: { monto: gasto.monto },
    });
    await prisma.gastoFijo.update({ where: { id: gasto.gastoFijoId }, data: { monto: gasto.monto } });
  }
  await registrarCategoriaGasto(gasto.categoria);
  anotarAuditoria(res, { registroId: gasto.id, antes, despues: gasto, descripcion: `Editó un gasto de ${gasto.categoria} (${FORMATO_PESOS.format(gasto.monto)})` });
  res.json(gasto);
});

gastosRouter.delete('/:id', async (req, res) => {
  const antes = await prisma.gasto.delete({ where: { id: String(req.params.id) } });
  anotarAuditoria(res, { registroId: antes.id, antes, descripcion: `Borró un gasto de ${antes.categoria}: ${FORMATO_PESOS.format(antes.monto)}` });
  res.status(204).send();
});
