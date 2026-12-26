import { Router } from 'express';
import { z } from 'zod';
import type { Alumno, ClaseSuelta } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { requiereAutenticacion, requiereRol } from '../middleware/auth.middleware.js';
import { ROLES_GESTION } from '../constants/rolUsuario.constants.js';
import { anotarAuditoria } from '../lib/auditoria.js';

const fechaCorta = (fecha: Date) => fecha.toISOString().slice(0, 10).split('-').reverse().join('/');
import {
  obtenerConfiguracionAnual,
  obtenerConfiguracionGeneral,
  type ConfiguracionAnualConMeses,
} from '../lib/configuracion.js';
import { anioDeFecha, calcularEstadoClase, calcularPrecioClaseVigente, mesDeFecha } from '../lib/clasesSueltas.js';
import { ERROR_FALTA_QUIEN_RECIBIO, faltaQuienRecibio } from '../lib/efectivoRecibido.js';
import { actualizarRecibos, type EstadoDePago } from '../lib/recibos.js';
import { MEDIOS_DE_PAGO, VALORES_MEDIO_DE_PAGO } from '../constants/medioDePago.constants.js';
import { VALORES_RECIBIDO_POR } from '../constants/recibidoPor.constants.js';

export const clasesRouter = Router();

// Una fila por cada vez que alguien viene a una clase suelta (como la hoja Clases).
const claseSueltaInputSchema = z
  .object({
    fecha: z.iso.date(),
    alumnoId: z.uuid('Elegí un alumno'),
    pago: z.boolean(),
    medioDePago: z.enum(VALORES_MEDIO_DE_PAGO).optional(),
    recibidoPor: z.enum(VALORES_RECIBIDO_POR).nullish(), // solo se guarda si es en efectivo
  })
  .refine((d) => !d.pago || !!d.medioDePago, {
    message: 'Si pagó, elegí el medio de pago',
    path: ['medioDePago'],
  });

type ClaseConAlumno = ClaseSuelta & { alumno: Pick<Alumno, 'id' | 'nombreCompleto'> };

const incluirAlumno = { alumno: { select: { id: true, nombreCompleto: true } } };

// Configuración por año, consultada una sola vez por request aunque haya muchas clases.
function crearBuscadorDeConfiguracion() {
  const porAnio = new Map<number, Promise<ConfiguracionAnualConMeses>>();
  return (anio: number) => {
    if (!porAnio.has(anio)) porAnio.set(anio, obtenerConfiguracionAnual(anio));
    return porAnio.get(anio)!;
  };
}

async function aRespuesta(clase: ClaseConAlumno, buscarConfiguracion = crearBuscadorDeConfiguracion()) {
  const fecha = clase.fecha.toISOString().slice(0, 10);
  // Pagada: precio congelado al pagar. Sin pagar: el vigente en Configuración para ese mes/año.
  const precioPorClase = clase.pago
    ? clase.precioPorClase
    : calcularPrecioClaseVigente(await buscarConfiguracion(anioDeFecha(fecha)), clase.mes);
  return {
    ...clase,
    fecha,
    precioPorClase,
    total: precioPorClase,
    cobrado: clase.pago ? precioPorClase : 0,
    estado: calcularEstadoClase(clase, precioPorClase),
  };
}

// Valida el cuerpo y arma los datos a guardar (mes derivado de la fecha, precio congelado si pagó).
async function prepararDatos(cuerpo: unknown, existente?: ClaseSuelta) {
  const resultado = claseSueltaInputSchema.safeParse(cuerpo);
  if (!resultado.success) return { error: resultado.error.flatten() };
  if (faltaQuienRecibio(resultado.data, existente)) return { error: ERROR_FALTA_QUIEN_RECIBIO };

  const { fecha, alumnoId, pago, medioDePago, recibidoPor } = resultado.data;
  const alumno = await prisma.alumno.findUnique({ where: { id: alumnoId }, select: { id: true } });
  if (!alumno) return { error: 'El alumno no existe' };

  const mes = mesDeFecha(fecha);
  let precioPorClase = 0;
  if (pago) {
    const mismoPeriodo = existente?.pago && existente.mes === mes && existente.fecha.toISOString().startsWith(fecha.slice(0, 4));
    precioPorClase = mismoPeriodo
      ? existente.precioPorClase
      : calcularPrecioClaseVigente(await obtenerConfiguracionAnual(anioDeFecha(fecha)), mes);
    // Al pagar el precio queda fijo: no se puede congelar en 0 si falta cargarlo en Configuración.
    if (precioPorClase === 0) {
      return { error: `Falta el precio de la clase suelta de ${mes} ${anioDeFecha(fecha)} en Configuración` };
    }
  }

  return {
    datos: {
      fecha: new Date(fecha),
      mes,
      alumnoId,
      pago,
      medioDePago: pago ? medioDePago : null,
      recibidoPor: pago && medioDePago === MEDIOS_DE_PAGO.EFECTIVO ? (recibidoPor ?? null) : null,
      precioPorClase,
      cobrado: precioPorClase,
    },
  };
}

