import { z } from 'zod';
import { MEDIOS_DE_PAGO, VALORES_MEDIO_DE_PAGO } from '../../constants/medioDePago.constants';
import { VALORES_RECIBIDO_POR } from '../../constants/recibidoPor.constants';
import { FORMAS_PAGO_CUOTA, VALORES_FORMA_PAGO_CUOTA } from '../../constants/formaPagoCuota.constants';

// Cobro de una cuota desde la página Cobrar (Admin o Ayudante): POST /api/pagos/:id/registrar-pago.
export const registrarPagoSchema = z
  .object({
    medioDePago: z.enum(VALORES_MEDIO_DE_PAGO, { error: 'Elegí el medio de pago' }),
    recibidoPor: z.enum(VALORES_RECIBIDO_POR).optional(), // solo en efectivo
    fechaPago: z.iso.date({ error: 'Elegí la fecha del pago' }),
    formaPago: z.enum(VALORES_FORMA_PAGO_CUOTA),
    clasesPagadas: z.number().nullish(),
  })
  .refine((d) => d.medioDePago !== MEDIOS_DE_PAGO.EFECTIVO || !!d.recibidoPor, { message: 'Elegí quién recibió el efectivo', path: ['recibidoPor'] })
  .refine((d) => d.formaPago !== FORMAS_PAGO_CUOTA.CLASES || (Number.isInteger(d.clasesPagadas) && (d.clasesPagadas ?? 0) > 0), {
    message: 'Indicá cuántas clases pagó',
    path: ['clasesPagadas'],
  });

export type RegistrarPagoInput = z.infer<typeof registrarPagoSchema>;

// Lo que espera la API: las clases solo van si pagó por clases (si no, mes entero).
export function aPayloadRegistrarPago({ formaPago, clasesPagadas, ...resto }: RegistrarPagoInput) {
  return { ...resto, clasesPagadas: formaPago === FORMAS_PAGO_CUOTA.CLASES ? clasesPagadas : null };
}
