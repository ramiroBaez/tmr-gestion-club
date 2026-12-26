// Modo demo: solo con VITE_DEMO_MODE=true. Sin la variable, la página es la de siempre.
export const MODO_DEMO = import.meta.env.VITE_DEMO_MODE === 'true';

// Usuarios ficticios que crea `npm run seed:demo` (Backend). Son públicos a propósito.
export const USUARIOS_DEMO = [
  { rol: 'Administrador', nombreUsuario: 'admin-demo', password: 'Demo-TMR-2026' },
  { rol: 'Jefe', nombreUsuario: 'jefe-demo', password: 'Jefe-TMR-2026' },
  { rol: 'Ayudante', nombreUsuario: 'ayudante-demo', password: 'Ayuda-TMR-2026' },
] as const;

// Cuentas ficticias del portal de alumnos.
export const CUENTAS_PORTAL_DEMO = [
  { rol: 'Alumno', nombreUsuario: 'alumno-demo@example.com', password: 'Alumno-TMR-2026' },
  { rol: 'Familia', nombreUsuario: 'familia-demo@example.com', password: 'Familia-TMR-2026' },
] as const;
