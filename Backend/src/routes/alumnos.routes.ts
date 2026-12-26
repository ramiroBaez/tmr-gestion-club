import { Router } from 'express';
import type { Alumno, RolUsuario } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requiereAutenticacion, requiereRol } from '../middleware/auth.middleware.js';
import { ROLES_GESTION, esRolDeGestion } from '../constants/rolUsuario.constants.js';
import { anotarAuditoria } from '../lib/auditoria.js';
import { VALORES_MES } from '../constants/mes.constants.js';
import { VALORES_CATEGORIA_DIVISION_ALUMNO } from '../constants/categoriaDivisionAlumno.constants.js';
import { obtenerConfiguracionAnual, obtenerConfiguracionGeneral, obtenerMesActual } from '../lib/configuracion.js';
import {
  calcularCuotaVigente,
  calcularDesde,
  generarCuotasDelAnio,
  sincronizarActivoEseMes,
  sincronizarTarifaCuotas,
} from '../lib/pagosCuota.js';
import { TIPOS_CUOTA, VALORES_TIPO_CUOTA } from '../constants/tipoCuota.constants.js';
import { calcularDeudasPorAlumno } from '../lib/deudasAlumno.js';
import { borrarCuentasSinAlumnos } from '../lib/portal.js';
import { obtenerDetalleAlumno } from '../lib/detalleAlumno.js';

// Recurso de referencia: el resto de las entidades siguen este mismo patrón
// (router + zod + requiereAutenticacion/requiereRol).

export const alumnosRouter = Router();

const alumnoInputSchema = z.object({
  nombreCompleto: z.string().min(1, 'El nombre es obligatorio'),
  // Opcional, como en el Excel (decisión del usuario); vacío se guarda como null.
  telefono: z
    .string()
    .trim()
    .optional()
    .transform((t) => t || null),
  grupoFamiliar: z.string().optional(),
  esFamiliar: z.boolean(),
  // Tarifa de la cuota (decisión del usuario): Becada exige monto fijo o porcentaje (uno solo); si no, se limpian.
  tipoCuota: z.enum(VALORES_TIPO_CUOTA).optional(),
  becaMonto: z.number().nonnegative().nullish(),
  becaPorcentaje: z.number().min(0).max(1).nullish(),
  motivoCuota: z
    .string()
    .trim()
    .nullish()
    .transform((t) => t || null),
  anioIngreso: z.number().int().min(2000),
  mesIngreso: z.enum(VALORES_MES),
  activo: z.boolean(),
  categoriaDivision: z.enum(VALORES_CATEGORIA_DIVISION_ALUMNO),
});

// Normaliza la tarifa: solo Becada lleva monto o porcentaje; el resto los deja en null.
function normalizarTarifa<T extends { tipoCuota?: string; becaMonto?: number | null; becaPorcentaje?: number | null }>(datos: T) {
  const becada = datos.tipoCuota === TIPOS_CUOTA.BECADA;
  return {
    ...datos,
    becaMonto: becada ? (datos.becaMonto ?? null) : null,
    becaPorcentaje: becada ? (datos.becaPorcentaje ?? null) : null,
  };
}

const tarifaValida = (d: { tipoCuota?: string; becaMonto?: number | null; becaPorcentaje?: number | null }) =>
  d.tipoCuota !== TIPOS_CUOTA.BECADA || (d.becaMonto != null) !== (d.becaPorcentaje != null);
const MENSAJE_TARIFA = { message: 'Una cuota becada necesita un monto fijo o un porcentaje de descuento (uno solo)', path: ['becaMonto'] };

