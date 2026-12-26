import type { EstadoInscripcion } from '../constants/estadoInscripcion.constants';
import type { EstadoPagoClase } from '../constants/estadoPagoClase.constants';
import type { MedioDePago } from '../constants/medioDePago.constants';
import type { RecibidoPor } from '../constants/recibidoPor.constants';
import type { Alumno } from './alumno';
import type { PagoCuota } from './pagoCuota';
import type { ReciboDelAlumno } from './recibo';

export interface ClaseDelAlumno {
  id: string;
  fecha: string; // YYYY-MM-DD
  total: number;
  cobrado: number;
  medioDePago: MedioDePago | null;
  recibidoPor?: RecibidoPor | null; // quién recibió el efectivo; al portal no se manda
  estado: EstadoPagoClase;
}

export interface TorneoDelAlumno {
  id: string; // de la inscripción
  nombre: string;
  fecha: string;
  categorias: string[];
  montoAPagar: number;
  pagado: number;
  saldo: number;
  estado: EstadoInscripcion;
}

// Algo que el alumno adeuda. Para una cuota, `id` es el de la cuota (sirve para registrar el pago).
export interface Pendiente {
  id: string;
  concepto: 'Cuota' | 'Clase' | 'Torneo';
  detalle: string;
  fecha: string;
  monto: number;
  precioClase?: number; // solo cuotas: para el pago por clases
}

// Vista derivada de GET /api/alumnos/:id/detalle (solo Admin).
export interface DetalleAlumno {
  alumno: Alumno;
  anio: number;
  aniosDisponibles: number[]; // de más nuevo a más viejo
  cuotas: PagoCuota[]; // las 12 del año elegido (vacío si todavía no había empezado)
  clases: ClaseDelAlumno[];
  torneos: TorneoDelAlumno[];
  pagadoEnElAnio: { cuotas: number; clases: number; torneos: number; total: number };
  recibos: ReciboDelAlumno[]; // de todos los años, con los anulados
  pendientes: Pendiente[]; // de todos los años: suma alumno.deudaTotal
}
