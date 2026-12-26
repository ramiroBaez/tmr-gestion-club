// Quién recibió la plata de un pago en efectivo (pedido del usuario 2026-12-26). Obligatorio en efectivo.
export const RECIBIDO_POR = { MATIAS: 'Matias', JULIAN: 'Julian' } as const;
export type RecibidoPor = (typeof RECIBIDO_POR)[keyof typeof RECIBIDO_POR];
export const VALORES_RECIBIDO_POR = Object.values(RECIBIDO_POR) as [RecibidoPor, ...RecibidoPor[]];
