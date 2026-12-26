import { z } from 'zod';
import { problemaConPassword } from '../../constants/password.constants';
import { VALORES_ROL_USUARIO } from '../../constants/rolUsuario.constants';

// Alta y edición de usuarios. Al editar, la contraseña vacía significa "dejar la que tiene".
export function crearUsuarioFormSchema(modoEdicion: boolean) {
  return z
    .object({
      nombreUsuario: z
        .string()
        .trim()
        .min(2, 'Ingresá el nombre')
        .max(50, 'No puede tener más de 50 caracteres')
        .refine((nombre) => !nombre.includes('@'), 'El nombre no puede tener "@": el email va en su campo'),
      email: z.string().trim().pipe(z.email('Ingresá un email válido')),
      rol: z.enum(VALORES_ROL_USUARIO, { error: 'Elegí un rol' }),
      password: z.string(),
    })
    .superRefine((d, ctx) => {
      if (modoEdicion && d.password === '') return;
      const problema = problemaConPassword(d.password, d.nombreUsuario);
      if (problema) ctx.addIssue({ code: 'custom', path: ['password'], message: problema });
    });
}

export type UsuarioFormInput = z.infer<ReturnType<typeof crearUsuarioFormSchema>>;
