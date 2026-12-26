import { z } from 'zod';
import { VALORES_MES } from '../../constants/mes.constants';
import { VALORES_MEDIO_DE_PAGO } from '../../constants/medioDePago.constants';
import { VALORES_RECIBIDO_POR } from '../../constants/recibidoPor.constants';
import { VALORES_ESTADO_PAGO_CLASE } from '../../constants/estadoPagoClase.constants';

export const claseSueltaSchema = z.object({
  id: z.uuid(),
  alumnoId: z.uuid(),
  fecha: z.iso.date(),
  mes: z.enum(VALORES_MES),
  pago: z.boolean(),
  medioDePago: z.enum(VALORES_MEDIO_DE_PAGO).nullable(),
  precioPorClase: z.number().nonnegative(),
  cobrado: z.number().nonnegative(),
  estado: z.enum(VALORES_ESTADO_PAGO_CLASE),
});

export type ClaseSueltaInput = z.infer<typeof claseSueltaSchema>;

// Alta/edición de una clase: el mes, el precio, el total, lo cobrado y el estado los calcula el backend.
export const claseSueltaFormSchema = z
  .object({
    fecha: z.iso.date('Elegí la fecha de la clase'),
    alumnoId: z.uuid('Elegí un alumno'),
    pago: z.boolean(),
    medioDePago: z.enum(VALORES_MEDIO_DE_PAGO).optional(),
    recibidoPor: z.enum(VALORES_RECIBIDO_POR).optional(), // solo en efectivo
  })
  .refine((d) => !d.pago || !!d.medioDePago, {
    message: 'Si pagó, elegí el medio de pago',
    path: ['medioDePago'],
  });

export type ClaseSueltaFormInput = z.infer<typeof claseSueltaFormSchema>;
