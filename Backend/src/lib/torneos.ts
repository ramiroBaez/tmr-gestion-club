import type { Inscripcion, PrecioPorEdad, Torneo } from '@prisma/client';
import { ESTADOS_INSCRIPCION, type EstadoInscripcion } from '../constants/estadoInscripcion.constants.js';
import { ESTADOS_TORNEO, type EstadoTorneo } from '../constants/estadoTorneo.constants.js';
import { TIPOS_INSCRIPCION_TORNEO } from '../constants/tipoInscripcionTorneo.constants.js';

// Lógica del Excel "Inscripciones torneos" (tblTorneos, tblPreciosEdad, tblInscripciones).
//

type TorneoParaMonto = Pick<Torneo, 'id' | 'tipoInscripcion' | 'costoInscripcion'>;
type PrecioParaMonto = Pick<PrecioPorEdad, 'torneoId' | 'categoriaEdad' | 'precio' | 'precioDosCategorias'>;
type InscripcionParaCalculo = Pick<
  Inscripcion,
  'categoriaEdad1' | 'categoriaEdad2' | 'montoAPagar' | 'pagoParcial' | 'pagoTotal'
>;

// Columna "Monto a pagar":
// - Si el torneo no es "Por edad": el costo de inscripción.
// - Con 1 categoría: el precio de esa edad. Con 2: "Precio 2 categorías" de la fila de la 1ª si
//   está cargado; si no, precio 1 + precio 2.
// - Si no hay fila de precio para una categoría, se usa el costo del torneo (como el XLOOKUP).
export function calcularMontoAPagar(
  torneo: TorneoParaMonto,
  categoriaEdad1: string | null,
  categoriaEdad2: string | null,
  precios: PrecioParaMonto[],
): number {
  const costo = torneo.costoInscripcion ?? 0;
  if (torneo.tipoInscripcion !== TIPOS_INSCRIPCION_TORNEO.POR_EDAD) return costo;

  const filaDe = (categoria: string | null) =>
    precios.find((p) => p.torneoId === torneo.id && p.categoriaEdad === (categoria ?? ''));
  const precio1 = filaDe(categoriaEdad1)?.precio ?? costo;
  if (!categoriaEdad2) return precio1;

  const combo = filaDe(categoriaEdad1)?.precioDosCategorias;
  if (combo !== null && combo !== undefined) return combo;
  return precio1 + (filaDe(categoriaEdad2)?.precio ?? costo);
}

export const tienePagos = (i: Pick<Inscripcion, 'pagoTotal' | 'pagoParcial'>) => i.pagoTotal || (i.pagoParcial ?? 0) > 0;

// Decisión del usuario: el monto queda fijo con el primer pago; sin pagos sigue al torneo vigente.
export function calcularMontoEfectivo(i: InscripcionParaCalculo, torneo: TorneoParaMonto, precios: PrecioParaMonto[]) {
  return tienePagos(i) ? i.montoAPagar : calcularMontoAPagar(torneo, i.categoriaEdad1, i.categoriaEdad2, precios);
}

// Columnas "Pagado", "Saldo" y "Estado" de tblInscripciones.
export function calcularPagosInscripcion(
  i: InscripcionParaCalculo,
  torneo: Pick<Torneo, 'tipoInscripcion'>,
  montoAPagar: number,
): { pagado: number; saldo: number; estado: EstadoInscripcion } {
  const pagado = i.pagoTotal ? montoAPagar : (i.pagoParcial ?? 0);
  const saldo = montoAPagar - pagado;
  let estado: EstadoInscripcion;
  if (torneo.tipoInscripcion === TIPOS_INSCRIPCION_TORNEO.POR_EDAD && !i.categoriaEdad1) {
    estado = ESTADOS_INSCRIPCION.FALTA_CATEGORIA;
  } else if (pagado >= montoAPagar) {
    estado = ESTADOS_INSCRIPCION.PAGADO;
  } else if (pagado > 0) {
    estado = ESTADOS_INSCRIPCION.PARCIAL;
  } else {
    estado = ESTADOS_INSCRIPCION.PENDIENTE;
  }
  return { pagado, saldo, estado };
}

// Columnas "Anotados", "Pagaron", "Recaudado", "Por cobrar" y "Estado" de tblTorneos.
export function calcularResumenTorneo(
  torneo: Pick<Torneo, 'fecha' | 'cerrado'>,
  inscripciones: { pagado: number; saldo: number; estado: EstadoInscripcion }[],
) {
  const anotados = inscripciones.length;
  const pagaron = inscripciones.filter((i) => i.estado === ESTADOS_INSCRIPCION.PAGADO).length;
  const recaudado = inscripciones.reduce((total, i) => total + i.pagado, 0);
  const porCobrar = inscripciones.reduce((total, i) => total + i.saldo, 0);

  // "Listo para cerrar": ya pasó la fecha, nadie debe nada y hubo anotados.
  const hoy = new Date();
  const hoyIso = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
  let estado: EstadoTorneo;
  if (torneo.cerrado) estado = ESTADOS_TORNEO.CERRADO;
  else if (torneo.fecha.toISOString().slice(0, 10) < hoyIso && porCobrar === 0 && anotados > 0) {
    estado = ESTADOS_TORNEO.LISTO_PARA_CERRAR;
  } else estado = ESTADOS_TORNEO.ACTIVO;

  return { anotados, pagaron, recaudado, porCobrar, estado };
}
