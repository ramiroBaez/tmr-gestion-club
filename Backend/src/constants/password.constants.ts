// Requisitos de contraseña: los usan el cambio de contraseña desde la página (auth.routes.ts) y el script
// crear-usuario. Mismo archivo en Frontend/src/constants (para mostrar los requisitos mientras se escribe).
export const LARGO_MINIMO_PASSWORD = 10;
export const LARGO_MAXIMO_PASSWORD = 200; // bcrypt solo usa los primeros 72 bytes; el tope evita cuerpos gigantes

// Texto de cada requisito, para mostrarlo igual en la página y en los mensajes de error.
export const REQUISITOS_PASSWORD = {
  LARGO: `Al menos ${LARGO_MINIMO_PASSWORD} caracteres`,
  SIN_USUARIO: 'Que no contenga tu nombre de usuario',
  DISTINTA: 'Que sea distinta de la actual',
  COINCIDEN: 'Que las dos contraseñas nuevas coincidan',
} as const;

// Primer requisito que no se cumple (o null si está todo bien). `actual` solo se compara si se conoce.
export function problemaConPassword(nueva: string, nombreUsuario: string, actual?: string): string | null {
  if (nueva.length < LARGO_MINIMO_PASSWORD) return `La contraseña debe tener al menos ${LARGO_MINIMO_PASSWORD} caracteres.`;
  if (nueva.length > LARGO_MAXIMO_PASSWORD) return `La contraseña no puede tener más de ${LARGO_MAXIMO_PASSWORD} caracteres.`;
  if (nombreUsuario && nueva.toLowerCase().includes(nombreUsuario.toLowerCase())) {
    return 'La contraseña no puede contener el nombre de usuario.';
  }
  if (actual !== undefined && nueva === actual) return 'La contraseña nueva tiene que ser distinta de la actual.';
  return null;
}
