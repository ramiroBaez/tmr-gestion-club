export const CATEGORIAS_DIVISION_ALUMNO = {
  HONOR: 'División de Honor', PRIMERA: 'Primera División', SEGUNDA: 'Segunda División',
  TERCERA: 'Tercera División', CUARTA: 'Cuarta División', QUINTA: 'Quinta División',
  SEXTA: 'Sexta División', SEPTIMA: 'Séptima División', OCTAVA: 'Octava División',
} as const;
export type CategoriaDivisionAlumno = (typeof CATEGORIAS_DIVISION_ALUMNO)[keyof typeof CATEGORIAS_DIVISION_ALUMNO];
export const VALORES_CATEGORIA_DIVISION_ALUMNO = Object.values(CATEGORIAS_DIVISION_ALUMNO) as [CategoriaDivisionAlumno, ...CategoriaDivisionAlumno[]];
