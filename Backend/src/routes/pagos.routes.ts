import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requiereAutenticacion, requiereRol } from '../middleware/auth.middleware.js';
import { ROLES_GESTION, esRolDeGestion } from '../constants/rolUsuario.constants.js';
import { ACCIONES_AUDITORIA, anotarAuditoria } from '../lib/auditoria.js';
import { FORMATO_PESOS } from '../constants/formato.constants.js';
import {
  obtenerConfiguracionAnual,
  obtenerConfiguracionGeneral,
} from '../lib/configuracion.js';
import {
  aRespuestaCuota,
  calcularActivoEseMes,
  calcularCuotaVigente,
  completarCuotasSiEsElAnioActivo,
  indiceMes,
} from '../lib/pagosCuota.js';
import { MEDIOS_DE_PAGO, VALORES_MEDIO_DE_PAGO } from '../constants/medioDePago.constants.js';
import { VALORES_RECIBIDO_POR } from '../constants/recibidoPor.constants.js';
import { ERROR_FALTA_QUIEN_RECIBIO, faltaQuienRecibio } from '../lib/efectivoRecibido.js';
import { calcularPrecioClaseVigente } from '../lib/clasesSueltas.js';
import { actualizarRecibos, type EstadoDePago } from '../lib/recibos.js';
import { TIPOS_CUOTA } from '../constants/tipoCuota.constants.js';

export const pagosRouter = Router();

// No hay alta/baja manual: las 12 cuotas de cada alumno se generan solas (como la hoja Pagos).
// Acá solo se marca Pagó (fecha + medio) y No vino.
const pagoCuotaActualizarSchema = z
  .object({
    pago: z.boolean(),
    fechaPago: z.iso.date().optional(),
    medioDePago: z.enum(VALORES_MEDIO_DE_PAGO).optional(),
    recibidoPor: z.enum(VALORES_RECIBIDO_POR).nullish(), // solo se guarda si es en efectivo
    // Pago por clases: cantidad de clases; sin esto, es el mes entero.
    clasesPagadas: z.number().int().positive('Indicá cuántas clases pagó').max(31).nullish(),
    noVino: z.boolean(),
  })
  .refine((d) => !d.pago || !!d.medioDePago, {
    message: 'Si pagó, elegí el medio de pago',
    path: ['medioDePago'],
  });

const incluirAlumno = { alumno: { select: { id: true, nombreCompleto: true, telefono: true, esFamiliar: true } } };

type CambioCuota = z.infer<typeof pagoCuotaActualizarSchema>;

const buscarCuota = (id: string) => prisma.pagoCuota.findUnique({ where: { id }, include: { alumno: true } });
type CuotaExistente = NonNullable<Awaited<ReturnType<typeof buscarCuota>>>;

// Pagar por clases necesita el precio de la clase suelta de ese mes cargado en Configuración.
async function falloPagoPorClases(existente: CuotaExistente, clasesPagadas: number | null | undefined) {
  if (!clasesPagadas) return null;
  const precio = calcularPrecioClaseVigente(await obtenerConfiguracionAnual(existente.anio), existente.mes);
  return precio > 0 ? null : `Falta cargar el precio de la clase suelta de ${existente.mes} en Configuración`;
}

const estadoDePago = (c: Pick<CuotaExistente, 'alumnoId' | 'mes' | 'anio' | 'pago' | 'cobrado' | 'fechaPago' | 'medioDePago' | 'clasesPagadas'>): EstadoDePago => ({
  alumnoId: c.alumnoId,
  detalle: `Cuota de ${c.mes} ${c.anio}${c.clasesPagadas ? ` (${c.clasesPagadas} ${c.clasesPagadas === 1 ? 'clase' : 'clases'})` : ''}`,
  pagado: c.pago ? c.cobrado : 0,
  completo: true,
  fecha: c.fechaPago,
  medio: c.medioDePago,
});