// Columnas calculadas de las hojas Alumnos de los dos Excels: "Desde" y "Cuota actual" (sobre el
// año activo), torneos anotados/pagados y la deuda separada por concepto (ver lib/deudasAlumno.ts).
async function conDerivados<T extends Alumno>(alumnos: T[]) {
  const deudas = await calcularDeudasPorAlumno(alumnos.map((a) => a.id));
  const { anioActivo } = await obtenerConfiguracionGeneral();
  const configuracion = await obtenerConfiguracionAnual(anioActivo);
  const mesActual = obtenerMesActual();
  const cuotas = await prisma.pagoCuota.findMany({
    where: { anio: anioActivo, alumnoId: { in: alumnos.map((a) => a.id) } },
    select: { alumnoId: true, mes: true, activoEseMes: true },
  });

  return alumnos.map((alumno) => ({
    ...alumno,
    desde: calcularDesde(
      alumno,
      cuotas.filter((c) => c.alumnoId === alumno.id),
      anioActivo,
    ),
    cuotaActual: calcularCuotaVigente(configuracion, mesActual, alumno.esFamiliar, alumno),
    ...deudas.get(alumno.id)!,
  }));
}

alumnosRouter.use(requiereAutenticacion);

// Decisión del usuario (2026-10-15): el Ayudante ve a los alumnos pero no cuánto debe cada uno
// ni su cuota (la tarifa de la cuota sí la ve y la edita, 2026-11-19). Se quita en la API (no solo en la pantalla) para que no viaje al navegador.
type AlumnoConDerivados = Awaited<ReturnType<typeof conDerivados>>[number];
function segunRol(alumno: AlumnoConDerivados, rol: RolUsuario | undefined) {
  if (esRolDeGestion(rol)) return alumno;
  const {
    cuotaActual: _cuota, debeCuotas: _c, debeClases: _cl, debeTorneos: _t, deudaTotal: _d,
    ...resto
  } = alumno;
  return resto;
}

alumnosRouter.get('/', async (req, res) => {
  const alumnos = await prisma.alumno.findMany({ orderBy: { nombreCompleto: 'asc' } });
  res.json((await conDerivados(alumnos)).map((alumno) => segunRol(alumno, req.usuario?.rol)));
});

alumnosRouter.get('/:id', async (req, res) => {
  const alumno = await prisma.alumno.findUnique({ where: { id: String(req.params.id) } });
  if (!alumno) {
    res.status(404).json({ error: 'Alumno no encontrado' });
    return;
  }
  const [conCalculos] = await conDerivados([alumno]);
  res.json(segunRol(conCalculos, req.usuario?.rol));
});

// Ficha del alumno: el año completo y todo lo que adeuda. Solo Admin: el Ayudante no ve la cuota ni la deuda.
alumnosRouter.get('/:id/detalle', requiereRol(...ROLES_GESTION), async (req, res) => {
  const anio = req.query.anio === undefined ? undefined : Number(req.query.anio);
  if (anio !== undefined && !Number.isInteger(anio)) {
    res.status(400).json({ error: 'Año inválido' });
    return;
  }
  const alumno = await prisma.alumno.findUnique({ where: { id: String(req.params.id) } });
  if (!alumno) {
    res.status(404).json({ error: 'Alumno no encontrado' });
    return;
  }
  const detalle = await obtenerDetalleAlumno(alumno, anio);
  if (!detalle) {
    res.status(404).json({ error: 'El alumno no tiene movimientos en ese año' });
    return;
  }
  const [conCalculos] = await conDerivados([alumno]);
  res.json({ alumno: conCalculos, ...detalle });
});

alumnosRouter.post('/', async (req, res) => {
  const resultado = alumnoInputSchema.safeParse(req.body);
  if (!resultado.success) {
    res.status(400).json({ error: resultado.error.flatten() });
    return;
  }
  if (!tarifaValida(resultado.data)) {
    res.status(400).json({ error: { fieldErrors: { becaMonto: [MENSAJE_TARIFA.message] } } });
    return;
  }
  const alumno = await prisma.alumno.create({ data: normalizarTarifa(resultado.data) });
  // Como en la hoja Pagos: el alumno nuevo ya tiene sus 12 cuotas del año activo.
  const { anioActivo } = await obtenerConfiguracionGeneral();
  await generarCuotasDelAnio(anioActivo, [alumno.id]);
  anotarAuditoria(res, { registroId: alumno.id, despues: alumno, descripcion: `Alta del alumno ${alumno.nombreCompleto}` });
  res.status(201).json(alumno);
});

