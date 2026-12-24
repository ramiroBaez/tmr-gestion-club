export const ESTADOS_TORNEO = { ACTIVO: 'Activo', LISTO_PARA_CERRAR: 'Listo para cerrar', CERRADO: 'Cerrado' } as const;
export type EstadoTorneo = (typeof ESTADOS_TORNEO)[keyof typeof ESTADOS_TORNEO];
export const VALORES_ESTADO_TORNEO = Object.values(ESTADOS_TORNEO) as [EstadoTorneo, ...EstadoTorneo[]];
