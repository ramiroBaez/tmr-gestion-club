import type { EstadoInscripcion } from '../constants/estadoInscripcion.constants';
import type { TipoInscripcionTorneo } from '../constants/tipoInscripcionTorneo.constants';

export interface Inscripcion {
  id: string;
  torneoId: string;
  alumnoId: string;
  categoriaEdad1: string | null; // solo en torneos 'Por edad'
  categoriaEdad2: string | null; // solo si se anota en 2 categorías
  montoAPagar: number; // congelado al primer pago; sin pagos, el vigente del torneo
  pagoParcial: number | null; // monto cargado a mano si paga de a partes
  pagoTotal: boolean; // "Pagó todo" en el Excel
  fechaPago: string | null; // YYYY-MM-DD; solo con "Pagó todo" (se completa con hoy, editable)

  // --- Derivados (NO persistir; los calcula el backend) ---
  pagado: number; // pagoTotal ? montoAPagar : pagoParcial
  saldo: number; // montoAPagar - pagado
  estado: EstadoInscripcion; // Falta categoría / Pagado / Parcial / Pendiente
  torneoActivo: boolean;
}

// Forma en la que lo devuelve GET /api/inscripciones.
export interface InscripcionConRelaciones extends Inscripcion {
  torneo: {
    id: string;
    nombre: string;
    tipoInscripcion: TipoInscripcionTorneo;
    costoInscripcion: number | null;
    fecha: string;
    cerrado: boolean;
  };
  alumno: { id: string; nombreCompleto: string; telefono: string | null };
}
