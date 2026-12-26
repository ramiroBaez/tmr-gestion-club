import { Router } from 'express';
import { z } from 'zod';
import type { Torneo } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { requiereAutenticacion, requiereRol } from '../middleware/auth.middleware.js';
import { ROLES_GESTION } from '../constants/rolUsuario.constants.js';
import { anotarAuditoria } from '../lib/auditoria.js';

const nombreTorneo = async (torneoId: string) =>
  (await prisma.torneo.findUnique({ where: { id: torneoId }, select: { nombre: true } }))?.nombre ?? torneoId;
import { obtenerConfiguracionGeneral } from '../lib/configuracion.js';
import { cargarInscripciones } from '../lib/inscripciones.js';
import { calcularResumenTorneo, tienePagos } from '../lib/torneos.js';
import { TIPOS_INSCRIPCION_TORNEO, VALORES_TIPO_INSCRIPCION_TORNEO } from '../constants/tipoInscripcionTorneo.constants.js';

export const torneosRouter = Router();

const torneoInputSchema = z
  .object({
    nombre: z.string().trim().min(1, 'El nombre del torneo es obligatorio'),
    tipoInscripcion: z.enum(VALORES_TIPO_INSCRIPCION_TORNEO),
    fecha: z.iso.date(),
    lugar: z.string().trim().min(1, 'El lugar es obligatorio'),
    costoInscripcion: z.number().nonnegative().optional(),
    venceElPago: z.iso.date().optional(),
    cerrado: z.boolean(),
  })
  .refine((d) => d.tipoInscripcion !== TIPOS_INSCRIPCION_TORNEO.POR_CATEGORIA || d.costoInscripcion !== undefined, {
    message: 'Un torneo "Por categoría" necesita un costo de inscripción',
    path: ['costoInscripcion'],
  });

const precioPorEdadInputSchema = z.object({
  torneoId: z.uuid(),
  categoriaEdad: z.string().trim().min(1, 'La categoría de edad es obligatoria'),
  precio: z.number().nonnegative(),
  precioDosCategorias: z.number().nonnegative().optional(),
});

const categoriasEdadSchema = z.object({
  categorias: z.array(z.string().trim().min(1)).min(1, 'Tiene que haber al menos una categoría'),
});

function aRespuestaTorneo(torneo: Torneo, resumen: ReturnType<typeof calcularResumenTorneo>) {
  return {
    ...torneo,
    fecha: torneo.fecha.toISOString().slice(0, 10),
    venceElPago: torneo.venceElPago ? torneo.venceElPago.toISOString().slice(0, 10) : null,
    ...resumen,
  };
}

function aDatosTorneo(datos: z.infer<typeof torneoInputSchema>) {
  return {
    ...datos,
    fecha: new Date(datos.fecha),
    venceElPago: datos.venceElPago ? new Date(datos.venceElPago) : null,
    costoInscripcion: datos.costoInscripcion ?? null,
  };
}

// Torneos y precios: el Ayudante solo lee (ver permisos por rol en el README).
torneosRouter.use(requiereAutenticacion);

// ---- Catálogo de categorías de edad (lista editable de "Precios por edad") ----

torneosRouter.get('/categorias-edad', async (_req, res) => {
  res.json((await obtenerConfiguracionGeneral()).categoriasEdadTorneo);
});

torneosRouter.put('/categorias-edad', requiereRol(...ROLES_GESTION), async (req, res) => {
  const resultado = categoriasEdadSchema.safeParse(req.body);
  if (!resultado.success) {
    res.status(400).json({ error: resultado.error.flatten() });
    return;
  }
  const configuracion = await obtenerConfiguracionGeneral();
  const actualizada = await prisma.configuracionGeneral.update({
    where: { id: configuracion.id },
    data: { categoriasEdadTorneo: [...new Set(resultado.data.categorias)] },
  });
  anotarAuditoria(res, {
    registroId: configuracion.id,
    antes: { categorias: configuracion.categoriasEdadTorneo },
    despues: { categorias: actualizada.categoriasEdadTorneo },
    descripcion: 'Editó las categorías de edad de torneos',
  });
  res.json(actualizada.categoriasEdadTorneo);
});

// ---- Precios por edad (tblPreciosEdad) ----

torneosRouter.get('/precios-edad', async (req, res) => {
  const torneoId = req.query.torneoId ? String(req.query.torneoId) : undefined;
  const precios = await prisma.precioPorEdad.findMany({
    where: torneoId ? { torneoId } : {},
    include: { torneo: { select: { id: true, nombre: true } } },
  });
  const { categoriasEdadTorneo } = await obtenerConfiguracionGeneral();
  const orden = (categoria: string) => {
    const indice = categoriasEdadTorneo.indexOf(categoria);
    return indice === -1 ? Number.MAX_SAFE_INTEGER : indice;
  };
  precios.sort((a, b) => a.torneo.nombre.localeCompare(b.torneo.nombre, 'es') || orden(a.categoriaEdad) - orden(b.categoriaEdad));
  res.json(precios);
});

async function validarPrecio(cuerpo: unknown) {
  const resultado = precioPorEdadInputSchema.safeParse(cuerpo);
  if (!resultado.success) return { error: resultado.error.flatten() as unknown };
  const { categoriasEdadTorneo } = await obtenerConfiguracionGeneral();
  if (!categoriasEdadTorneo.includes(resultado.data.categoriaEdad)) {
    return { error: 'La categoría de edad no está en la lista de categorías' };
  }
  const torneo = await prisma.torneo.findUnique({ where: { id: resultado.data.torneoId } });
  if (!torneo) return { error: 'El torneo no existe' };
  return { datos: { ...resultado.data, precioDosCategorias: resultado.data.precioDosCategorias ?? null } };
}

