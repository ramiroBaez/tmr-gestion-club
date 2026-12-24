import type { Mes } from '../constants/mes.constants';
import type { CategoriaDivisionAlumno } from '../constants/categoriaDivisionAlumno.constants';
import type { TipoCuota } from '../constants/tipoCuota.constants';

export interface Alumno {
  id: string;
  nombreCompleto: string; // formato "Apellido, Nombre", igual que el Excel
  telefono: string | null; // opcional, como en el Excel
  grupoFamiliar?: string; // etiqueta libre: alumnos con el mismo valor pertenecen al mismo grupo
  esFamiliar: boolean; // activa el descuento familiar (ConfiguracionAnual.descuentoFamiliar)
  anioIngreso: number;
  mesIngreso: Mes; // no se le cobra cuota antes de este mes/año
  activo: boolean;
  categoriaDivision: CategoriaDivisionAlumno; // división de juego del club (no es la categoría de edad de torneos)
  // Tarifa de la cuota (decisión del usuario 2026-10-15). Los ven y editan Admin y Ayudante (2026-11-19).
  tipoCuota?: TipoCuota;
  becaMonto?: number | null; // Becada con monto fijo en pesos
  becaPorcentaje?: number | null; // Becada con descuento: proporción 0..1
  motivoCuota?: string | null; // nota libre

  // --- Derivados (NO persistir; los calcula GET /api/alumnos) ---
  desde: Mes | null; // mes siguiente al último mes inactivo (hasta el actual); null si !activo
  // Solo llegan al Admin: el Ayudante no ve la cuota ni la deuda de cada alumno (decisión del usuario 2026-10-15).
  cuotaActual?: number; // cuota del mes actual (año activo) con descuento si esFamiliar
  torneosAnotados: number; // count(Inscripcion) del alumno (todos los torneos)
  torneosPagados: number; // ídem con estado 'Pagado'
  // Deuda separada por concepto (decisión del usuario), a través de todos los años:
  debeCuotas?: number; // cuotas en estado 'Debe'
  debeClases?: number; // clases sueltas sin pagar con precio cargado
  debeTorneos?: number; // saldo de las inscripciones
  deudaTotal?: number; // suma de las tres
}
