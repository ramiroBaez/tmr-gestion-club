export const CATEGORIAS_GASTO_SEMILLA = [
  'Alquiler cancha', 'Pelotas', 'Materiales', 'Transporte', 'Torneos', 'Otros',
] as const;
export type CategoriaGastoSemilla = (typeof CATEGORIAS_GASTO_SEMILLA)[number];
