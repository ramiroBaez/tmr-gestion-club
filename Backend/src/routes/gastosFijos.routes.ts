import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requiereAutenticacion, requiereRol } from '../middleware/auth.middleware.js';
import { ROLES_GESTION } from '../constants/rolUsuario.constants.js';
import { anotarAuditoria } from '../lib/auditoria.js';
import { FORMATO_PESOS } from '../constants/formato.constants.js';
import { VALORES_MES } from '../constants/mes.constants.js';
import { obtenerConfiguracionGeneral, obtenerMesActual, registrarCategoriaGasto } from '../lib/configuracion.js';
import { generarMesesDelFijo, inicioMesActual, sinTocarDesde } from '../lib/gastosFijos.js';
import { indiceMes } from '../lib/pagosCuota.js';

export const gastosFijosRouter = Router();

const gastoFijoInputSchema = z.object({
  categoria: z.string().trim().min(1, 'La categoría es obligatoria'),
  detalle: z.string().trim().optional(),
  monto: z.number().nonnegative(),
  activo: z.boolean().default(true),
  // Solo al crear: primer mes que se genera del año activo (por defecto, el mes actual).
  desdeMes: z.enum(VALORES_MES).optional(),
});

gastosFijosRouter.use(requiereAutenticacion, requiereRol(...ROLES_GESTION));

gastosFijosRouter.get('/', async (_req, res) => {
  res.json(await prisma.gastoFijo.findMany({ orderBy: [{ activo: 'desc' }, { categoria: 'asc' }] }));
});

gastosFijosRouter.post('/', async (req, res) => {
  const resultado = gastoFijoInputSchema.safeParse(req.body);
  if (!resultado.success) {
    res.status(400).json({ error: resultado.error.flatten() });
    return;
  }
  const { desdeMes, ...datos } = resultado.data;
  const { anioActivo } = await obtenerConfiguracionGeneral();
  const fijo = await prisma.gastoFijo.create({ data: { ...datos, detalle: datos.detalle || null } });
  if (fijo.activo) await generarMesesDelFijo(fijo, anioActivo, indiceMes(desdeMes ?? obtenerMesActual()));
  await registrarCategoriaGasto(fijo.categoria);
  anotarAuditoria(res, {
    registroId: fijo.id,
    despues: fijo,
    descripcion: `Creó el gasto fijo ${fijo.categoria} (${FORMATO_PESOS.format(fijo.monto)} por mes, con sus meses del año)`,
  });
  res.status(201).json(fijo);
});

// Cambios al gasto fijo: se reflejan desde el mes actual en los meses que nadie tocó a mano.
gastosFijosRouter.put('/:id', async (req, res) => {
  const resultado = gastoFijoInputSchema.omit({ desdeMes: true }).partial().safeParse(req.body);
  if (!resultado.success) {
    res.status(400).json({ error: resultado.error.flatten() });
    return;
  }
  const id = String(req.params.id);
  const antes = await prisma.gastoFijo.findUnique({ where: { id } });
  if (!antes) {
    res.status(404).json({ error: 'Gasto fijo no encontrado' });
    return;
  }
  const { anioActivo } = await obtenerConfiguracionGeneral();
  const desde = await inicioMesActual();
  const { detalle, ...resto } = resultado.data;
  const fijo = await prisma.gastoFijo.update({
    where: { id },
    data: { ...resto, ...(detalle === undefined ? {} : { detalle: detalle || null }) },
  });

  if (fijo.activo) {
    await prisma.gasto.updateMany({
      where: sinTocarDesde(id, desde, true),
      data: { categoria: fijo.categoria, detalle: fijo.detalle, monto: fijo.monto },
    });
    await generarMesesDelFijo(fijo, anioActivo, indiceMes(obtenerMesActual()));
  } else if (antes.activo) {
    // Se desactiva: el mes actual queda, los siguientes sin tocar se quitan.
    await prisma.gasto.deleteMany({ where: sinTocarDesde(id, desde, false) });
  }
  await registrarCategoriaGasto(fijo.categoria);
  anotarAuditoria(res, {
    registroId: fijo.id,
    antes,
    despues: fijo,
    descripcion: `Editó el gasto fijo ${fijo.categoria} (${FORMATO_PESOS.format(fijo.monto)} por mes)`,
  });
  res.json(fijo);
});

// Borrar: los meses ya cargados quedan como gastos comunes; los futuros sin tocar se quitan.
gastosFijosRouter.delete('/:id', async (req, res) => {
  const id = String(req.params.id);
  const existente = await prisma.gastoFijo.findUnique({ where: { id } });
  if (!existente) {
    res.status(404).json({ error: 'Gasto fijo no encontrado' });
    return;
  }
  const desde = await inicioMesActual();
  await prisma.gasto.deleteMany({ where: sinTocarDesde(id, desde, false) });
  const antes = await prisma.gastoFijo.delete({ where: { id } });
  anotarAuditoria(res, { registroId: antes.id, antes, descripcion: `Borró el gasto fijo ${antes.categoria}` });
  res.status(204).send();
});