// Marcar/desmarcar Pagó y No vino. La usan el PUT del Admin y los cobros desde Cobrar (Ayudante),
// así el monto congelado, la fecha y "Activo ese mes" se calculan siempre igual.
async function aplicarCambioCuota(existente: CuotaExistente, datos: CambioCuota, usuario: string | null) {
  const { pago, fechaPago, medioDePago, noVino } = datos;
  const clasesPagadas = pago ? (datos.clasesPagadas ?? null) : null;
  const configuracion = await obtenerConfiguracionAnual(existente.anio);
  const precioClase = calcularPrecioClaseVigente(configuracion, existente.mes);
  // Se congela al pagar; si ya estaba pagada de la misma forma, se mantiene el monto congelado.
  // Mes entero = cuota vigente del alumno; por clases = cantidad × precio de la clase suelta del mes.
  const mismaForma = existente.pago && existente.clasesPagadas === clasesPagadas;
  const montoCuota = mismaForma
    ? existente.cuota
    : clasesPagadas !== null
      ? clasesPagadas * precioClase
      : calcularCuotaVigente(configuracion, existente.mes, existente.alumno.esFamiliar, existente);

  const cambio = {
      pago,
      // Como en el Excel la fecha se completa sola con hoy, pero se puede corregir (decisión del usuario).
      fechaPago: pago ? (fechaPago ? new Date(fechaPago) : (existente.fechaPago ?? new Date())) : null,
      medioDePago: pago ? medioDePago : null,
      recibidoPor: pago && medioDePago === MEDIOS_DE_PAGO.EFECTIVO ? (datos.recibidoPor ?? null) : null,
      cuota: pago ? montoCuota : 0,
      cobrado: pago ? montoCuota : 0,
      clasesPagadas,
      noVino,
      // Al tildar/destildar "No vino" se recalcula "Activo ese mes" de esa fila.
      activoEseMes:
        noVino !== existente.noVino
          ? calcularActivoEseMes(existente.alumno, existente.anio, existente.mes, noVino)
          : existente.activoEseMes,
  };
  // Con el pago que se leyó en el filtro: si dos personas registran lo mismo a la vez, entra uno solo (y un solo recibo).
  const cuota = await prisma.$transaction(async (tx) => {
    const guardada = await tx.pagoCuota.update({
      where: { id: existente.id, pago: existente.pago, cobrado: existente.cobrado },
      data: cambio,
      include: incluirAlumno,
    });
    await actualizarRecibos(tx, { concepto: 'Cuota', id: guardada.id }, estadoDePago(existente), estadoDePago(guardada), usuario);
    return guardada;
  });

  const { alumno: _alumnoAntes, ...antes } = existente;
  const { alumno: _alumnoDespues, ...despues } = cuota;
  const deQuien = `la cuota de ${existente.mes} ${existente.anio} de ${existente.alumno.nombreCompleto}`;
  const descripcion =
    pago && !existente.pago
      ? `Marcó como pagada ${deQuien} (${FORMATO_PESOS.format(cuota.cobrado)}, ${cuota.medioDePago}${cuota.recibidoPor ? `, recibió ${cuota.recibidoPor}` : ''}${cuota.clasesPagadas ? `, por ${cuota.clasesPagadas} clases` : ''})`
      : !pago && existente.pago
        ? `Desmarcó el pago de ${deQuien} (era ${FORMATO_PESOS.format(existente.cobrado)})`
        : noVino !== existente.noVino
          ? `${noVino ? 'Marcó' : 'Desmarcó'} "No vino" en ${deQuien}`
          : `Editó ${deQuien}`;

  return { cuota, configuracion, antes, despues, descripcion };
}

// ---- Cobros desde la página Cobrar (Admin y Ayudante) ----
// Decisión del usuario (2026-10-15): a veces la cuota se le paga directamente al Ayudante, así que
// desde Cobrar puede registrar el pago. Solo registrar: no ve la hoja Cuotas ni edita "No vino".
// Puede deshacer un pago solo si lo registró él, ese mismo día (hora argentina) y nadie tocó la
// cuota después; si no, lo corrige el Admin. Quién registró qué sale del registro de auditoría.

const registrarPagoSchema = z.object({
  medioDePago: z.enum(VALORES_MEDIO_DE_PAGO, { error: 'Elegí el medio de pago' }),
  recibidoPor: z.enum(VALORES_RECIBIDO_POR).nullish(),
  clasesPagadas: z.number().int().positive('Indicá cuántas clases pagó').max(31).nullish(),
  fechaPago: z.iso.date().optional(),
});

// "YYYY-MM-DD" del día en Argentina (el servidor puede estar en otro huso horario).
const FORMATO_DIA_ARGENTINA = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' });
const diaArgentina = (fecha: Date) => FORMATO_DIA_ARGENTINA.format(fecha);

