import { z } from 'zod';
import { TIPOS_INSCRIPCION_TORNEO, VALORES_TIPO_INSCRIPCION_TORNEO } from '../../constants/tipoInscripcionTorneo.constants';

// Alta/edición de torneo (los resúmenes y el estado los calcula el backend).
export const torneoFormSchema = z
  .object({
    nombre: z.string().trim().min(1, 'El nombre del torneo es obligatorio'),
    tipoInscripcion: z.enum(VALORES_TIPO_INSCRIPCION_TORNEO),
    fecha: z.iso.date('Elegí la fecha del torneo'),
    lugar: z.string().trim().min(1, 'El lugar es obligatorio'),
    costoInscripcion: z.number().nonnegative('No puede ser negativo').optional(),
    venceElPago: z.iso.date().optional(),
    cerrado: z.boolean(),
  })
  .refine((d) => d.tipoInscripcion !== TIPOS_INSCRIPCION_TORNEO.POR_CATEGORIA || d.costoInscripcion !== undefined, {
    message: 'Un torneo "Por categoría" necesita un costo de inscripción',
    path: ['costoInscripcion'],
  });

export type TorneoFormInput = z.infer<typeof torneoFormSchema>;
