import type { CuotaDeMesa } from '../components/cards/MesaDelAnio';
import type { TipoVinculoPortal } from '../constants/tipoVinculoPortal.constants';
import type { AvisoDelPortal } from './avisoTransferencia';
import type { ReciboDelAlumno } from './recibo';
import type { ClaseDelAlumno, DetalleAlumno, Pendiente, TorneoDelAlumno } from './detalleAlumno';

// Sesión del portal de alumnos (GET /api/portal/me).
export interface CuentaPortal {
  id: string;
  nombre: string;
  email: string;
  emailConfirmado: boolean; // sin confirmar no recibe recordatorios
  recibeRecordatorios: boolean;
  recordatoriosAlTutor: boolean; // el alumno tiene un tutor con cuenta: le llegan solo al tutor
  alumnos: { id: string; nombreCompleto: string; tipo: TipoVinculoPortal }[];
}

export type PendientePortal = Pendiente & { enRevision: boolean }; // ya avisó que lo transfirió

// Lo que ve una cuenta de cada alumno suyo (GET /api/portal/alumnos/:id).
export interface DetallePortal {
  anio: number;
  aniosDisponibles: number[];
  cuotas: CuotaDeMesa[];
  clases: ClaseDelAlumno[];
  torneos: TorneoDelAlumno[];
  pagadoEnElAnio: DetalleAlumno['pagadoEnElAnio'];
  pendientes: PendientePortal[];
  avisos: AvisoDelPortal[]; // "Ya transferí" en revisión o rechazados hace poco
  recibos: ReciboDelAlumno[]; // de todos los años
  totalPendiente: number;
  transferencia: { alias: string | null; cbu: string | null; titular: string | null } | null;
}

// Quién entra al portal por un alumno (lo ven Admin y Jefe en la ficha).
export interface AccesosDelAlumno {
  accesos: { id: string; tipo: TipoVinculoPortal; nombre: string; email: string; ultimoIngreso: string | null; emailConfirmado: boolean; recibeRecordatorios: boolean }[];
  invitaciones: { id: string; tipo: TipoVinculoPortal; venceEn: string }[];
}

export interface InvitacionCreada {
  id: string;
  tipo: TipoVinculoPortal;
  venceEn: string;
  enlace: string; // solo se conoce al crearla
}

// Recordatorios de pago por mail (GET /api/configuracion/recordatorios).
export interface EstadoRecordatorios {
  recordatoriosActivos: boolean;
  cuentas: { total: number; reciben: number; sinConfirmar: number; dadosDeBaja: number };
  ultimoEnvio: { fecha: string; cantidad: number } | null;
  saleAhora: boolean; // hoy es día de envío
}
