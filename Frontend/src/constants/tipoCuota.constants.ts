// Tarifa de la cuota mensual de cada alumno (decisión del usuario 2026-10-15, no está en el Excel).
export const TIPOS_CUOTA = { NORMAL: 'Normal', BECADA: 'Becada', EXENTA: 'Exenta' } as const;
export type TipoCuota = (typeof TIPOS_CUOTA)[keyof typeof TIPOS_CUOTA];
export const VALORES_TIPO_CUOTA = Object.values(TIPOS_CUOTA) as [TipoCuota, ...TipoCuota[]];