torneosRouter.post('/precios-edad', requiereRol(...ROLES_GESTION), async (req, res) => {
  const { datos, error } = await validarPrecio(req.body);
  if (error) {
    res.status(400).json({ error });
    return;
  }
  const repetido = await prisma.precioPorEdad.findUnique({
    where: { torneoId_categoriaEdad: { torneoId: datos!.torneoId, categoriaEdad: datos!.categoriaEdad } },
  });
  if (repetido) {
    res.status(409).json({ error: 'Ese torneo ya tiene un precio para esa categoría' });
    return;
  }
  const precio = await prisma.precioPorEdad.create({ data: datos! });
  anotarAuditoria(res, { registroId: precio.id, despues: precio, descripcion: `Cargó el precio de ${precio.categoriaEdad} en ${await nombreTorneo(precio.torneoId)}` });
  res.status(201).json(precio);
});

torneosRouter.put('/precios-edad/:id', requiereRol(...ROLES_GESTION), async (req, res) => {
  const { datos, error } = await validarPrecio(req.body);
  if (error) {
    res.status(400).json({ error });
    return;
  }
  const repetido = await prisma.precioPorEdad.findFirst({
    where: { torneoId: datos!.torneoId, categoriaEdad: datos!.categoriaEdad, id: { not: String(req.params.id) } },
  });
  if (repetido) {
    res.status(409).json({ error: 'Ese torneo ya tiene un precio para esa categoría' });
    return;
  }
  const antes = await prisma.precioPorEdad.findUnique({ where: { id: String(req.params.id) } });
  const precio = await prisma.precioPorEdad.update({ where: { id: String(req.params.id) }, data: datos! });
  anotarAuditoria(res, { registroId: precio.id, antes, despues: precio, descripcion: `Editó el precio de ${precio.categoriaEdad} en ${await nombreTorneo(precio.torneoId)}` });
  res.json(precio);
});

torneosRouter.delete('/precios-edad/:id', requiereRol(...ROLES_GESTION), async (req, res) => {
  const antes = await prisma.precioPorEdad.delete({ where: { id: String(req.params.id) } });
  anotarAuditoria(res, { registroId: antes.id, antes, descripcion: `Borró el precio de ${antes.categoriaEdad} en ${await nombreTorneo(antes.torneoId)}` });
  res.status(204).send();
});

// ---- Torneos (tblTorneos) ----

torneosRouter.get('/', async (_req, res) => {
  const [torneos, inscripciones] = await Promise.all([
    prisma.torneo.findMany({ orderBy: [{ fecha: 'desc' }, { creadoEn: 'desc' }] }),
    cargarInscripciones(),
  ]);
  res.json(
    torneos.map((t) => aRespuestaTorneo(t, calcularResumenTorneo(t, inscripciones.filter((i) => i.torneoId === t.id)))),
  );
});

torneosRouter.post('/', requiereRol(...ROLES_GESTION), async (req, res) => {
  const resultado = torneoInputSchema.safeParse(req.body);
  if (!resultado.success) {
    res.status(400).json({ error: resultado.error.flatten() });
    return;
  }
  const torneo = await prisma.torneo.create({ data: aDatosTorneo(resultado.data) });
  anotarAuditoria(res, { registroId: torneo.id, despues: torneo, descripcion: `Creó el torneo ${torneo.nombre}` });
  res.status(201).json(aRespuestaTorneo(torneo, calcularResumenTorneo(torneo, [])));
});

torneosRouter.put('/:id', requiereRol(...ROLES_GESTION), async (req, res) => {
  const resultado = torneoInputSchema.safeParse(req.body);
  if (!resultado.success) {
    res.status(400).json({ error: resultado.error.flatten() });
    return;
  }
  const antes = await prisma.torneo.findUnique({ where: { id: String(req.params.id) } });
  const torneo = await prisma.torneo.update({ where: { id: String(req.params.id) }, data: aDatosTorneo(resultado.data) });
  const accion = torneo.cerrado && !antes?.cerrado ? 'Cerró' : !torneo.cerrado && antes?.cerrado ? 'Reabrió' : 'Editó';
  anotarAuditoria(res, { registroId: torneo.id, antes, despues: torneo, descripcion: `${accion} el torneo ${torneo.nombre}` });
  const inscripciones = await cargarInscripciones({ torneoId: torneo.id });
  res.json(aRespuestaTorneo(torneo, calcularResumenTorneo(torneo, inscripciones)));
});

// Mismo criterio que con alumnos: no se borra un torneo con pagos registrados (se pierde lo
// recaudado); si sus inscripciones no tienen pagos, se borran junto con él y sus precios.
torneosRouter.delete('/:id', requiereRol(...ROLES_GESTION), async (req, res) => {
  const id = String(req.params.id);
  const inscripciones = await prisma.inscripcion.findMany({ where: { torneoId: id } });
  if (inscripciones.some(tienePagos)) {
    res.status(409).json({ error: 'No se puede eliminar: tiene inscripciones con pagos. Marcalo como cerrado.' });
    return;
  }
  const antes = await prisma.torneo.findUnique({ where: { id } });
  await prisma.$transaction([
    prisma.inscripcion.deleteMany({ where: { torneoId: id } }),
    prisma.torneo.delete({ where: { id } }),
  ]);
  anotarAuditoria(res, {
    registroId: id,
    antes,
    descripcion: `Borró el torneo ${antes?.nombre ?? id}${inscripciones.length ? ` (con ${inscripciones.length} inscripciones sin pagos)` : ''}`,
  });
  res.status(204).send();
});
