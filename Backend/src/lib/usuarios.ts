import type { Prisma, Usuario } from '@prisma/client';
import { z } from 'zod';
import { prisma } from './prisma.js';

// Los emails se guardan y se comparan siempre en minúsculas.
export const emailSchema = z.string().trim().toLowerCase().max(200).pipe(z.email('Ingresá un email válido'));

// Sin "@": así un nombre de usuario nunca se confunde con el email de otra persona al ingresar.
export const nombreUsuarioSchema = z
  .string()
  .trim()
  .min(2, 'El nombre debe tener al menos 2 caracteres')
  .max(50, 'El nombre no puede tener más de 50 caracteres')
  .refine((nombre) => !nombre.includes('@'), 'El nombre no puede tener "@"');

// Lo que la API devuelve de un usuario: nunca el hash de la contraseña.
export const seleccionPublica = {
  id: true,
  nombreUsuario: true,
  email: true,
  rol: true,
  activo: true,
  creadoEn: true,
} satisfies Prisma.UsuarioSelect;

// Se ingresa con el email; los usuarios anteriores a este cambio también pueden usar su nombre de usuario.
export async function buscarPorIdentificador(identificador: string): Promise<Usuario | null> {
  if (identificador.includes('@')) {
    const porEmail = await prisma.usuario.findUnique({ where: { email: identificador.toLowerCase() } });
    if (porEmail) return porEmail;
  }
  return prisma.usuario.findUnique({ where: { nombreUsuario: identificador } });
}

// Mensaje si el nombre o el email ya los usa otra cuenta (sin distinguir mayúsculas); null si están libres.
export async function conflictoDeDatos(datos: { nombreUsuario?: string; email?: string }, idPropio?: string): Promise<string | null> {
  const otro = idPropio ? { id: { not: idPropio } } : {};
  if (datos.email && (await prisma.usuario.count({ where: { ...otro, email: datos.email } })) > 0) {
    return 'Ya hay un usuario con ese email';
  }
  if (
    datos.nombreUsuario &&
    (await prisma.usuario.count({ where: { ...otro, nombreUsuario: { equals: datos.nombreUsuario, mode: 'insensitive' } } })) > 0
  ) {
    return 'Ya hay un usuario con ese nombre';
  }
  return null;
}
