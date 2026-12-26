import type { Mes } from '../constants/mes.constants';
import type { MedioDePago } from '../constants/medioDePago.constants';
import type { RecibidoPor } from '../constants/recibidoPor.constants';
import type { EstadoPagoCuota } from '../constants/estadoPagoCuota.constants';
import type { TipoCuota } from '../constants/tipoCuota.constants';

export interface PagoCuota {
  id: string;
  alumnoId: string;
  anio: number;
  mes: Mes;
  pago: boolean; // "Pagó" (0/1) en el Excel
  fechaPago: string | null; // YYYY-MM-DD; solo si pago === true (se completa con hoy, editable)
  medioDePago: MedioDePago | null; // solo si pago === true
  recibidoPor?: RecibidoPor | null; // quién recibió el efectivo; al portal no se manda
  cuota: number; // con descuento familiar o beca; congelada al pagar, si no sigue a la Configuración vigente
  cobrado: number; // sin pago parcial (igual que el Excel): pago ? cuota : 0
  estado: EstadoPagoCuota; // derivado (no se persiste): depende de la fecha de hoy
  noVino: boolean;
  activoEseMes: boolean; // estaba activo ese mes (puede diferir de Alumno.activo actual)
  tipoCuota?: TipoCuota; // tarifa de esa fila 
  clasesPagadas: number | null; // pago por clases: cantidad de clases (cuota = clases × precio); null = mes entero
  precioClase: number; // precio de la clase suelta de ese mes (para calcular el pago por clases)
}

// Forma en la que lo devuelve GET /api/pagos: con el alumno embebido (solo para mostrar).
export interface PagoCuotaConAlumno extends PagoCuota {
  alumno: { id: string; nombreCompleto: string; telefono: string | null; esFamiliar: boolean };
}

export interface RespuestaPagosCuota {
  anio: number;
  cuotas: PagoCuotaConAlumno[];
}
