export const ESTADOS_INSCRIPCION = { PENDIENTE: 'Pendiente', PARCIAL: 'Parcial', PAGADO: 'Pagado', FALTA_CATEGORIA: 'Falta categoría' } as const;
export type EstadoInscripcion = (typeof ESTADOS_INSCRIPCION)[keyof typeof ESTADOS_INSCRIPCION];
export const VALORES_ESTADO_INSCRIPCION = Object.values(ESTADOS_INSCRIPCION) as [EstadoInscripcion, ...EstadoInscripcion[]];
