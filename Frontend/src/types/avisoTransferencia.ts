import type { EstadoAvisoTransferencia } from '../constants/estadoAvisoTransferencia.constants';

// Aviso de "Ya transferí" como lo ve la familia en el portal.
export interface AvisoDelPortal {
  id: string;
  estado: EstadoAvisoTransferencia;
  fecha: string; // YYYY-MM-DD
  total: number;
  detalle: string[];
  motivoRechazo: string | null;
  puedeRetirar: boolean; // en revisión y lo mandó esta cuenta
}

// Aviso para revisar en Cobrar (GET /api/avisos-transferencia, solo Admin y Jefe).
export interface AvisoARevisar {
  id: string;
  alumno: { id: string; nombreCompleto: string };
  nombreCuenta: string;
  fecha: string;
  numeroOperacion: string | null;
  total: number;
  creadoEn: string;
  items: { id: string; detalle: string; monto: number }[];
  tieneFoto: boolean;
  mismoNumero: { alumno: string; estado: EstadoAvisoTransferencia }[]; // otros avisos con ese número de operación
}
