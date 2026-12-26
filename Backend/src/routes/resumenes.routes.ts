import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { requiereAutenticacion, requiereRol } from '../middleware/auth.middleware.js';
import { ROLES_GESTION } from '../constants/rolUsuario.constants.js';
import { movimientosEnRevision } from '../lib/avisosTransferencia.js';
import { calcularEfectivoRecibido } from '../lib/efectivoRecibido.js';
import { obtenerConfiguracionGeneral, obtenerMesActual } from '../lib/configuracion.js';
import {
  calcularDeudoresDelMes,
  calcularPanelDelMes,
  calcularResumenAnual,
  cargarDatosDelAnio,
} from '../lib/resumenes.js';
import { VALORES_MES, type Mes } from '../constants/mes.constants.js';

export const resumenesRouter = Router();

const filtrosSchema = z.object({
  anio: z.coerce.number().int().min(2000).optional(),
  mes: z.enum(VALORES_MES).optional(),
});

// Año: el pedido o el activo de Configuración. Mes: el pedido o el actual (como la celda amarilla del Excel).
async function leerFiltros(req: Request, res: Response): Promise<{ anio: number; mes: Mes } | null> {
  const resultado = filtrosSchema.safeParse(req.query);
  if (!resultado.success) {
    res.status(400).json({ error: resultado.error.flatten() });
    return null;
  }
  return {
    anio: resultado.data.anio ?? (await obtenerConfiguracionGeneral()).anioActivo,
    mes: resultado.data.mes ?? obtenerMesActual(),
  };
}

resumenesRouter.use(requiereAutenticacion);

// Hoja "Cobrar". Decisión del usuario: el Ayudante también ve quién debe (pero no ingresos/egresos).
resumenesRouter.get('/cobrar', async (req, res) => {
  const filtros = await leerFiltros(req, res);
  if (!filtros) return;
  const enRevision = await movimientosEnRevision();
  const deudores = calcularDeudoresDelMes(await cargarDatosDelAnio(filtros.anio), filtros.mes).map((d) => ({
    ...d,
    cuotaEnRevision: d.cuotaId !== null && enRevision.has(d.cuotaId), // la familia avisó que transfirió
  }));
  res.json({
    ...filtros,
    totalACobrar: deudores.reduce((total, d) => total + d.total, 0),
    alumnosQueDeben: deudores.length,
    deudores,
  });
});

// Hoja "Panel": ingresos, egresos y ganancia → solo Admin.
resumenesRouter.get('/panel', requiereRol(...ROLES_GESTION), async (req, res) => {
  const filtros = await leerFiltros(req, res);
  if (!filtros) return;
  res.json(calcularPanelDelMes(await cargarDatosDelAnio(filtros.anio), filtros.mes));
});

// Efectivo que recibió cada persona en el mes: se muestra en Sueldos → solo Admin y Jefe.
resumenesRouter.get('/efectivo-recibido', requiereRol(...ROLES_GESTION), async (req, res) => {
  const filtros = await leerFiltros(req, res);
  if (!filtros) return;
  res.json(await calcularEfectivoRecibido(filtros.anio, filtros.mes));
});

// Hoja "Resumen anual" → solo Admin.
resumenesRouter.get('/resumen-anual', requiereRol(...ROLES_GESTION), async (req, res) => {
  const filtros = await leerFiltros(req, res);
  if (!filtros) return;
  res.json(calcularResumenAnual(await cargarDatosDelAnio(filtros.anio)));
});
