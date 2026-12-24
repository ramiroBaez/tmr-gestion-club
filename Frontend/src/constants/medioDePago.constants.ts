export const MEDIOS_DE_PAGO = { EFECTIVO: 'Efectivo', TRANSFERENCIA: 'Transferencia' } as const;
export type MedioDePago = (typeof MEDIOS_DE_PAGO)[keyof typeof MEDIOS_DE_PAGO];
export const VALORES_MEDIO_DE_PAGO = Object.values(MEDIOS_DE_PAGO) as [MedioDePago, ...MedioDePago[]];
