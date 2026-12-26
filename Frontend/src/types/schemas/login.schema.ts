import { z } from 'zod';

export const loginSchema = z.object({
  // Email, o nombre de usuario en las cuentas anteriores al email.
  nombreUsuario: z.string().trim().min(1, 'Ingresá tu email'),
  password: z.string().min(1, 'Ingresá tu contraseña'),
});

export type LoginInput = z.infer<typeof loginSchema>;
