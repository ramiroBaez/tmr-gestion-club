import { z } from 'zod';
import { VALORES_MES } from '../../constants/mes.constants';

export const gastoFijoFormSchema = z.object({
  categoria: z.string().trim().min(1, 'La categoría es obligatoria'),
  detalle: z.string().optional(),
  monto: z.number('Ingresá el monto').nonnegative(),
  activo: z.boolean(),
  // Solo al crear: desde qué mes se generan los gastos del año.
  desdeMes: z.enum(VALORES_MES).optional(),
});

export type GastoFijoFormInput = z.infer<typeof gastoFijoFormSchema>;
