import { z } from 'zod';

export const empleadoSchema = z.object({
  id: z.uuid(),
  nombre: z.string().min(1, 'El nombre es obligatorio'),
  valorHora: z.number().nonnegative(),
  activo: z.boolean(),
});

export type EmpleadoInput = z.infer<typeof empleadoSchema>;

export const empleadoFormSchema = empleadoSchema.omit({ id: true });
export type EmpleadoFormInput = z.infer<typeof empleadoFormSchema>;