alumnosRouter.put('/:id', async (req, res) => {
  const resultado = alumnoInputSchema.partial().safeParse(req.body);
  if (!resultado.success) {
    res.status(400).json({ error: resultado.error.flatten() });
    return;
  }
  const antes = await prisma.alumno.findUnique({ where: { id: String(req.params.id) } });
  if (!antes) {
    res.status(404).json({ error: 'Alumno no encontrado' });
    return;
  }
  // La tarifa se valida ya combinada con la que tenía, y solo se toca si el pedido la menciona.
  const cambiaTarifa = ['tipoCuota', 'becaMonto', 'becaPorcentaje'].some((campo) => campo in resultado.data);
  const tarifa = cambiaTarifa ? normalizarTarifa({ ...antes, ...resultado.data }) : null;
  if (tarifa && !tarifaValida(tarifa)) {
    res.status(400).json({ error: { fieldErrors: { becaMonto: [MENSAJE_TARIFA.message] } } });
    return;
  }
  const alumno = await prisma.alumno.update({
    where: { id: String(req.params.id) },
    data: { ...resultado.data, ...(tarifa ? { tipoCuota: tarifa.tipoCuota, becaMonto: tarifa.becaMonto, becaPorcentaje: tarifa.becaPorcentaje } : {}) },
  });
  // Si cambió Activo o el mes/año de ingreso, se ajusta "Activo ese mes" del mes actual en adelante.
  await sincronizarActivoEseMes(alumno);
  // Si cambió la tarifa de la cuota, rige del mes actual en adelante (lo anterior queda como estaba).
  await sincronizarTarifaCuotas(alumno);
  // Si se adelantó el año de ingreso, puede que ahora le correspondan cuotas del año activo.
  const { anioActivo } = await obtenerConfiguracionGeneral();
  await generarCuotasDelAnio(anioActivo, [alumno.id]);
  const cambioTarifa = antes.tipoCuota !== alumno.tipoCuota || antes.becaMonto !== alumno.becaMonto || antes.becaPorcentaje !== alumno.becaPorcentaje;
  anotarAuditoria(res, {
    registroId: alumno.id,
    antes,
    despues: alumno,
    descripcion: cambioTarifa
      ? `Cambió la cuota de ${alumno.nombreCompleto}: ${antes.tipoCuota} → ${alumno.tipoCuota} (rige desde el mes actual)`
      : `Editó al alumno ${alumno.nombreCompleto}`,
  });
  res.json(alumno);
});

// Decisión del usuario: no se borra un alumno con movimientos reales (cuota pagada, clase suelta
// o inscripción) para no romper el historial; en ese caso se lo marca inactivo. Si solo tiene
// sus cuotas generadas sin pagar, se borra junto con ellas.
alumnosRouter.delete('/:id', async (req, res) => {
  const id = String(req.params.id);
  const [cuotasPagadas, clasesSueltas, inscripciones] = await Promise.all([
    prisma.pagoCuota.count({ where: { alumnoId: id, pago: true } }),
    prisma.claseSuelta.count({ where: { alumnoId: id } }),
    prisma.inscripcion.count({ where: { alumnoId: id } }),
  ]);
  if (cuotasPagadas + clasesSueltas + inscripciones > 0) {
    res.status(409).json({
      error: 'No se puede eliminar: tiene cuotas pagadas, clases o inscripciones. Marcalo como inactivo.',
    });
    return;
  }
  const antes = await prisma.alumno.findUnique({ where: { id } });
  await prisma.$transaction([
    prisma.pagoCuota.deleteMany({ where: { alumnoId: id } }),
    prisma.alumno.delete({ where: { id } }),
    borrarCuentasSinAlumnos(), // cuentas del portal que solo veían a este alumno
  ]);
  anotarAuditoria(res, {
    registroId: id,
    antes,
    descripcion: `Borró al alumno ${antes?.nombreCompleto ?? id} (con sus cuotas sin pagar)`,
  });
  res.status(204).send();
});
