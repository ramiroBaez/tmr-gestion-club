import type { Mes } from '../constants/mes.constants';
import type { MedioDePago } from '../constants/medioDePago.constants';
import type { RecibidoPor } from '../constants/recibidoPor.constants';
import type { EstadoPagoClase } from '../constants/estadoPagoClase.constants';

// 1 fila = 1 clase suelta (como la hoja Clases del Excel).
export interface ClaseSuelta {
  id: string;
  alumnoId: string;
  fecha: string; // YYYY-MM-DD; el año queda implícito acá, no se duplica en un campo `anio`
  mes: Mes; // derivado de la fecha (lo guarda el backend)
  pago: boolean; // en el Excel "Pagó" es una casilla sí/no
  medioDePago: MedioDePago | null; // solo si pago === true
  recibidoPor?: RecibidoPor | null; // quién recibió el efectivo; al portal no se manda
  precioPorClase: number; // congelado al pagar; si no, el vigente en Configuración para ese mes/año
  cobrado: number; // pago ? precioPorClase : 0

  // --- Derivados (NO persistir; los calcula el backend) ---
  total: number; // = precioPorClase (una clase por fila)
  estado: EstadoPagoClase; // Falta precio en Config / Pagó / Debe
}

// Forma en la que lo devuelve GET /api/clases: con el alumno embebido (solo para mostrar).
export interface ClaseSueltaConAlumno extends ClaseSuelta {
  alumno: { id: string; nombreCompleto: string };
}

export interface RespuestaClasesSueltas {
  anio: number;
  clases: ClaseSueltaConAlumno[];
}
