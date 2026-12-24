import type { Mes } from '../constants/mes.constants';
import type { MedioDePago } from '../constants/medioDePago.constants';
import type { EstadoSueldo } from '../constants/estadoSueldo.constants';

export interface ExtraSueldo {
  descripcion: string;
  monto: number;
}

export interface Sueldo {
  id: string;
  empleadoId: string;
  anio: number;
  mes: Mes;
  horasTrabajadas: number;
  extras: ExtraSueldo[]; // tareas ajenas a las horas, se suman al total
  pagado: boolean;
  fechaPago?: string; // ISO; solo si pagado === true
  medioDePago?: MedioDePago;
  valorHora: number; // snapshot de Empleado.valorHora (se congela al pagar)
  estado: EstadoSueldo;

  // --- Derivados (NO persistir) ---
  // pagoPorHoras -> horasTrabajadas * valorHora
  // totalAPagar  -> pagoPorHoras + suma de extras
}

// Forma en la que lo devuelve GET /api/sueldos: con los derivados ya calculados
// y el empleado embebido (solo para mostrar, no se persiste así).
export interface SueldoConDerivados extends Sueldo {
  pagoPorHoras: number;
  totalExtras: number;
  totalAPagar: number;
  empleado: { id: string; nombre: string };
}
