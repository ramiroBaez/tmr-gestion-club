// Formato de montos en pesos, sin decimales (como en el Excel).
export const FORMATO_PESOS = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });

// Fecha de hoy en YYYY-MM-DD según la hora local (toISOString usa UTC y después de las 21 h
// en Argentina daría el día siguiente).
export function fechaDeHoyIso(): string {
  const hoy = new Date();
  const dosDigitos = (n: number) => String(n).padStart(2, '0');
  return `${hoy.getFullYear()}-${dosDigitos(hoy.getMonth() + 1)}-${dosDigitos(hoy.getDate())}`;
}

// Para los campos opcionales de los formularios: "" (sin elegir) → undefined.
export const vacioAIndefinido = (valor: string) => valor || undefined;

// "2026-10-03" → "03/10/2026" (sin pasar por Date, para no correr el día por zona horaria).
export function formatearFecha(fechaIso: string): string {
  const [anio, mes, dia] = fechaIso.slice(0, 10).split('-');
  return `${dia}/${mes}/${anio}`;
}
