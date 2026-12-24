export const ESTADOS_PAGO_CLASE = { PAGO: 'Pagó', DEBE: 'Debe', FALTA_PRECIO: 'Falta precio en Config' } as const;
export type EstadoPagoClase = (typeof ESTADOS_PAGO_CLASE)[keyof typeof ESTADOS_PAGO_CLASE];
export const VALORES_ESTADO_PAGO_CLASE = Object.values(ESTADOS_PAGO_CLASE) as [EstadoPagoClase, ...EstadoPagoClase[]];
