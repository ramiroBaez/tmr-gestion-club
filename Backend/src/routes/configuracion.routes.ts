import { Router } from 'express';
import { z } from 'zod';
import { generarGastosFijosDelAnio } from '../lib/gastosFijos.js';
import { prisma } from '../lib/prisma.js';
import { requiereAutenticacion, requiereRol } from '../middleware/auth.middleware.js';
import { ROLES_GESTION } from '../constants/rolUsuario.constants.js';
import { anotarAuditoria } from '../lib/auditoria.js';

// Configuración anual "plana" para el registro de auditoría: { "Descuento familiar", "Cuota Enero", "Clase Enero", ... }.
function aplanarConfiguracionAnual(c: Awaited<ReturnType<typeof obtenerConfiguracionAnual>>) {
  return {
    'Descuento familiar': c.descuentoFamiliar,
    ...Object.fromEntries(c.cuotasMensuales.map((m) => [`Cuota ${m.mes}`, m.cuotaMensual])),
    ...Object.fromEntries(c.preciosClaseSuelta.map((m) => [`Clase ${m.mes}`, m.precio])),
  };
}
import {
  obtenerConfiguracionAnual,
  obtenerConfiguracionGeneral,
  obtenerMesActual,
  type ConfiguracionAnualConMeses,
} from '../lib/configuracion.js';
import { correoConfigurado } from '../lib/correo.js';
import { estadoDeRecordatorios } from '../lib/recordatorios.js';
import { generarCuotasDelAnio } from '../lib/pagosCuota.js';
import { VALORES_MES } from '../constants/mes.constants.js';
import { ESTADOS_SUELDO } from '../constants/estadoSueldo.constants.js';

export const configuracionRouter = Router();

const configuracionGeneralSchema = z.object({
  anioActivo: z.number().int().min(2000),
  categoriasGasto: z.array(z.string().trim().min(1)).min(1, 'Tiene que haber al menos una categoría'),
});

// Cada lista trae los 12 meses, una sola vez cada uno (como las tablas tblCuotas / tblPreciosClases).
const doceMeses = <T extends { mes: string }>(item: z.ZodType<T>) =>
  z
    .array(item)
    .length(12)
    .refine((lista) => new Set(lista.map((i) => i.mes)).size === 12, { message: 'Cada mes tiene que aparecer una vez' });

const configuracionAnualSchema = z.object({
  descuentoFamiliar: z.number().min(0).max(1),
  cuotasMensuales: doceMeses(z.object({ mes: z.enum(VALORES_MES), cuotaMensual: z.number().nonnegative() })),
  preciosClaseSuelta: doceMeses(z.object({ mes: z.enum(VALORES_MES), precio: z.number().nonnegative() })),
});

function aRespuestaAnual(configuracion: ConfiguracionAnualConMeses) {
  const mesActual = obtenerMesActual();
  return {
    id: configuracion.id,
    anio: configuracion.anio,
    descuentoFamiliar: configuracion.descuentoFamiliar,
    cuotasMensuales: configuracion.cuotasMensuales.map(({ mes, cuotaMensual }) => ({ mes, cuotaMensual })),
    preciosClaseSuelta: configuracion.preciosClaseSuelta.map(({ mes, precio }) => ({ mes, precio })),
    // Config!B8 del Excel ("Cuota del mes actual").
    cuotaDelMesActual: configuracion.cuotasMensuales.find((c) => c.mes === mesActual)?.cuotaMensual ?? 0,
  };
}

async function armarRespuesta() {
  const general = await obtenerConfiguracionGeneral();
  const anual = await obtenerConfiguracionAnual(general.anioActivo);
  return {
    general: { ...general, mesActual: obtenerMesActual() },
    anual: aRespuestaAnual(anual),
  };
}

// Configuración es solo de Admin y Jefe, incluso para lectura (ver permisos por rol en el README).
configuracionRouter.use(requiereAutenticacion, requiereRol(...ROLES_GESTION));

configuracionRouter.get('/', async (_req, res) => {
  res.json(await armarRespuesta());
});

configuracionRouter.put('/general', async (req, res) => {
  const resultado = configuracionGeneralSchema.safeParse(req.body);
  if (!resultado.success) {
    res.status(400).json({ error: resultado.error.flatten() });
    return;
  }

  const existente = await obtenerConfiguracionGeneral();
  const { anioActivo, categoriasGasto } = resultado.data;

  const actualizada = await prisma.configuracionGeneral.update({
    where: { id: existente.id },
    data: { anioActivo, categoriasGasto: [...new Set(categoriasGasto)] },
  });

  if (anioActivo !== existente.anioActivo) {
    // Cambio de temporada: se prepara la configuración del año (copiada del anterior),
    // las 12 cuotas de cada alumno (hoja Pagos) y los 12 sueldos de cada empleado activo.
    await obtenerConfiguracionAnual(anioActivo);
    await generarCuotasDelAnio(anioActivo);
    const empleados = await prisma.empleado.findMany({ where: { activo: true } });
    await prisma.sueldo.createMany({
      data: empleados.flatMap((empleado) =>
        VALORES_MES.map((mes) => ({
          empleadoId: empleado.id,
          anio: anioActivo,
          mes,
          valorHora: empleado.valorHora,
          estado: ESTADOS_SUELDO.PENDIENTE,
        })),
      ),
      skipDuplicates: true,
    });
    await generarGastosFijosDelAnio(anioActivo);
  }

  anotarAuditoria(res, {
    registroId: existente.id,
    antes: existente,
    despues: actualizada,
    descripcion:
      anioActivo !== existente.anioActivo
        ? `Cambió la temporada activa de ${existente.anioActivo} a ${anioActivo}`
        : 'Editó la configuración general',
  });
  res.json(await armarRespuesta());
});

