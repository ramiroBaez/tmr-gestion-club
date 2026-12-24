import type { Mes } from '../constants/mes.constants';

export interface CuotaMensualConfig {
  mes: Mes;
  cuotaMensual: number;
}

export interface PrecioClaseSueltaConfig {
  mes: Mes;
  precio: number;
}

export interface ConfiguracionAnual {
  id: string;
  anio: number;
  descuentoFamiliar: number; // proporción 0..1 (ej. 0.15 = 15%)
  cuotasMensuales: CuotaMensualConfig[]; // la cuota sube durante el año
  preciosClaseSuelta: PrecioClaseSueltaConfig[]; // idem

  // --- Derivado (NO persistir; lo calcula el backend) ---
  cuotaDelMesActual: number; // cuotasMensuales del mes actual (Config!B8 del Excel)
}
