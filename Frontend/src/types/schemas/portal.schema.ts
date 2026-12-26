import { z } from 'zod';
import { LARGO_MAXIMO_PASSWORD } from '../../constants/password.constants';

const email = z.string().trim().toLowerCase().pipe(z.email('Ingresá un email válido'));

export const portalLoginSchema = z.object({ email, password: z.string().min(1, 'Ingresá tu contraseña') });

// Crear la cuenta desde la invitación. El email va dos veces: si queda mal escrito, no hay cómo recuperar la
// contraseña. El largo mínimo lo valida el backend, porque con un email que ya tiene cuenta va la que ya usa.
export const crearInvitacionSchema = (pideNombre: boolean) =>
  z
    .object({
      nombre: pideNombre ? z.string().trim().min(2, 'Escribí tu nombre').max(100, 'Demasiado largo') : z.string(),
      email,
      repetirEmail: z.string().trim().toLowerCase(),
      password: z.string().min(1, 'Elegí una contraseña').max(LARGO_MAXIMO_PASSWORD, 'Demasiado larga'),
    })
    .refine((d) => d.email === d.repetirEmail, { error: 'Los dos emails no coinciden', path: ['repetirEmail'] });

export type PortalLoginInput = z.infer<typeof portalLoginSchema>;
export type ActivarInvitacionInput = z.infer<ReturnType<typeof crearInvitacionSchema>>;
