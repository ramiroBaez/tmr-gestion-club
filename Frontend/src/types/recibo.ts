// Comprobante de pago interno (no es factura). El portal recibe solo los vigentes.
export interface ReciboDelAlumno {
  id: string;
  numero: string; // "000123"
  fecha: string; // YYYY-MM-DD, día del pago
  total: number;
  medioDePago: string | null; // en torneos el club no carga el medio
  detalle: string[];
  anulado: boolean;
}
