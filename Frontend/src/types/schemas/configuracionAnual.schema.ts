import { z } from 'zod';
import { VALORES_MES } from '../../constants/mes.constants';

export const cuotaMensualConfigSchema = z.object({
  mes: z.enum(VALORES_MES),
  cuotaMensual: z.number().nonnegative(),
});

export const precioClaseSueltaConfigSchema = z.object({
  mes: z.enum(VALORES_MES),
  precio: z.number().nonnegative(),
});

export const configuracionAnualSchema = z.object({
  id: z.uuid(),
  anio: z.number().int().min(2000),
  descuentoFamiliar: z.number().min(0).max(1),
  cuotasMensuales: z.array(cuotaMensualConfigSchema),
  preciosClaseSuelta: z.array(precioClaseSueltaConfigSchema),
});

export type ConfiguracionAnualInput = z.infer<typeof configuracionAnualSchema>;

// Formulario de cuotas/precios del año (PUT /api/configuracion/anual/:anio).
// El descuento se carga como porcentaje (15) y se guarda como proporción (0.15).
const montoSchema = z.number({ error: 'Ingresá un monto' }).nonnegative('No puede ser negativo');

export const configuracionAnualFormSchema = z.object({
  descuentoFamiliarPorcentaje: z
    .number({ error: 'Ingresá un porcentaje' })
    .min(0, 'Mínimo 0%')
    .max(100, 'Máximo 100%'),
  cuotasMensuales: z.array(z.object({ mes: z.enum(VALORES_MES), cuotaMensual: montoSchema })).length(12),
  preciosClaseSuelta: z.array(z.object({ mes: z.enum(VALORES_MES), precio: montoSchema })).length(12),
});

export type ConfiguracionAnualFormInput = z.infer<typeof configuracionAnualFormSchema>;
