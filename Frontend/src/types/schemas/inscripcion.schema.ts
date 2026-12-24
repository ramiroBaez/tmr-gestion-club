import { z } from 'zod';

// Alta/edición de una inscripción. Monto, pagado, saldo y estado los calcula el backend.
export const inscripcionFormSchema = z
  .object({
    torneoId: z.uuid('Elegí un torneo'),
    alumnoId: z.uuid('Elegí un alumno'),
    categoriaEdad1: z.string().min(1).optional(),
    categoriaEdad2: z.string().min(1).optional(),
    pagoTotal: z.boolean(),
    pagoParcial: z.number().nonnegative('No puede ser negativo').optional(),
    fechaPago: z.iso.date().optional(),
  })
  .refine((d) => !d.categoriaEdad2 || !!d.categoriaEdad1, {
    message: 'Para anotarlo en una 2ª categoría primero elegí la 1ª',
    path: ['categoriaEdad2'],
  })
  .refine((d) => !d.categoriaEdad2 || d.categoriaEdad2 !== d.categoriaEdad1, {
    message: 'La 2ª categoría tiene que ser distinta de la 1ª',
    path: ['categoriaEdad2'],
  });

export type InscripcionFormInput = z.infer<typeof inscripcionFormSchema>;
