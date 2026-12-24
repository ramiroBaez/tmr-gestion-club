// Cómo se paga la cuota de un mes (decisión del usuario): el mes entero, o por la cantidad de clases
// que viene el alumno (clases × precio de la clase suelta de ese mes).
export const FORMAS_PAGO_CUOTA = { MES: 'Mes entero', CLASES: 'Por clases' } as const;
export type FormaPagoCuota = (typeof FORMAS_PAGO_CUOTA)[keyof typeof FORMAS_PAGO_CUOTA];
export const VALORES_FORMA_PAGO_CUOTA = Object.values(FORMAS_PAGO_CUOTA) as [FormaPagoCuota, ...FormaPagoCuota[]];
