import type { TipoInscripcionTorneo } from '../constants/tipoInscripcionTorneo.constants';
import type { EstadoTorneo } from '../constants/estadoTorneo.constants';

export interface Torneo {
  id: string;
  nombre: string;
  tipoInscripcion: TipoInscripcionTorneo;
  fecha: string; // YYYY-MM-DD
  lugar: string;
  costoInscripcion: number | null; // obligatorio si 'Por categoría'; en 'Por edad' es el respaldo si falta un precio
  venceElPago: string | null; // YYYY-MM-DD
  cerrado: boolean; // fuente de verdad del estado
}

// Forma en la que lo devuelve GET /api/torneos: con las columnas calculadas de tblTorneos.
export interface TorneoConResumen extends Torneo {
  anotados: number;
  pagaron: number;
  recaudado: number;
  porCobrar: number;
  estado: EstadoTorneo; // Cerrado / Listo para cerrar / Activo
}
