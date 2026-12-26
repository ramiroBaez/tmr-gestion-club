import type { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';

export function manejadorDeErrores(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  // Editar/borrar un registro que no existe (o que otro usuario ya borró).
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
    res.status(404).json({ error: 'No se encontró el registro (puede que otra persona lo haya cambiado o borrado recién). Recargá la página.' });
    return;
  }
  // Registro relacionado inexistente (ej. un id de alumno o torneo que no existe).
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003') {
    res.status(400).json({ error: 'Hace referencia a un registro que no existe' });
    return;
  }
  // Cuerpo con JSON mal formado (lo detecta express.json()).
  if (typeof err === 'object' && err !== null && (err as { type?: string }).type === 'entity.parse.failed') {
    res.status(400).json({ error: 'El cuerpo del pedido no es un JSON válido' });
    return;
  }
  // Cuerpo más grande que el tope de express.json() (ver app.ts).
  if (typeof err === 'object' && err !== null && (err as { type?: string }).type === 'entity.too.large') {
    res.status(413).json({ error: 'El pedido es demasiado grande' });
    return;
  }
  console.error(err);
  res.status(500).json({ error: 'Error interno del servidor' });
}
