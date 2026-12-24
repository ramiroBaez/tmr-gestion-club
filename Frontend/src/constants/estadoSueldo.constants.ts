export const ESTADOS_SUELDO = { PENDIENTE: 'Pendiente', PAGADO: 'Pagado' } as const;
export type EstadoSueldo = (typeof ESTADOS_SUELDO)[keyof typeof ESTADOS_SUELDO];
export const VALORES_ESTADO_SUELDO = Object.values(ESTADOS_SUELDO) as [EstadoSueldo, ...EstadoSueldo[]];
