import type { CuotaDeMesa } from '../components/cards/MesaDelAnio';
import type { TipoVinculoPortal } from '../constants/tipoVinculoPortal.constants';
import type { ClaseDelAlumno, DetalleAlumno, Pendiente, TorneoDelAlumno } from './detalleAlumno';

// Sesión del portal de alumnos (GET /api/portal/me).
export interface CuentaPortal {
  id: string;
  nombre: string;
  email: string;
  alumnos: { id: string; nombreCompleto: string; tipo: TipoVinculoPortal }[];
}

// Lo que ve una cuenta de cada alumno suyo (GET /api/portal/alumnos/:id).
export interface DetallePortal {
  anio: number;
  aniosDisponibles: number[];
  cuotas: CuotaDeMesa[];
  clases: ClaseDelAlumno[];
  torneos: TorneoDelAlumno[];
  pagadoEnElAnio: DetalleAlumno['pagadoEnElAnio'];
  pendientes: Pendiente[];
  totalPendiente: number;
  transferencia: { alias: string | null; cbu: string | null; titular: string | null } | null;
}

// Quién entra al portal por un alumno (lo ven Admin y Jefe en la ficha).
export interface AccesosDelAlumno {
  accesos: { id: string; tipo: TipoVinculoPortal; nombre: string; email: string; ultimoIngreso: string | null }[];
  invitaciones: { id: string; tipo: TipoVinculoPortal; venceEn: string }[];
}

export interface InvitacionCreada {
  id: string;
  tipo: TipoVinculoPortal;
  venceEn: string;
  enlace: string; // solo se conoce al crearla
}
