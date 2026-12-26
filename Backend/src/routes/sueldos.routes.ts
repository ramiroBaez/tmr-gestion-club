import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requiereAutenticacion, requiereRol } from '../middleware/auth.middleware.js';
import { ROLES_GESTION } from '../constants/rolUsuario.constants.js';
import { anotarAuditoria } from '../lib/auditoria.js';
import { FORMATO_PESOS } from '../constants/formato.constants.js';
import { obtenerConfiguracionGeneral } from '../lib/configuracion.js';
import { indiceMes } from '../lib/pagosCuota.js';
import { calcularTotalesSueldo, incluirRelaciones, type SueldoConEmpleado } from '../lib/sueldos.js';
import { VALORES_MEDIO_DE_PAGO } from '../constants/medioDePago.constants.js';
import { ESTADOS_SUELDO } from '../constants/estadoSueldo.constants.js';

export const sueldosRouter = Router();

// No hay alta/baja manual: las filas del año se generan solas al crear un
// Empleado (ver empleados.routes.ts), igual que en el Excel. Acá solo se
// edita horasTrabajadas/extras/pagado/medioDePago de una fila ya existente.
const sueldoActualizarSchema = z
  .object({
    horasTrabajadas: z.number().nonnegative(),
    // Lista completa de extras del mes (tareas ajenas a las horas); reemplaza a la anterior.
    extras: z
      .array(z.object({ descripcion: z.string().trim().min(1, 'Describí el extra'), monto: z.number().nonnegative() }))
      .max(50)
      .default([]),
    pagado: z.boolean(),
    medioDePago: z.enum(VALORES_MEDIO_DE_PAGO).optional(),
  })
  .refine((d) => !d.pagado || !!d.medioDePago, {
    message: 'Si está pagado, elegí el medio de pago',
    path: ['medioDePago'],
  });

function aRespuesta(sueldo: SueldoConEmpleado) {
  const { empleado, ...resto } = sueldo;
  return { ...resto, ...calcularTotalesSueldo(sueldo), empleado: { id: empleado.id, nombre: empleado.nombre } };
}

// Sueldos son solo de Admin y Jefe, incluso para lectura (ver permisos por rol en el README).
sueldosRouter.use(requiereAutenticacion, requiereRol(...ROLES_GESTION));

sueldosRouter.get('/', async (req, res) => {
  const configuracion = await obtenerConfiguracionGeneral();
  const anio = req.query.anio ? Number(req.query.anio) : configuracion.anioActivo;

  const sueldos = await prisma.sueldo.findMany({
    where: { anio },
    include: incluirRelaciones,
  });
  // Las 12 filas se crean juntas (mismo creadoEn): se ordena por empleado y por mes del año.
  sueldos.sort(
    (a, b) => a.empleado.nombre.localeCompare(b.empleado.nombre, 'es') || indiceMes(a.mes) - indiceMes(b.mes),
  );

  res.json(sueldos.map(aRespuesta));
});

sueldosRouter.put('/:id', async (req, res) => {
  const resultado = sueldoActualizarSchema.safeParse(req.body);
  if (!resultado.success) {
    res.status(400).json({ error: resultado.error.flatten() });
    return;
  }

  const existente = await prisma.sueldo.findUnique({ where: { id: String(req.params.id) }, include: incluirRelaciones });
  if (!existente) {
    res.status(404).json({ error: 'Sueldo no encontrado' });
    return;
  }

  const { horasTrabajadas, extras, pagado, medioDePago } = resultado.data;
  const sueldo = await prisma.sueldo.update({
    where: { id: String(req.params.id) },
    data: {
      horasTrabajadas,
      extras: { deleteMany: {}, create: extras },
      pagado,
      estado: pagado ? ESTADOS_SUELDO.PAGADO : ESTADOS_SUELDO.PENDIENTE,
      // "Cuando le pagues, tildá 'Pagado' y la fecha se pone sola" (Excel).
      fechaPago: pagado ? (existente.fechaPago ?? new Date()) : null,
      medioDePago: pagado ? medioDePago : null,
      // Al pagar se congelan los valores vigentes del empleado; si ya estaba pagado, se mantienen.
      ...(pagado && !existente.pagado
        ? { valorHora: existente.empleado.valorHora }
        : {}),
    },
    include: incluirRelaciones,
  });

  const { empleado: _empleadoAntes, ...antes } = existente;
  const { empleado: _empleadoDespues, ...despues } = sueldo;
  const { totalAPagar: total } = calcularTotalesSueldo(sueldo);
  const deQuien = `el sueldo de ${existente.mes} ${existente.anio} de ${existente.empleado.nombre}`;
  const descripcion =
    pagado && !existente.pagado
      ? `Pagó ${deQuien} (${FORMATO_PESOS.format(total)}, ${sueldo.medioDePago})`
      : !pagado && existente.pagado
        ? `Desmarcó el pago de ${deQuien}`
        : `Editó ${deQuien}`;
  anotarAuditoria(res, { registroId: sueldo.id, antes, despues, descripcion });

  res.json(aRespuesta(sueldo));
});
