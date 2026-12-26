import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requiereAutenticacion, requiereRol } from '../middleware/auth.middleware.js';
import { ROLES_GESTION } from '../constants/rolUsuario.constants.js';
import { anotarAuditoria } from '../lib/auditoria.js';
import { FORMATO_PESOS } from '../constants/formato.constants.js';
import { obtenerConfiguracionGeneral } from '../lib/configuracion.js';
import { VALORES_MES } from '../constants/mes.constants.js';
import { ESTADOS_SUELDO } from '../constants/estadoSueldo.constants.js';

export const empleadosRouter = Router();

const empleadoInputSchema = z.object({
  nombre: z.string().min(1, 'El nombre es obligatorio'),
  valorHora: z.number().nonnegative(),
  activo: z.boolean(),
});

// Sueldos/Empleados son solo de Admin y Jefe, incluso para lectura (ver permisos por rol en el README).
empleadosRouter.use(requiereAutenticacion, requiereRol(...ROLES_GESTION));

empleadosRouter.get('/', async (_req, res) => {
  const empleados = await prisma.empleado.findMany({ orderBy: { nombre: 'asc' } });
  res.json(empleados);
});

empleadosRouter.get('/:id', async (req, res) => {
  const empleado = await prisma.empleado.findUnique({ where: { id: String(req.params.id) } });
  if (!empleado) {
    res.status(404).json({ error: 'Empleado no encontrado' });
    return;
  }
  res.json(empleado);
});

empleadosRouter.post('/', async (req, res) => {
  const resultado = empleadoInputSchema.safeParse(req.body);
  if (!resultado.success) {
    res.status(400).json({ error: resultado.error.flatten() });
    return;
  }

  // Como en el Excel: al alta de un empleado, sus 12 meses del año activo quedan
  // precargados (valor de la hora en snapshot), no se cargan uno por uno.
  const configuracion = await obtenerConfiguracionGeneral();
  const empleado = await prisma.$transaction(async (tx) => {
    const nuevoEmpleado = await tx.empleado.create({ data: resultado.data });
    await tx.sueldo.createMany({
      data: VALORES_MES.map((mes) => ({
        empleadoId: nuevoEmpleado.id,
        anio: configuracion.anioActivo,
        mes,
        valorHora: nuevoEmpleado.valorHora,
        estado: ESTADOS_SUELDO.PENDIENTE,
      })),
    });
    return nuevoEmpleado;
  });

  anotarAuditoria(res, { registroId: empleado.id, despues: empleado, descripcion: `Alta del empleado ${empleado.nombre} (con sus 12 sueldos del año)` });
  res.status(201).json(empleado);
});

empleadosRouter.put('/:id', async (req, res) => {
  const resultado = empleadoInputSchema.partial().safeParse(req.body);
  if (!resultado.success) {
    res.status(400).json({ error: resultado.error.flatten() });
    return;
  }
  const antes = await prisma.empleado.findUnique({ where: { id: String(req.params.id) } });
  const empleado = await prisma.empleado.update({ where: { id: String(req.params.id) }, data: resultado.data });
  anotarAuditoria(res, { registroId: empleado.id, antes, despues: empleado, descripcion: `Editó al empleado ${empleado.nombre}` });
  res.json(empleado);
});

empleadosRouter.delete('/:id', async (req, res) => {
  const antes = await prisma.empleado.delete({ where: { id: String(req.params.id) } });
  anotarAuditoria(res, { registroId: antes.id, antes, descripcion: `Borró al empleado ${antes.nombre}` });
  res.status(204).send();
});
