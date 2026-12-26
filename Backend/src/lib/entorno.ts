// Lectura y validación de las variables de entorno que afectan la seguridad.

export const esProduccion = () => process.env.NODE_ENV === 'production';

// Demo pública (usuarios compartidos y datos ficticios). Sin DEMO_MODE=true todo funciona como siempre.
export const esDemo = () => process.env.DEMO_MODE === 'true';

// Orígenes del frontend autorizados (CORS y control de Origin). Admite varios separados por coma.
export function origenesPermitidos(): string[] {
  return (process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173')
    .split(',')
    .map((origen) => origen.trim())
    .filter(Boolean);
}

// Cantidad de proxies de confianza delante del backend (TRUST_PROXY_SALTOS). En local: 1.
export function saltosDeProxy(): number {
  const valor = Number(process.env.TRUST_PROXY_SALTOS ?? 1);
  return Number.isInteger(valor) && valor >= 0 && valor <= 5 ? valor : 1;
}

// Se llama al arrancar el servidor: en producción, una configuración insegura impide arrancar
// (mejor que la página no ande a que ande expuesta).
export function validarEntorno(): void {
  const problemas: string[] = [];
  const secreto = process.env.JWT_SECRET ?? '';

  if (!process.env.DATABASE_URL) problemas.push('Falta DATABASE_URL');
  if (!secreto) problemas.push('Falta JWT_SECRET');

  if (esProduccion()) {
    if (secreto.length < 32) problemas.push('JWT_SECRET debe tener al menos 32 caracteres aleatorios');
    if (/reemplazar|secreto|password|changeme/i.test(secreto)) problemas.push('JWT_SECRET parece un valor de ejemplo');
    if (!process.env.FRONTEND_ORIGIN) problemas.push('Falta FRONTEND_ORIGIN (la URL pública del frontend)');
    const origenesInseguros = origenesPermitidos().filter((origen) => !origen.startsWith('https://'));
    if (origenesInseguros.length > 0) problemas.push(`FRONTEND_ORIGIN debe usar https: ${origenesInseguros.join(', ')}`);
    if (process.env.AUTH_DESACTIVADA === 'true') problemas.push('AUTH_DESACTIVADA=true no se permite en producción');
    // No impide arrancar: sin correo solo deja de andar "Olvidé mi contraseña".
    if (!esDemo() && (!process.env.MAIL_BREVO_API_KEY || !process.env.MAIL_FROM_EMAIL)) {
      console.warn('⚠️  Faltan MAIL_BREVO_API_KEY o MAIL_FROM_EMAIL: "Olvidé mi contraseña" no puede mandar correos.');
    }
  } else if (process.env.NODE_ENV !== 'development' && process.env.NODE_ENV !== 'test') {
    console.warn('⚠️  NODE_ENV no está definido: se usa la configuración de desarrollo. En el servidor público definí NODE_ENV=production.');
  }

  if (problemas.length > 0) {
    console.error(`Configuración insegura, el servidor no arranca:\n - ${problemas.join('\n - ')}`);
    process.exit(1);
  }
}
