import { z } from 'zod';
import { fechaDeHoyIso } from '../../constants/formato.constants';

// "Ya transferí" del portal: POST /api/portal/alumnos/:id/avisos. La foto se maneja aparte (se achica antes).
export const avisoTransferenciaSchema = z.object({
  movimientos: z.array(z.string()).min(1, 'Elegí qué pagaste'),
  fecha: z.iso.date({ error: 'Elegí la fecha' }).refine((f) => f <= fechaDeHoyIso(), 'No puede ser una fecha futura'),
  numeroOperacion: z.string().trim().max(60, 'Es demasiado largo'),
});
export type AvisoTransferenciaInput = z.infer<typeof avisoTransferenciaSchema>;

export const rechazarAvisoSchema = z.object({
  motivo: z.string().trim().min(3, 'Escribí el motivo: lo va a ver la familia').max(300, 'Es demasiado largo'),
});
export type RechazarAvisoInput = z.infer<typeof rechazarAvisoSchema>;