const estadoDePago = (c: ClaseSuelta): EstadoDePago => ({
  alumnoId: c.alumnoId,
  detalle: `Clase suelta del ${fechaCorta(c.fecha)}`,
  pagado: c.pago ? c.cobrado : 0,
  completo: true,
  fecha: null, // no se guarda cuándo se pagó: el recibo lleva el día en que se registra
  medio: c.medioDePago,
});

// Clases sueltas: el Ayudante también lee y escribe (ver permisos por rol en el README).
clasesRouter.use(requiereAutenticacion);

clasesRouter.get('/', async (req, res) => {
  const anio = req.query.anio ? Number(req.query.anio) : (await obtenerConfiguracionGeneral()).anioActivo;
  if (!Number.isInteger(anio) || anio < 2000) {
    res.status(400).json({ error: 'Año inválido' });
    return;
  }
  const clases = await prisma.claseSuelta.findMany({
    where: { fecha: { gte: new Date(`${anio}-01-01`), lt: new Date(`${anio + 1}-01-01`) } },
    include: incluirAlumno,
    // Como la "Vista ordenada" del Excel: la más nueva arriba.
    orderBy: [{ fecha: 'desc' }, { creadoEn: 'desc' }],
  });
  const buscarConfiguracion = crearBuscadorDeConfiguracion();
  res.json({ anio, clases: await Promise.all(clases.map((c) => aRespuesta(c, buscarConfiguracion))) });
});

clasesRouter.post('/', async (req, res) => {
  const { datos, error } = await prepararDatos(req.body);
  if (error) {
    res.status(400).json({ error });
    return;
  }
  const clase = await prisma.$transaction(async (tx) => {
    const creada = await tx.claseSuelta.create({ data: datos!, include: incluirAlumno });
    await actualizarRecibos(tx, { concepto: 'Clase', id: creada.id }, null, estadoDePago(creada), req.usuario!.nombreUsuario ?? null);
    return creada;
  });
  const { alumno, ...despues } = clase;
  anotarAuditoria(res, {
    registroId: clase.id,
    despues,
    descripcion: `Cargó una clase suelta de ${alumno.nombreCompleto} del ${fechaCorta(clase.fecha)}${clase.pago ? ' (pagada)' : ''}`,
  });
  res.status(201).json(await aRespuesta(clase));
});

clasesRouter.put('/:id', async (req, res) => {
  const existente = await prisma.claseSuelta.findUnique({ where: { id: String(req.params.id) } });
  if (!existente) {
    res.status(404).json({ error: 'Clase no encontrada' });
    return;
  }
  const { datos, error } = await prepararDatos(req.body, existente);
  if (error) {
    res.status(400).json({ error });
    return;
  }
  const clase = await prisma.$transaction(async (tx) => {
    const guardada = await tx.claseSuelta.update({ where: { id: existente.id, pago: existente.pago, cobrado: existente.cobrado }, data: datos!, include: incluirAlumno });
    await actualizarRecibos(tx, { concepto: 'Clase', id: guardada.id }, estadoDePago(existente), estadoDePago(guardada), req.usuario!.nombreUsuario ?? null);
    return guardada;
  });
  const { alumno, ...despues } = clase;
  const accion = clase.pago && !existente.pago ? 'Marcó como pagada' : !clase.pago && existente.pago ? 'Desmarcó el pago de' : 'Editó';
  anotarAuditoria(res, {
    registroId: clase.id,
    antes: existente,
    despues,
    descripcion: `${accion} la clase suelta de ${alumno.nombreCompleto} del ${fechaCorta(clase.fecha)}`,
  });
  res.json(await aRespuesta(clase));
});

// Decisión del usuario (2026-10-15): solo el Admin borra (el Ayudante carga, edita y registra pagos).
clasesRouter.delete('/:id', requiereRol(...ROLES_GESTION), async (req, res) => {
  const existente = await prisma.claseSuelta.findUnique({ where: { id: String(req.params.id) }, include: incluirAlumno });
  if (!existente) {
    res.status(404).json({ error: 'Clase no encontrada' });
    return;
  }
  await prisma.$transaction(async (tx) => {
    await tx.claseSuelta.delete({ where: { id: existente.id } });
    await actualizarRecibos(tx, { concepto: 'Clase', id: existente.id }, estadoDePago(existente), null, req.usuario!.nombreUsuario ?? null);
  });
  const { alumno, ...antes } = existente;
  anotarAuditoria(res, {
    registroId: existente.id,
    antes,
    descripcion: `Borró la clase suelta de ${alumno.nombreCompleto} del ${fechaCorta(existente.fecha)}`,
  });
  res.status(204).send();
});
