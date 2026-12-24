import { z } from 'zod';
import { VALORES_MES } from '../../constants/mes.constants';

export const gastoSchema = z.object({
  id: z.uuid(),
  fecha: z.iso.date(),
  mes: z.enum(VALORES_MES),
  categoria: z.string().min(1, 'La categoría es obligatoria'),
  detalle: z.string().optional(),
  monto: z.number().nonnegative(),
});

export type GastoInput = z.infer<typeof gastoSchema>;

export const gastoFormSchema = gastoSchema.omit({ id: true });
export type GastoFormInput = z.infer<typeof gastoFormSchema>;
