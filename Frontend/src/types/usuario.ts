import type { RolUsuario } from '../constants/rolUsuario.constants';

// Cuenta para entrar a la página (GET /api/usuarios, solo Admin).
export interface Usuario {
  id: string;
  nombreUsuario: string;
  email: string | null; // null solo en cuentas creadas antes de que existiera el email
  rol: RolUsuario;
  activo: boolean;
  creadoEn: string;
}