const ultimoMovimientoDe = (cuotaId: string) =>
  prisma.registroAuditoria.findFirst({ where: { registroId: cuotaId }, orderBy: { fecha: 'desc' } });

// El Admin y el Jefe siempre pueden; el Ayudante, solo sobre su propio registro de hoy y si es lo último que pasó.
function puedeDeshacer(
  ultimo: { accion: string; usuarioId: string | null; fecha: Date } | null,
  usuario: NonNullable<Express.Request['usuario']>,
) {
  if (esRolDeGestion(usuario.rol)) return true;
  return (
    !!ultimo &&
    ultimo.accion === ACCIONES_AUDITORIA.REGISTRAR_PAGO &&
    ultimo.usuarioId === usuario.usuarioId &&
    diaArgentina(ultimo.fecha) === diaArgentina(new Date())
  );
}

// Pagos de cuotas registrados hoy desde Cobrar: el Ayudante ve los suyos; el Admin y el Jefe, los de todos.
pagosRouter.get('/cobros/hoy', requiereAutenticacion, async (req, res) => {
  const usuario = req.usuario!;
  const hoy = diaArgentina(new Date());
  const registros = (
    await prisma.registroAuditoria.findMany({
      where: {
        accion: ACCIONES_AUDITORIA.REGISTRAR_PAGO,
        fecha: { gte: new Date(Date.now() - 36 * 60 * 60 * 1000) },
        ...(esRolDeGestion(usuario.rol) ? {} : { usuarioId: usuario.usuarioId }),
      },
      orderBy: { fecha: 'desc' },
    })
  ).filter((r) => diaArgentina(r.fecha) === hoy && r.registroId);

  const cobros = [];
  for (const registro of registros) {
    const cuota = await prisma.pagoCuota.findUnique({ where: { id: registro.registroId! }, include: incluirAlumno });
    if (!cuota) continue;
    const ultimo = await ultimoMovimientoDe(cuota.id);
    // Solo los que siguen vigentes: si después se deshizo o se editó, ya no es "un pago registrado hoy".
    if (ultimo?.id !== registro.id || !cuota.pago) continue;
    cobros.push({
      cuotaId: cuota.id,
      alumno: { id: cuota.alumno.id, nombreCompleto: cuota.alumno.nombreCompleto },
      anio: cuota.anio,
      mes: cuota.mes,
      monto: cuota.cobrado,
      medioDePago: cuota.medioDePago,
      recibidoPor: cuota.recibidoPor,
      registradoPor: registro.nombreUsuario,
      registradoEn: registro.fecha,
      puedeDeshacer: puedeDeshacer(ultimo, usuario),
    });
  }
  res.json(cobros);
});

pagosRouter.post('/:id/registrar-pago', requiereAutenticacion, async (req, res) => {
  const resultado = registrarPagoSchema.safeParse(req.body);
  if (!resultado.success) {
    res.status(400).json({ error: resultado.error.flatten() });
    return;
  }
  const existente = await buscarCuota(String(req.params.id));
  if (!existente) {
    res.status(404).json({ error: 'Cuota no encontrada' });
    return;
  }
  if (existente.pago) {
    res.status(409).json({ error: 'Esa cuota ya figura como pagada' });
    return;
  }
  if (faltaQuienRecibio({ ...resultado.data, pago: true })) {
    res.status(400).json({ error: ERROR_FALTA_QUIEN_RECIBIO });
    return;
  }
  if (existente.noVino || !existente.activoEseMes) {
    res.status(409).json({ error: 'El alumno no estaba activo ese mes: no hay cuota para cobrar' });
    return;
  }
  if (existente.tipoCuota === TIPOS_CUOTA.EXENTA) {
    res.status(409).json({ error: 'El alumno está exento de la cuota: no hay nada para cobrar' });
    return;
  }

  const falloClases = await falloPagoPorClases(existente, resultado.data.clasesPagadas);
  if (falloClases) {
    res.status(409).json({ error: falloClases });
    return;
  }
  const { cuota, configuracion, antes, despues, descripcion } = await aplicarCambioCuota(existente, {
    pago: true,
    medioDePago: resultado.data.medioDePago,
    recibidoPor: resultado.data.recibidoPor,
    clasesPagadas: resultado.data.clasesPagadas,
    fechaPago: resultado.data.fechaPago,
    noVino: existente.noVino,
  }, req.usuario!.nombreUsuario ?? null);
  anotarAuditoria(res, { accion: ACCIONES_AUDITORIA.REGISTRAR_PAGO, registroId: cuota.id, antes, despues, descripcion });
  res.json(aRespuestaCuota(cuota, configuracion));
});

