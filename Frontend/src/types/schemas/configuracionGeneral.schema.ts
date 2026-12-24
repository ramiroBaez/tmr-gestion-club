import { z } from 'zod';

// mesActual no va: se deriva de la fecha de hoy (igual que en el Excel).
export const configuracionGeneralSchema = z.object({
  id: z.uuid(),
  anioActivo: z.number().int().min(2000),
  categoriasGasto: z.array(z.string().min(1)),
  categoriasEdadTorneo: z.array(z.string().min(1)),
});

export type ConfiguracionGeneralInput = z.infer<typeof configuracionGeneralSchema>;

// Formulario de "Ajustes generales" (PUT /api/configuracion/general).
export const configuracionGeneralFormSchema = z.object({
  anioActivo: z.number({ error: 'Ingresá un año' }).int().min(2000, 'El año tiene que ser 2000 o posterior'),
  categoriasGasto: z.array(z.string().trim().min(1)).min(1, 'Tiene que haber al menos una categoría'),
});

export type ConfiguracionGeneralFormInput = z.infer<typeof configuracionGeneralFormSchema>;
