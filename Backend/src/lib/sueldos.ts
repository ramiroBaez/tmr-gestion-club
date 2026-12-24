import type { Empleado, ExtraSueldo, Sueldo } from '@prisma/client';

// Sueldo por hora (decisión del usuario 2026-10-15, reemplaza sueldo fijo + hora extra del Excel):
// total = horas trabajadas × valor de la hora + extras del mes.

export type SueldoConEmpleado = Sueldo & {
  empleado: Pick<Empleado, 'id' | 'nombre' | 'valorHora'>;
  extras: ExtraSueldo[];
};

export const incluirRelaciones = {
  empleado: { select: { id: true, nombre: true, valorHora: true } },
  extras: { orderBy: { id: 'asc' as const } },
};

// El monto se congela al pagar. Mientras no esté pagado, el valor de la hora sigue al actual del empleado.
export function calcularTotalesSueldo(sueldo: SueldoConEmpleado) {
  const valorHora = sueldo.pagado ? sueldo.valorHora : sueldo.empleado.valorHora;
  const pagoPorHoras = sueldo.horasTrabajadas * valorHora;
  const totalExtras = sueldo.extras.reduce((total, extra) => total + extra.monto, 0);
  return { valorHora, pagoPorHoras, totalExtras, totalAPagar: pagoPorHoras + totalExtras };
}
