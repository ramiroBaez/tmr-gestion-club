import type { Mes } from '../constants/mes.constants';

export interface ResumenMensual {
  mes: Mes;
  ingresos: number;
  gastos: number;
  sueldos: number;
  totalEgresos: number;
  ganancia: number;
  porCobrar: number;
}

export interface ResumenAnual {
  anio: number;
  meses: ResumenMensual[];
  totalAnual: Omit<ResumenMensual, 'mes'>; // fila "TOTAL AÑO"
}
