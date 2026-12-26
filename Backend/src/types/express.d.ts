import type { PayloadToken } from '../lib/jwt.js';

declare global {
  namespace Express {
    interface Request {
      // nombreUsuario: lo carga requiereAutenticacion desde la base (para el registro de auditoría).
      usuario?: PayloadToken & { nombreUsuario?: string };
      // Cuenta del portal de alumnos (requiereCuentaPortal). Nunca convive con `usuario`.
      cuentaPortal?: { id: string; nombre: string; email: string };
    }
  }
}
