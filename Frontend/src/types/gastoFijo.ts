// Gasto que se repite todos los meses (luz, alquiler del salón): sus meses se generan solos.
export interface GastoFijo {
  id: string;
  categoria: string;
  detalle: string | null;
  monto: number; // monto vigente: lo usan los meses nuevos
  activo: boolean;
}
