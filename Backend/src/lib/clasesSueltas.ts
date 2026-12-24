import type { ClaseSuelta } from '@prisma/client';
import type { ConfiguracionAnualConMeses } from './configuracion.js';
import { VALORES_MES, type Mes } from '../constants/mes.constants.js';
import { ESTADOS_PAGO_CLASE, type EstadoPagoClase } from '../constants/estadoPagoClase.constants.js';

// Lógica de la hoja "Clases" del Excel (tblClases).

// Columna "Mes": =INDEX(lstMeses, MONTH(Fecha de la clase)). fecha en formato YYYY-MM-DD.
export function mesDeFecha(fecha: string): Mes {
  return VALORES_MES[Number(fecha.slice(5, 7)) - 1];
}

export function anioDeFecha(fecha: string): number {
  return Number(fecha.slice(0, 4));
}

// Columna "Precio por clase": precio de la clase suelta de ese mes en Configuración.
export function calcularPrecioClaseVigente(configuracion: ConfiguracionAnualConMeses, mes: string): number {
  return configuracion.preciosClaseSuelta.find((p) => p.mes === mes)?.precio ?? 0;
}

// Columna "Estado": sin precio cargado → "Falta precio en Config"; si no, Pagó / Debe.
export function calcularEstadoClase(clase: Pick<ClaseSuelta, 'pago'>, precioPorClase: number): EstadoPagoClase {
  if (precioPorClase === 0) return ESTADOS_PAGO_CLASE.FALTA_PRECIO;
  return clase.pago ? ESTADOS_PAGO_CLASE.PAGO : ESTADOS_PAGO_CLASE.DEBE;
}
