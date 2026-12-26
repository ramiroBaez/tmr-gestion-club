import { Router } from 'express';
import { z } from 'zod';
import { ROLES_GESTION } from '../constants/rolUsuario.constants.js';
import { ACCIONES_AUDITORIA, anotarAuditoria } from '../lib/auditoria.js';
import { obtenerConfiguracionGeneral } from '../lib/configuracion.js';
import { armarExcelDelAnio } from '../lib/exportarExcel.js';
import { requiereAutenticacion, requiereRol } from '../middleware/auth.middleware.js';

export const exportarRouter = Router();

const exportarSchema = z.object({ anio: z.number().int().min(2000).max(2100).optional() });

// Es POST aunque no cambie datos: se lleva teléfonos y deudas de todos los alumnos, así que tiene que quedar
// en Actividad quién lo bajó (los GET no se registran).
exportarRouter.post('/excel', requiereAutenticacion, requiereRol(...ROLES_GESTION), async (req, res) => {
  const resultado = exportarSchema.safeParse(req.body ?? {});
  if (!resultado.success) {
    res.status(400).json({ error: resultado.error.flatten() });
    return;
  }
  const anio = resultado.data.anio ?? (await obtenerConfiguracionGeneral()).anioActivo;
  const archivo = await armarExcelDelAnio(anio);
  anotarAuditoria(res, { accion: ACCIONES_AUDITORIA.DESCARGAR, descripcion: `Bajó a Excel los alumnos, las cuotas y las deudas (${anio})`, sinDatos: true });
  res
    .type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    .setHeader('Content-Disposition', `attachment; filename="tmr-${anio}.xlsx"`)
    .send(archivo);
});
