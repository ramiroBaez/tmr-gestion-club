// Estado de un aviso de "Ya transferí". Mismo archivo en Frontend/src/constants.
export const ESTADOS_AVISO_TRANSFERENCIA = { EN_REVISION: 'En revisión', CONFIRMADO: 'Confirmado', RECHAZADO: 'Rechazado' } as const;
export type EstadoAvisoTransferencia = (typeof ESTADOS_AVISO_TRANSFERENCIA)[keyof typeof ESTADOS_AVISO_TRANSFERENCIA];
