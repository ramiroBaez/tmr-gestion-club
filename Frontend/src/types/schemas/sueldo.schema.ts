import { z } from 'zod';
import { VALORES_MES } from '../../constants/mes.constants';
import { VALORES_MEDIO_DE_PAGO } from '../../constants/medioDePago.constants';
import { VALORES_ESTADO_SUELDO } from '../../constants/estadoSueldo.constants';

export const sueldoSchema = z
  .object({
    id: z.uuid(),
    empleadoId: z.uuid(),
    anio: z.number().int().min(2000),
    mes: z.enum(VALORES_MES),
    horasTrabajadas: z.number().nonnegative(),
    pagado: z.boolean(),
    fechaPago: z.iso.date().optional(),
    medioDePago: z.enum(VALORES_MEDIO_DE_PAGO).optional(),
    valorHora: z.number().nonnegative(),
    estado: z.enum(VALORES_ESTADO_SUELDO),
  })
  .refine((d) => !d.pagado || (!!d.fechaPago && !!d.medioDePago), {
    message: 'Si el sueldo está pagado, la fecha y el medio de pago son obligatorios',
    path: ['fechaPago'],
  });

export type SueldoInput = z.infer<typeof sueldoSchema>;

// No hay alta manual de Sueldo (las 12 filas del año se generan solas al crear
// un Empleado, igual que en el Excel): acá solo se edita horasTrabajadas/extras/pagado/medioDePago.
export const extraSueldoSchema = z.object({
  descripcion: z.string().trim().min(1, 'Describí el extra'),
  monto: z.number('Ingresá el monto').nonnegative(),
});

export const sueldoActualizarSchema = z
  .object({
    horasTrabajadas: z.number('Ingresá las horas').nonnegative(),
    extras: z.array(extraSueldoSchema),
    pagado: z.boolean(),
    medioDePago: z.enum(VALORES_MEDIO_DE_PAGO).optional(),
  })
  .refine((d) => !d.pagado || !!d.medioDePago, {
    message: 'Si está pagado, elegí el medio de pago',
    path: ['medioDePago'],
  });
export type SueldoActualizarInput = z.infer<typeof sueldoActualizarSchema>;
