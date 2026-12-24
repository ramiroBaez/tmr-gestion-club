export const TIPOS_INSCRIPCION_TORNEO = { POR_CATEGORIA: 'Por categoría', POR_EDAD: 'Por edad' } as const;
export type TipoInscripcionTorneo = (typeof TIPOS_INSCRIPCION_TORNEO)[keyof typeof TIPOS_INSCRIPCION_TORNEO];
export const VALORES_TIPO_INSCRIPCION_TORNEO = Object.values(TIPOS_INSCRIPCION_TORNEO) as [TipoInscripcionTorneo, ...TipoInscripcionTorneo[]];
