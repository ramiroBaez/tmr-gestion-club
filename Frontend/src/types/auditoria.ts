// Registro de auditoría (GET /api/auditoria, solo Admin). Vista de solo lectura: sin schema zod.

export interface CambioCampo {
  antes: unknown;
  despues: unknown;
}

export interface RegistroAuditoria {
  id: string;
  fecha: string; // ISO con hora
  usuarioId: string | null;
  nombreUsuario: string | null;
  accion: string; // Crear | Editar | Borrar | Ingreso | Ingreso fallido
  seccion: string;
  registroId: string | null;
  descripcion: string;
  // Editar: { campo: { antes, despues } }; crear/borrar: { campo: valor }; ingresos: null
  cambios: Record<string, unknown> | null;
  ip: string | null;
}

export interface RespuestaAuditoria {
  registros: RegistroAuditoria[];
  hayMas: boolean; // quedaron registros afuera del tope: acotar con los filtros
}

export interface FiltrosAuditoria {
  usuarios: { id: string; nombreUsuario: string }[];
  secciones: string[];
  acciones: string[];
}
