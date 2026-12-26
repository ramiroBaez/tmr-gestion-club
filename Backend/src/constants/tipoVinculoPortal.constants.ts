// Quién es la cuenta del portal respecto del alumno. Mismo archivo en Frontend/src/constants.
export const TIPOS_VINCULO_PORTAL = { ALUMNO: 'Alumno', TUTOR: 'Tutor' } as const;
export type TipoVinculoPortal = (typeof TIPOS_VINCULO_PORTAL)[keyof typeof TIPOS_VINCULO_PORTAL];
export const VALORES_TIPO_VINCULO_PORTAL = Object.values(TIPOS_VINCULO_PORTAL) as [TipoVinculoPortal, ...TipoVinculoPortal[]];
