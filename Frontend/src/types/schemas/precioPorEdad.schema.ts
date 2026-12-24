import { z } from 'zod';

export const precioPorEdadFormSchema = z.object({
  torneoId: z.uuid('Elegí un torneo'),
  categoriaEdad: z.string().min(1, 'La categoría de edad es obligatoria'),
  precio: z.number({ error: 'Ingresá un precio' }).nonnegative('No puede ser negativo'),
  precioDosCategorias: z.number().nonnegative('No puede ser negativo').optional(),
});

export type PrecioPorEdadFormInput = z.infer<typeof precioPorEdadFormSchema>;
