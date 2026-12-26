// Registro de auditoría (decisión del usuario 2026-10-15): quién hizo qué, cuándo, con el antes y el después.
//
// Dos capas, para que no se escape nada:
// 1. `registrarAuditoria` (middleware general, en app.ts): todo pedido que modifica datos y sale bien queda
//    registrado aunque la ruta no haga nada especial (incluidas las rutas que se agreguen en el futuro).
// 2. `anotarAuditoria(res, …)` desde cada ruta: agrega la descripción entendible y el antes/después.
import type { NextFunction, Request, Response } from 'express';
import type { Prisma } from '@prisma/client';
import { prisma } from './prisma.js';
import { esDemo } from './entorno.js';

export const ACCIONES_AUDITORIA = {
  CREAR: 'Crear',
  EDITAR: 'Editar',
  BORRAR: 'Borrar',
  INGRESO: 'Ingreso',
  INGRESO_FALLIDO: 'Ingreso fallido',
  // Cobro de cuota desde la página Cobrar (Admin o Ayudante) y su anulación el mismo día.
  REGISTRAR_PAGO: 'Registrar pago',
  DESHACER_PAGO: 'Deshacer pago',
  CAMBIAR_PASSWORD: 'Cambiar contraseña',
  PEDIR_RECUPERACION: 'Pedir recuperación',
  RESTABLECER_PASSWORD: 'Restablecer contraseña',
  ENVIAR_RECORDATORIOS: 'Enviar recordatorios',
  DESCARGAR: 'Descargar',
  AVISAR_TRANSFERENCIA: 'Avisar transferencia',
  CONFIRMAR_TRANSFERENCIA: 'Confirmar transferencia',
  RECHAZAR_TRANSFERENCIA: 'Rechazar transferencia',
} as const;

export interface DetalleAuditoria {
  accion?: string;
  seccion?: string;
  registroId?: string;
  descripcion?: string;
  antes?: unknown; // registro antes del cambio (editar/borrar)
  despues?: unknown; // registro después del cambio (crear/editar)
  usuarioId?: string; // solo para el login: todavía no hay req.usuario
  nombreUsuario?: string;
  sinDatos?: boolean; // no guardar cambios ni cuerpo (ej. login)
}

// Sección según la ruta de la API (/api/<recurso>/...).
const SECCIONES: Record<string, string> = {
  auth: 'Ingresos',
  alumnos: 'Alumnos',
  pagos: 'Cuotas',
  clases: 'Clases sueltas',
  gastos: 'Gastos',
  sueldos: 'Sueldos',
  empleados: 'Empleados',
  configuracion: 'Configuración',
  torneos: 'Torneos',
  inscripciones: 'Inscripciones',
  usuarios: 'Usuarios',
  portal: 'Portal de alumnos',
  'accesos-portal': 'Portal de alumnos',
  exportar: 'Descargas',
  'avisos-transferencia': 'Transferencias',
};

const ACCION_POR_METODO: Record<string, string> = {
  POST: ACCIONES_AUDITORIA.CREAR,
  PUT: ACCIONES_AUDITORIA.EDITAR,
  PATCH: ACCIONES_AUDITORIA.EDITAR,
  DELETE: ACCIONES_AUDITORIA.BORRAR,
};

// Nunca se guardan contraseñas, hashes ni tokens, aunque vengan en el cuerpo o en el registro.
const CLAVE_SENSIBLE = /pass|clave|hash|token|secret/i;
// Campos técnicos que no aportan al leer el registro.
const CAMPOS_IGNORADOS = new Set(['id', 'creadoEn', 'actualizadoEn', 'sesionesDesde']);

function limpiar(valor: unknown): unknown {
  if (valor instanceof Date) return valor.toISOString();
  if (Array.isArray(valor)) return valor.map(limpiar);
  if (valor && typeof valor === 'object') {
    return Object.fromEntries(
      Object.entries(valor as Record<string, unknown>)
        .filter(([clave]) => !CLAVE_SENSIBLE.test(clave))
        .map(([clave, v]) => [clave, limpiar(v)]),
    );
  }
  return valor;
}

const comoObjeto = (valor: unknown): Record<string, unknown> | null =>
  valor && typeof valor === 'object' && !Array.isArray(valor) ? (limpiar(valor) as Record<string, unknown>) : null;

