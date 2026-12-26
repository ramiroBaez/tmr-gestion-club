import { z } from 'zod';
import { VALORES_MES } from '../../constants/mes.constants';
import { VALORES_MEDIO_DE_PAGO } from '../../constants/medioDePago.constants';
import { VALORES_RECIBIDO_POR } from '../../constants/recibidoPor.constants';
import { VALORES_ESTADO_PAGO_CUOTA } from '../../constants/estadoPagoCuota.constants';
import { FORMAS_PAGO_CUOTA, VALORES_FORMA_PAGO_CUOTA } from '../../constants/formaPagoCuota.constants';

export const pagoCuotaSchema = z
  .object({
    id: z.uuid(),
    alumnoId: z.uuid(),
    anio: z.number().int().min(2000),
    mes: z.enum(VALORES_MES),
    pago: z.boolean(),
    fechaPago: z.iso.date().optional(),
    medioDePago: z.enum(VALORES_MEDIO_DE_PAGO).optional(),
    cuota: z.number().nonnegative(),
    cobrado: z.number().nonnegative(),
    estado: z.enum(VALORES_ESTADO_PAGO_CUOTA),
    noVino: z.boolean(),
    activoEseMes: z.boolean(),
  })
  .refine((d) => !d.pago || (!!d.fechaPago && !!d.medioDePago), {
    message: 'Si la cuota está pagada, la fecha y el medio de pago son obligatorios',
    path: ['fechaPago'],
  });

export type PagoCuotaInput = z.infer<typeof pagoCuotaSchema>;

// No hay alta manual de cuotas (las 12 del año se generan solas por alumno, como la hoja Pagos):
// acá solo se marca Pagó (fecha + medio) y No vino. La fecha vacía se completa con hoy en el backend.
export const pagoCuotaActualizarSchema = z
  .object({
    pago: z.boolean(),
    fechaPago: z.union([z.iso.date(), z.literal('')]).optional(),
    medioDePago: z.enum(VALORES_MEDIO_DE_PAGO).optional(),
    recibidoPor: z.enum(VALORES_RECIBIDO_POR).optional(), // solo en efectivo
    formaPago: z.enum(VALORES_FORMA_PAGO_CUOTA),
    clasesPagadas: z.number().nullish(),
    noVino: z.boolean(),
  })
  .refine((d) => !d.pago || !!d.medioDePago, {
    message: 'Si pagó, elegí el medio de pago',
    path: ['medioDePago'],
  })
  .refine((d) => !d.pago || d.formaPago !== FORMAS_PAGO_CUOTA.CLASES || (Number.isInteger(d.clasesPagadas) && (d.clasesPagadas ?? 0) > 0), {
    message: 'Indicá cuántas clases pagó',
    path: ['clasesPagadas'],
  });

export type PagoCuotaActualizarInput = z.infer<typeof pagoCuotaActualizarSchema>;

// Lo que espera la API: las clases solo van si pagó por clases (si no, mes entero = sin clases).
export function aPayloadPagoCuota({ formaPago, clasesPagadas, ...resto }: PagoCuotaActualizarInput) {
  return { ...resto, clasesPagadas: resto.pago && formaPago === FORMAS_PAGO_CUOTA.CLASES ? clasesPagadas : null };
}
