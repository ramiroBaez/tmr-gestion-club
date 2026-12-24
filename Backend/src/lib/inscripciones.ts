import type { Prisma } from '@prisma/client';
import { prisma } from './prisma.js';
import { calcularMontoEfectivo, calcularPagosInscripcion } from './torneos.js';

const incluirRelaciones = {
  torneo: { select: { id: true, nombre: true, tipoInscripcion: true, costoInscripcion: true, fecha: true, cerrado: true } },
  alumno: { select: { id: true, nombreCompleto: true, telefono: true } },
} satisfies Prisma.InscripcionInclude;

// Inscripciones con todas las columnas calculadas de tblInscripciones (monto a pagar, pagado,
// saldo, estado, torneo activo), listas para responder o para agregar por torneo/alumno.
export async function cargarInscripciones(where: Prisma.InscripcionWhereInput = {}) {
  const inscripciones = await prisma.inscripcion.findMany({ where, include: incluirRelaciones, orderBy: { creadoEn: 'asc' } });
  const precios = await prisma.precioPorEdad.findMany({
    where: { torneoId: { in: [...new Set(inscripciones.map((i) => i.torneoId))] } },
  });

  return inscripciones.map((i) => {
    const montoAPagar = calcularMontoEfectivo(i, i.torneo, precios);
    return {
      ...i,
      montoAPagar,
      ...calcularPagosInscripcion(i, i.torneo, montoAPagar),
      fechaPago: i.fechaPago ? i.fechaPago.toISOString().slice(0, 10) : null,
      torneoActivo: !i.torneo.cerrado,
      torneo: { ...i.torneo, fecha: i.torneo.fecha.toISOString().slice(0, 10) },
    };
  });
}

export type InscripcionCalculada = Awaited<ReturnType<typeof cargarInscripciones>>[number];
