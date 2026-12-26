// "Olvidé mi contraseña" (decisión del usuario 2026-12-25, como en el sistema de la Escuela N°7).
import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { Prisma, Usuario } from '@prisma/client';
import { problemaConPassword } from '../constants/password.constants.js';
import { correoDeRecuperacion, enviarCorreo } from './correo.js';
import { origenesPermitidos } from './entorno.js';
import { prisma } from './prisma.js';

export const MINUTOS_DE_VALIDEZ = 30;
export const MAXIMO_POR_HORA = 3; // por cuenta: protege la casilla de la persona y el cupo diario de envíos
export const UNA_HORA_MS = 3_600_000;
export const ENLACE_INVALIDO = 'El enlace no es válido o venció. Pedí uno nuevo.';

// En la base solo queda el hash: quien la lea no puede armar un enlace que funcione.
export const hashDeToken = (token: string) => createHash('sha256').update(token).digest('hex');

// En el fragmento (#) el token no viaja al servidor al abrir la página ni queda en sus registros.
export const urlPublica = (ruta: string) => `${origenesPermitidos()[0].replace(/\/+$/, '')}${ruta}`;
export const armarEnlace = (ruta: string, token: string) => `${urlPublica(ruta)}#token=${token}`;

// Deja sin efecto los enlaces pedidos antes (contraseña o email cambiados, cuenta dada de baja).
export async function anularEnlaces(usuarioId: string, tx: Prisma.TransactionClient = prisma): Promise<void> {
  await tx.recuperacionPassword.updateMany({ where: { usuarioId, usadoEn: null }, data: { usadoEn: new Date() } });
}

// Manda el enlace si el email es de una cuenta activa. No informa nada a quien llama: la respuesta de la API
// tiene que ser siempre la misma, para que no se pueda averiguar qué emails tienen cuenta.
export async function solicitarRecuperacion(email: string): Promise<void> {
  const usuario = await prisma.usuario.findUnique({ where: { email } });
  if (!usuario?.activo) return;

  const token = randomBytes(32).toString('hex');
  const ahora = new Date();
  const creado = await prisma.$transaction(async (tx) => {
    // Bloquea la cuenta: varios pedidos simultáneos no se saltean el tope.
    await tx.$queryRaw`SELECT id FROM "Usuario" WHERE id = ${usuario.id} FOR UPDATE`;
    await tx.recuperacionPassword.deleteMany({ where: { usuarioId: usuario.id, creadoEn: { lt: new Date(ahora.getTime() - 24 * UNA_HORA_MS) } } });
    const recientes = await tx.recuperacionPassword.count({
      where: { usuarioId: usuario.id, creadoEn: { gt: new Date(ahora.getTime() - UNA_HORA_MS) } },
    });
    if (recientes >= MAXIMO_POR_HORA) return false;
    await anularEnlaces(usuario.id, tx); // solo sirve el último enlace pedido
    await tx.recuperacionPassword.create({
      data: { usuarioId: usuario.id, tokenHash: hashDeToken(token), venceEn: new Date(ahora.getTime() + MINUTOS_DE_VALIDEZ * 60_000), creadoEn: ahora },
    });
    return true;
  });
  if (!creado) return;

  await enviarCorreo({
    para: email,
    ...correoDeRecuperacion({ nombre: usuario.nombreUsuario, enlace: armarEnlace('/restablecer-password', token), minutos: MINUTOS_DE_VALIDEZ }),
  });
}

// Cambia la contraseña con un enlace válido y cierra todas las sesiones de la persona.
export async function restablecerPassword(token: string, passwordNueva: string): Promise<{ usuario: Usuario } | { error: string }> {
  const ahora = new Date();
  const registro = await prisma.recuperacionPassword.findUnique({ where: { tokenHash: hashDeToken(token) }, include: { usuario: true } });
  if (!registro || registro.usadoEn || registro.venceEn <= ahora || !registro.usuario.activo) return { error: ENLACE_INVALIDO };

  // Una contraseña que no cumple los requisitos no gasta el enlace.
  const problema = problemaConPassword(passwordNueva, registro.usuario.nombreUsuario);
  if (problema) return { error: problema };
  const passwordHash = await bcrypt.hash(passwordNueva, 12);

  return prisma.$transaction(async (tx) => {
    // Se toma el enlace de forma atómica: dos pedidos simultáneos no lo usan dos veces.
    const { count } = await tx.recuperacionPassword.updateMany({
      where: { id: registro.id, usadoEn: null, venceEn: { gt: ahora } },
      data: { usadoEn: ahora },
    });
    if (count !== 1) return { error: ENLACE_INVALIDO };
    return { usuario: await tx.usuario.update({ where: { id: registro.usuarioId }, data: { passwordHash, sesionesDesde: new Date() } }) };
  });
}
