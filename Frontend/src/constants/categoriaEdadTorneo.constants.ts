export const CATEGORIAS_EDAD_TORNEO_SEMILLA = [
  'Damas Sub-9', 'Damas Sub-11', 'Damas Sub-13', 'Damas Sub-15', 'Damas Sub-17', 'Damas Sub-19', 'Damas Sub-23',
  'Damas Maxi-24', 'Damas Maxi-30', 'Damas Maxi-40', 'Damas Maxi-50', 'Damas Maxi-55', 'Damas Maxi-60', 'Damas Maxi-65', 'Damas Maxi-70',
  'Caballeros Sub-9', 'Caballeros Sub-11', 'Caballeros Sub-13', 'Caballeros Sub-15', 'Caballeros Sub-17', 'Caballeros Sub-19',
  'Caballeros Maxi-24', 'Caballeros Maxi-30', 'Caballeros Maxi-40', 'Caballeros Maxi-50', 'Caballeros Maxi-55', 'Caballeros Maxi-60', 'Caballeros Maxi-65', 'Caballeros Maxi-70',
] as const;
export type CategoriaEdadTorneoSemilla = (typeof CATEGORIAS_EDAD_TORNEO_SEMILLA)[number];
