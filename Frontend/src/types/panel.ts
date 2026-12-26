import type { Mes } from '../constants/mes.constants';
import type { EstadoPagoCuota } from '../constants/estadoPagoCuota.constants';

// Vistas derivadas de las hojas "Panel" y "Cobrar" (no se persisten, sin schema zod).

// Una fila de "¿Quién me debe este mes?" / Cobrar. Decisión del usuario: las clases sueltas
// impagas del mes se suman aparte de la cuota.
export interface Deudor {
  alumno: { id: string; nombreCompleto: string; telefono: string | null };
  debeCuota: number;
  estadoCuota: EstadoPagoCuota | null; // Debe / Por vencer; null si solo debe clases
  cuotaId: string | null; // para registrar el pago desde Cobrar; null si solo debe clases
  precioClase: number; // precio de la clase suelta del mes, para el pago por clases
  debeClases: number;
  total: number;
  cuotaEnRevision?: boolean; // la familia avisó que transfirió (solo en Cobrar)
}

export interface RespuestaCobrar {
  anio: number;
  mes: Mes;
  totalACobrar: number;
  alumnosQueDeben: number;
  deudores: Deudor[];
}

export interface PanelDelMes {
  anio: number;
  mes: Mes;
  ingresos: { efectivo: number; transferencia: number; total: number };
  egresos: { alquilerCancha: number; otrosGastos: number; sueldosPagados: number; total: number };
  ganancia: number;
  alumnos: { activos: number; exentos: number; pagaron: number; deben: number; totalPorCobrar: number; sueldosPendientes: number };
  deudores: Deudor[];
}

// Pago de cuota registrado hoy desde Cobrar (GET /api/pagos/cobros/hoy).
export interface CobroDelDia {
  cuotaId: string;
  alumno: { id: string; nombreCompleto: string };
  anio: number;
  mes: Mes;
  monto: number;
  medioDePago: string | null;
  recibidoPor: string | null; // solo en efectivo
  registradoPor: string | null;
  registradoEn: string; // ISO con hora
  puedeDeshacer: boolean; // el Ayudante: solo los suyos de hoy, si nadie tocó la cuota después
}
