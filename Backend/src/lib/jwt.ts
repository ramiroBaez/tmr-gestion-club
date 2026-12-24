import jwt from 'jsonwebtoken';
import type { RolUsuario } from '@prisma/client';

function obtenerSecreto(): string {
  const secreto = process.env.JWT_SECRET;
  if (!secreto) {
    throw new Error('Falta la variable de entorno JWT_SECRET');
  }
  return secreto;
}

export interface PayloadToken {
  usuarioId: string;
  rol: RolUsuario;
}

// Lo que trae un token ya verificado: iat = segundos epoch en que se emitió (lo agrega jsonwebtoken).
export interface TokenVerificado extends PayloadToken {
  iat: number;
}

const ALGORITMO = 'HS256';

export function firmarToken(payload: PayloadToken): string {
  return jwt.sign(payload, obtenerSecreto(), { expiresIn: '7d', algorithm: ALGORITMO });
}

// Solo se acepta el algoritmo con el que firmamos (evita trucos como tokens "alg: none").
export function verificarToken(token: string): TokenVerificado {
  return jwt.verify(token, obtenerSecreto(), { algorithms: [ALGORITMO] }) as TokenVerificado;
}
