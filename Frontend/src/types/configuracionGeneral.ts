import type { Mes } from '../constants/mes.constants';
import type { ConfiguracionAnual } from './configuracionAnual';

export interface ConfiguracionGeneral {
  id: string;
  anioActivo: number; // temporada actualmente seleccionada
  mesActual: Mes; // derivado (no se persiste): mes de la fecha de hoy, como Config!B7 del Excel
  categoriasGasto: string[]; // catálogo editable; semilla = CATEGORIAS_GASTO_SEMILLA
  // Datos para transferir que ven los alumnos en su portal.
  aliasTransferencia: string | null;
  cbuTransferencia: string | null;
  titularTransferencia: string | null;
  categoriasEdadTorneo: string[]; // catálogo editable; semilla = CATEGORIAS_EDAD_TORNEO_SEMILLA
}

// Respuesta de GET /api/configuracion: la general + la del año activo.
export interface RespuestaConfiguracion {
  general: ConfiguracionGeneral;
  anual: ConfiguracionAnual;
}
