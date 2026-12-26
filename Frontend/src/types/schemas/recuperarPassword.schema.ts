import { z } from 'zod';
import { LARGO_MAXIMO_PASSWORD, LARGO_MINIMO_PASSWORD } from '../../constants/password.constants';

export const olvidePasswordSchema = z.object({
  email: z.string().trim().pipe(z.email('Ingresá un email válido')),
});

// Que no contenga el nombre de usuario lo valida el backend: acá todavía no se sabe de quién es el enlace.
export const restablecerPasswordSchema = z
  .object({
    passwordNueva: z
      .string()
      .min(LARGO_MINIMO_PASSWORD, `Tiene que tener al menos ${LARGO_MINIMO_PASSWORD} caracteres`)
      .max(LARGO_MAXIMO_PASSWORD, `No puede tener más de ${LARGO_MAXIMO_PASSWORD} caracteres`),
    repetirPassword: z.string().min(1, 'Repetí la contraseña nueva'),
  })
  .refine((d) => d.repetirPassword === '' || d.repetirPassword === d.passwordNueva, {
    error: 'Las dos contraseñas no coinciden',
    path: ['repetirPassword'],
  });

export type OlvidePasswordInput = z.infer<typeof olvidePasswordSchema>;
export type RestablecerPasswordInput = z.infer<typeof restablecerPasswordSchema>;