// Datos para transferir que ven los alumnos en su portal. Vacío = no se muestra.
const datoOpcional = (esquema: z.ZodType<string, string>) => z.union([z.literal('').transform(() => null), esquema]);
const transferenciaSchema = z.object({
  aliasTransferencia: datoOpcional(z.string().trim().regex(/^[A-Za-z0-9.-]{6,20}$/, 'El alias tiene entre 6 y 20 letras, números, puntos o guiones')),
  cbuTransferencia: datoOpcional(z.string().trim().regex(/^\d{22}$/, 'El CBU o CVU tiene 22 números')),
  titularTransferencia: datoOpcional(z.string().trim().min(1).max(100)),
});

configuracionRouter.put('/transferencia', async (req, res) => {
  const resultado = transferenciaSchema.safeParse(req.body);
  if (!resultado.success) {
    res.status(400).json({ error: resultado.error.flatten() });
    return;
  }
  const antes = await obtenerConfiguracionGeneral();
  const despues = await prisma.configuracionGeneral.update({ where: { id: antes.id }, data: resultado.data });
  anotarAuditoria(res, { registroId: antes.id, antes, despues, descripcion: 'Cambió los datos para transferir que ven los alumnos' });
  res.json(await armarRespuesta());
});

// Recordatorios de pago por mail (días 5 y 15): prender o apagar, y a cuántas cuentas les llegan.
configuracionRouter.get('/recordatorios', async (_req, res) => {
  res.json(await estadoDeRecordatorios());
});

configuracionRouter.put('/recordatorios', async (req, res) => {
  const resultado = z.object({ recordatoriosActivos: z.boolean() }).safeParse(req.body);
  if (!resultado.success) {
    res.status(400).json({ error: 'Indicá si los recordatorios van prendidos o apagados' });
    return;
  }
  const { recordatoriosActivos } = resultado.data;
  if (recordatoriosActivos && !correoConfigurado()) {
    res.status(409).json({ error: 'El envío de correos no está configurado en este servidor' });
    return;
  }
  const antes = await obtenerConfiguracionGeneral();
  const despues = await prisma.configuracionGeneral.update({ where: { id: antes.id }, data: { recordatoriosActivos } });
  anotarAuditoria(res, { registroId: antes.id, antes, despues, descripcion: `${recordatoriosActivos ? 'Prendió' : 'Apagó'} los recordatorios de pago por mail` });
  res.json(await estadoDeRecordatorios());
});

configuracionRouter.put('/anual/:anio', async (req, res) => {
  const anio = Number(String(req.params.anio));
  if (!Number.isInteger(anio) || anio < 2000) {
    res.status(400).json({ error: 'Año inválido' });
    return;
  }
  const resultado = configuracionAnualSchema.safeParse(req.body);
  if (!resultado.success) {
    res.status(400).json({ error: resultado.error.flatten() });
    return;
  }

  const configuracionAntes = await obtenerConfiguracionAnual(anio);
  const { id } = configuracionAntes;
  const { descuentoFamiliar, cuotasMensuales, preciosClaseSuelta } = resultado.data;

  // Montos congelados (decisión del usuario): cambiar estos valores no toca filas ya generadas.
  await prisma.$transaction([
    prisma.configuracionAnual.update({ where: { id }, data: { descuentoFamiliar } }),
    ...cuotasMensuales.map(({ mes, cuotaMensual }) =>
      prisma.cuotaMensualConfig.update({
        where: { configuracionAnualId_mes: { configuracionAnualId: id, mes } },
        data: { cuotaMensual },
      }),
    ),
    ...preciosClaseSuelta.map(({ mes, precio }) =>
      prisma.precioClaseSueltaConfig.update({
        where: { configuracionAnualId_mes: { configuracionAnualId: id, mes } },
        data: { precio },
      }),
    ),
  ]);

  anotarAuditoria(res, {
    registroId: id,
    antes: aplanarConfiguracionAnual(configuracionAntes),
    despues: aplanarConfiguracionAnual(await obtenerConfiguracionAnual(anio)),
    descripcion: `Editó cuotas, precios de clase y descuento de ${anio}`,
  });
  res.json(await armarRespuesta());
});
