import { z } from 'zod';
import { LARGO_MAXIMO_PASSWORD, LARGO_MINIMO_PASSWORD, REQUISITOS_PASSWORD } from '../../constants/password.constants';

// Cambiar mi contraseña (POST /api/auth/cambiar-password). Los requisitos dependen del usuario logueado
// (no puede contener su nombre), por eso el schema se arma con ese dato. El backend valida lo mismo.
export function crearCambiarPasswordSchema(nombreUsuario: string) {
  return z
    .object({
      passwordActual: z.string().min(1, 'Ingresá tu contraseña actual'),
      passwordNueva: z
        .string()
        .min(LARGO_MINIMO_PASSWORD, `Tiene que tener al menos ${LARGO_MINIMO_PASSWORD} caracteres`)
        .max(LARGO_MAXIMO_PASSWORD, `No puede tener más de ${LARGO_MAXIMO_PASSWORD} caracteres`),
      repetirPassword: z.string().min(1, 'Repetí la contraseña nueva'),
    })
    .superRefine((d, ctx) => {
      if (nombreUsuario && d.passwordNueva.toLowerCase().includes(nombreUsuario.toLowerCase())) {
        ctx.addIssue({ code: 'custom', path: ['passwordNueva'], message: REQUISITOS_PASSWORD.SIN_USUARIO });
      }
      if (d.passwordActual && d.passwordNueva === d.passwordActual) {
        ctx.addIssue({ code: 'custom', path: ['passwordNueva'], message: REQUISITOS_PASSWORD.DISTINTA });
      }
      if (d.repetirPassword && d.repetirPassword !== d.passwordNueva) {
        ctx.addIssue({ code: 'custom', path: ['repetirPassword'], message: 'Las dos contraseñas nuevas no coinciden' });
      }
    });
}

export type CambiarPasswordInput = z.infer<ReturnType<typeof crearCambiarPasswordSchema>>;