// Editar: solo los campos que cambiaron, { campo: { antes, despues } }. Crear/borrar: los datos del registro.
export function calcularCambios(antes: unknown, despues: unknown): Record<string, unknown> | null {
  const a = comoObjeto(antes);
  const d = comoObjeto(despues);
  const sinIgnorados = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([c]) => !CAMPOS_IGNORADOS.has(c)));
  if (a && d) {
    const cambios: Record<string, { antes: unknown; despues: unknown }> = {};
    for (const campo of new Set([...Object.keys(a), ...Object.keys(d)])) {
      if (CAMPOS_IGNORADOS.has(campo)) continue;
      if (JSON.stringify(a[campo] ?? null) !== JSON.stringify(d[campo] ?? null)) {
        cambios[campo] = { antes: a[campo] ?? null, despues: d[campo] ?? null };
      }
    }
    return Object.keys(cambios).length > 0 ? cambios : null;
  }
  if (d) return sinIgnorados(d);
  if (a) return sinIgnorados(a);
  return null;
}

// Desde una ruta: suma detalle al registro que se va a guardar al terminar el pedido.
export function anotarAuditoria(res: Response, detalle: DetalleAuditoria): void {
  res.locals.auditoria = { ...(res.locals.auditoria as DetalleAuditoria | undefined), ...detalle };
}

const METODOS_DE_LECTURA = new Set(['GET', 'HEAD', 'OPTIONS']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function debeRegistrarse(req: Request, res: Response, ruta: string): boolean {
  if (METODOS_DE_LECTURA.has(req.method)) return false;
  const esLogin = ruta === '/auth/login';
  if (esLogin) return res.statusCode === 200 || res.statusCode === 401; // ingreso correcto o fallido (no los 429)
  // Portal de alumnos: solo los ingresos fallidos (los correctos llenarían el registro; la ficha muestra el último).
  if (ruta === '/portal/login') return res.statusCode === 401;
  if (ruta === '/portal/logout' || ruta === '/portal/invitacion') return false; // no cambian datos
  if (ruta === '/auth/logout') return false; // sin sesión verificada no hay a quién atribuirlo
  return res.statusCode < 400; // solo lo que efectivamente cambió datos
}

async function guardar(req: Request, res: Response, ruta: string): Promise<void> {
  const detalle = (res.locals.auditoria as DetalleAuditoria | undefined) ?? {};
  const [, recurso = '', ...resto] = ruta.split('/');
  const seccion = detalle.seccion ?? SECCIONES[recurso] ?? recurso;
  const accion = detalle.accion ?? ACCION_POR_METODO[req.method] ?? req.method;
  const ultimoSegmento = resto.at(-1);
  const registroId =
    detalle.registroId ?? (ultimoSegmento && UUID.test(ultimoSegmento) ? ultimoSegmento : undefined);

  // Si la ruta no informó el antes/después, se guarda al menos lo que se mandó (sin datos sensibles).
  const cambios = detalle.sinDatos
    ? null
    : detalle.antes !== undefined || detalle.despues !== undefined
      ? calcularCambios(detalle.antes, detalle.despues)
      : comoObjeto(req.body);

  await prisma.registroAuditoria.create({
    data: {
      usuarioId: detalle.usuarioId ?? req.usuario?.usuarioId ?? null,
      nombreUsuario: detalle.nombreUsuario ?? req.usuario?.nombreUsuario ?? null,
      accion,
      seccion,
      registroId: registroId ?? null,
      descripcion: (detalle.descripcion ?? `${accion} en ${seccion}`).slice(0, 500),
      cambios: (cambios ?? undefined) as Prisma.InputJsonValue | undefined,
      metodo: req.method,
      ruta: req.originalUrl.slice(0, 300),
      estado: res.statusCode,
      // En la demo no se guarda: el administrador de prueba vería las IP de otros visitantes.
      ip: esDemo() ? null : (req.ip ?? null),
    },
  });
}

// Middleware general (montado en /api): registra al terminar cada pedido que modificó datos.
// Si guardar el registro falla, no se rompe la respuesta (ya se envió): queda en el log del servidor.
export function registrarAuditoria(req: Request, res: Response, next: NextFunction) {
  // La ruta se toma al entrar (relativa a /api): los routers de Express la reescriben mientras procesan.
  const ruta = req.path;
  res.on('finish', () => {
    if (!debeRegistrarse(req, res, ruta)) return;
    guardar(req, res, ruta).catch((error: unknown) => console.error('No se pudo guardar el registro de auditoría:', error));
  });
  next();
}

// Decisión del usuario: los registros se conservan 2 años.
export const ANIOS_DE_CONSERVACION = 2;

export async function borrarRegistrosVencidos(ahora = new Date()): Promise<number> {
  const limite = new Date(ahora);
  limite.setFullYear(limite.getFullYear() - ANIOS_DE_CONSERVACION);
  const { count } = await prisma.registroAuditoria.deleteMany({ where: { fecha: { lt: limite } } });
  return count;
}
