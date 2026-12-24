import type { Mes } from '../constants/mes.constants';

export interface Gasto {
  id: string;
  fecha: string; // ISO (YYYY-MM-DD)
  mes: Mes;
  categoria: string; // lista abierta; ver ConfiguracionGeneral.categoriasGasto
  detalle?: string;
  monto: number;
  gastoFijoId: string | null; // si viene de un gasto fijo (se genera solo cada mes)
  editadoAMano: boolean; // un gasto fijo tocado a mano ya no sigue los cambios del fijo
}
