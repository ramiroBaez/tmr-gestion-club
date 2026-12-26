import { Router } from 'express';
import { z } from 'zod';
import type { Inscripcion, Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { requiereAutenticacion, requiereRol } from '../middleware/auth.middleware.js';
import { ROLES_GESTION } from '../constants/rolUsuario.constants.js';
import { anotarAuditoria } from '../lib/auditoria.js';
import { FORMATO_PESOS } from '../constants/formato.constants.js';

// "Pérez, Juan en Torneo X" para las descripciones del registro de auditoría.
async function describirInscripcion(i: { alumnoId: string; torneoId: string }) {
  const [alumno, torneo] = await Promise.all([
    prisma.alumno.findUnique({ where: { id: i.alumnoId }, select: { nombreCompleto: true } }),
    prisma.torneo.findUnique({ where: { id: i.torneoId }, select: { nombre: true } }),
  ]);
  return `${alumno?.nombreCompleto ?? i.alumnoId} en ${torneo?.nombre ?? i.torneoId}`;
}
import { obtenerConfiguracionGeneral } from '../lib/configuracion.js';
import { cargarInscripciones } from '../lib/inscripciones.js';
import { calcularMontoAPagar, tienePagos } from '../lib/torneos.js';
import { actualizarRecibos, type EstadoDePago } from '../lib/recibos.js';
import { TIPOS_INSCRIPCION_TORNEO } from '../constants/tipoInscripcionTorneo.constants.js';

export const inscripcionesRouter = Router();

const inscripcionInputSchema = z
  .object({
    torneoId: z.uuid('Elegí un torneo'),
    alumnoId: z.uuid('Elegí un alumno'),
    categoriaEdad1: z.string().trim().min(1).optional(),
    categoriaEdad2: z.string().trim().min(1).optional(),
    pagoTotal: z.boolean(),
    pagoParcial: z.number().nonnegative().optional(),
    fechaPago: z.iso.date().optional(),
  })
  .refine((d) => !d.categoriaEdad2 || !!d.categoriaEdad1, {
    message: 'Para anotarlo en una 2ª categoría primero elegí la 1ª',
    path: ['categoriaEdad2'],
  })
  .refine((d) => !d.categoriaEdad2 || d.categoriaEdad2 !== d.categoriaEdad1, {
    message: 'La 2ª categoría tiene que ser distinta de la 1ª',
    path: ['categoriaEdad2'],
  });

// Valida el cuerpo contra el torneo y arma los datos a guardar (monto congelado al primer pago).
async function prepararDatos(cuerpo: unknown, existente?: Inscripcion) {
  const resultado = inscripcionInputSchema.safeParse(cuerpo);
  if (!resultado.success) return { status: 400, error: resultado.error.flatten() as unknown };
  const d = resultado.data;

  const [torneo, alumno, precios, { categoriasEdadTorneo }] = await Promise.all([
    prisma.torneo.findUnique({ where: { id: d.torneoId } }),
    prisma.alumno.findUnique({ where: { id: d.alumnoId }, select: { id: true } }),
    prisma.precioPorEdad.findMany({ where: { torneoId: d.torneoId } }),
    obtenerConfiguracionGeneral(),
  ]);
  if (!torneo) return { status: 400, error: 'El torneo no existe' };
  if (!alumno) return { status: 400, error: 'El alumno no existe' };
  // Como la validación del Excel (lista "ListaTorneosActivos"): solo se inscribe a torneos activos.
  // Decisión del usuario: en un torneo cerrado sí se pueden seguir registrando pagos.
  if (torneo.cerrado && existente?.torneoId !== torneo.id) {
    return { status: 400, error: 'El torneo está cerrado: no se pueden inscribir alumnos nuevos' };
  }

  const repetida = await prisma.inscripcion.findFirst({
    where: { torneoId: d.torneoId, alumnoId: d.alumnoId, ...(existente ? { id: { not: existente.id } } : {}) },
  });
  if (repetida) return { status: 409, error: 'Ese alumno ya está inscripto en ese torneo' };

  // En torneos "Por categoría" no se pide categoría de edad.
  const porEdad = torneo.tipoInscripcion === TIPOS_INSCRIPCION_TORNEO.POR_EDAD;
  const categoriaEdad1 = porEdad ? (d.categoriaEdad1 ?? null) : null;
  const categoriaEdad2 = porEdad ? (d.categoriaEdad2 ?? null) : null;
  for (const categoria of [categoriaEdad1, categoriaEdad2]) {
    if (categoria && !categoriasEdadTorneo.includes(categoria)) {
      return { status: 400, error: `La categoría "${categoria}" no está en la lista de categorías de edad` };
    }
  }

  // Monto: se mantiene el congelado si ya había pagos y no cambió la inscripción (torneo o
  // categorías); si no, el vigente del torneo.
  const mismaInscripcion =
    existente &&
    existente.torneoId === d.torneoId &&
    existente.categoriaEdad1 === categoriaEdad1 &&
    existente.categoriaEdad2 === categoriaEdad2;
  const montoAPagar =
    mismaInscripcion && tienePagos(existente)
      ? existente.montoAPagar
      : calcularMontoAPagar(torneo, categoriaEdad1, categoriaEdad2, precios);

  const pagoParcial = d.pagoTotal ? null : (d.pagoParcial ?? null);
  if (pagoParcial !== null && pagoParcial > montoAPagar) {
    return { status: 400, error: 'El pago parcial no puede superar el monto a pagar; si pagó todo, marcá "Pagó todo"' };
  }

  return {
    datos: {
      torneoId: d.torneoId,
      alumnoId: d.alumnoId,
      categoriaEdad1,
      categoriaEdad2,
      montoAPagar,
      pagoTotal: d.pagoTotal,
      pagoParcial,
      // Como el Excel: con "Pagó todo" la fecha se completa sola con hoy (y se puede corregir).
      fechaPago: d.pagoTotal ? (d.fechaPago ? new Date(d.fechaPago) : (existente?.fechaPago ?? new Date())) : null,
    },
  };
}

async function responderInscripcion(id: string) {
  const [inscripcion] = await cargarInscripciones({ id });
  return inscripcion;
}

async function estadoDePago(tx: Prisma.TransactionClient, i: Inscripcion): Promise<EstadoDePago> {
  const { nombre } = await tx.torneo.findUniqueOrThrow({ where: { id: i.torneoId }, select: { nombre: true } });
  return {
    alumnoId: i.alumnoId,
    detalle: `Inscripción a ${nombre}`,
    pagado: i.pagoTotal ? i.montoAPagar : (i.pagoParcial ?? 0),
    completo: i.pagoTotal,
    fecha: i.fechaPago, // null en los pagos parciales: el recibo lleva el día en que se registra
    medio: null, // en torneos no se carga el medio de pago
  };
}

// Inscripciones: el Ayudante tiene acceso completo (decisión del usuario).
inscripcionesRouter.use(requiereAutenticacion);

inscripcionesRouter.get('/', async (req, res) => {
  const torneoId = req.query.torneoId ? String(req.query.torneoId) : undefined;
  res.json(await cargarInscripciones(torneoId ? { torneoId } : {}));
});

inscripcionesRouter.post('/', async (req, res) => {
  const { datos, status, error } = await prepararDatos(req.body);
  if (error) {
    res.status(status!).json({ error });
    return;
  }
  const inscripcion = await prisma.$transaction(async (tx) => {
    const creada = await tx.inscripcion.create({ data: datos! });
    await actualizarRecibos(tx, { concepto: 'Torneo', id: creada.id }, null, await estadoDePago(tx, creada), req.usuario!.nombreUsuario ?? null);
    return creada;
  });
  anotarAuditoria(res, { registroId: inscripcion.id, despues: inscripcion, descripcion: `Inscribió a ${await describirInscripcion(inscripcion)}` });
  res.status(201).json(await responderInscripcion(inscripcion.id));
});

inscripcionesRouter.put('/:id', async (req, res) => {
  const existente = await prisma.inscripcion.findUnique({ where: { id: String(req.params.id) } });
  if (!existente) {
    res.status(404).json({ error: 'Inscripción no encontrada' });
    return;
  }
  const { datos, status, error } = await prepararDatos(req.body, existente);
  if (error) {
    res.status(status!).json({ error });
    return;
  }
  const actualizada = await prisma.$transaction(async (tx) => {
    const guardada = await tx.inscripcion.update({ where: { id: existente.id, pagoTotal: existente.pagoTotal, pagoParcial: existente.pagoParcial }, data: datos! });
    await actualizarRecibos(tx, { concepto: 'Torneo', id: guardada.id }, await estadoDePago(tx, existente), await estadoDePago(tx, guardada), req.usuario!.nombreUsuario ?? null);
    return guardada;
  });
  const pagoAntes = existente.pagoTotal ? existente.montoAPagar : (existente.pagoParcial ?? 0);
  const pagoDespues = actualizada.pagoTotal ? actualizada.montoAPagar : (actualizada.pagoParcial ?? 0);
  const quien = await describirInscripcion(actualizada);
  anotarAuditoria(res, {
    registroId: actualizada.id,
    antes: existente,
    despues: actualizada,
    descripcion:
      pagoDespues !== pagoAntes
        ? `Registró el pago de la inscripción de ${quien}: ${FORMATO_PESOS.format(pagoAntes)} → ${FORMATO_PESOS.format(pagoDespues)}`
        : `Editó la inscripción de ${quien}`,
  });
  res.json(await responderInscripcion(existente.id));
});

// Decisión del usuario (2026-10-15): solo el Admin borra (el Ayudante carga, edita y registra pagos).
inscripcionesRouter.delete('/:id', requiereRol(...ROLES_GESTION), async (req, res) => {
  const existente = await prisma.inscripcion.findUnique({ where: { id: String(req.params.id) } });
  if (!existente) {
    res.status(404).json({ error: 'Inscripción no encontrada' });
    return;
  }
  await prisma.$transaction(async (tx) => {
    await tx.inscripcion.delete({ where: { id: existente.id } });
    await actualizarRecibos(tx, { concepto: 'Torneo', id: existente.id }, await estadoDePago(tx, existente), null, req.usuario!.nombreUsuario ?? null);
  });
  anotarAuditoria(res, { registroId: existente.id, antes: existente, descripcion: `Borró la inscripción de ${await describirInscripcion(existente)}` });
  res.status(204).send();
});