pagosRouter.post('/:id/deshacer-pago', requiereAutenticacion, async (req, res) => {
  const existente = await buscarCuota(String(req.params.id));
  if (!existente) {
    res.status(404).json({ error: 'Cuota no encontrada' });
    return;
  }
  if (!existente.pago) {
    res.status(409).json({ error: 'Esa cuota no figura como pagada' });
    return;
  }
  if (!puedeDeshacer(await ultimoMovimientoDe(existente.id), req.usuario!)) {
    res.status(403).json({
      error: 'Solo podés deshacer un pago que registraste vos hoy. Para corregirlo, avisale al Admin.',
    });
    return;
  }

  const { cuota, configuracion, antes, despues, descripcion } = await aplicarCambioCuota(existente, {
    pago: false,
    noVino: existente.noVino,
  }, req.usuario!.nombreUsuario ?? null);
  anotarAuditoria(res, { accion: ACCIONES_AUDITORIA.DESHACER_PAGO, registroId: cuota.id, antes, despues, descripcion });
  res.json(aRespuestaCuota(cuota, configuracion));
});

// Cuotas son solo de Admin y Jefe, incluso para lectura (ver permisos por rol en el README).
pagosRouter.use(requiereAutenticacion, requiereRol(...ROLES_GESTION));

pagosRouter.get('/', async (req, res) => {
  const general = await obtenerConfiguracionGeneral();
  const anio = req.query.anio ? Number(req.query.anio) : general.anioActivo;
  if (!Number.isInteger(anio) || anio < 2000) {
    res.status(400).json({ error: 'Año inválido' });
    return;
  }

  await completarCuotasSiEsElAnioActivo(anio);
  const configuracion = await obtenerConfiguracionAnual(anio);

  const cuotas = await prisma.pagoCuota.findMany({ where: { anio }, include: incluirAlumno });
  cuotas.sort(
    (a, b) => a.alumno.nombreCompleto.localeCompare(b.alumno.nombreCompleto, 'es') || indiceMes(a.mes) - indiceMes(b.mes),
  );

  res.json({ anio, cuotas: cuotas.map((c) => aRespuestaCuota(c, configuracion)) });
});

pagosRouter.put('/:id', async (req, res) => {
  const resultado = pagoCuotaActualizarSchema.safeParse(req.body);
  if (!resultado.success) {
    res.status(400).json({ error: resultado.error.flatten() });
    return;
  }

  const existente = await buscarCuota(String(req.params.id));
  if (!existente) {
    res.status(404).json({ error: 'Cuota no encontrada' });
    return;
  }

  if (faltaQuienRecibio(resultado.data, existente)) {
    res.status(400).json({ error: ERROR_FALTA_QUIEN_RECIBIO });
    return;
  }
  if (resultado.data.pago && !existente.pago && existente.tipoCuota === TIPOS_CUOTA.EXENTA) {
    res.status(409).json({ error: 'El alumno está exento de la cuota: no hay nada para cobrar' });
    return;
  }
  const falloClases = resultado.data.pago ? await falloPagoPorClases(existente, resultado.data.clasesPagadas) : null;
  if (falloClases) {
    res.status(409).json({ error: falloClases });
    return;
  }
  const { cuota, configuracion, antes, despues, descripcion } = await aplicarCambioCuota(existente, resultado.data, req.usuario!.nombreUsuario ?? null);
  // Registrar o deshacer el pago desde Cuotas cuenta igual que hacerlo desde Cobrar (aparece en "Pagos
  // registrados hoy"); una edición que no cambia el pago sigue siendo una edición común.
  const accion =
    cuota.pago && !existente.pago
      ? ACCIONES_AUDITORIA.REGISTRAR_PAGO
      : !cuota.pago && existente.pago
        ? ACCIONES_AUDITORIA.DESHACER_PAGO
        : undefined;
  anotarAuditoria(res, { accion, registroId: cuota.id, antes, despues, descripcion });
  res.json(aRespuestaCuota(cuota, configuracion));
});
