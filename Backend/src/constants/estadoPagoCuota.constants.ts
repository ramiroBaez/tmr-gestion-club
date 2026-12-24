export const ESTADOS_PAGO_CUOTA = { PAGO: 'Pagó', DEBE: 'Debe', POR_VENCER: 'Por vencer', INACTIVO: 'Inactivo', EXENTO: 'Exento' } as const;
export type EstadoPagoCuota = (typeof ESTADOS_PAGO_CUOTA)[keyof typeof ESTADOS_PAGO_CUOTA];
export const VALORES_ESTADO_PAGO_CUOTA = Object.values(ESTADOS_PAGO_CUOTA) as [EstadoPagoCuota, ...EstadoPagoCuota[]];
