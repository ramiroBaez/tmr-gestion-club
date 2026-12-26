import { FORMATO_PESOS } from './formato.constants';
import type { Pendiente } from '../types/detalleAlumno';
import type { Deudor } from '../types/panel';

// Del Excel de torneos (Listas!J5): Argentina = 549 (54 + 9 para celulares).
export const CODIGO_PAIS_WHATSAPP = '549';

// Normaliza un teléfono cargado como en el Excel (ej. "1100000001") al formato de wa.me.
export function telefonoParaWhatsApp(telefono: string | null): string | null {
  let digitos = (telefono ?? '').replace(/\D/g, '').replace(/^0+/, '');
  if (!digitos) return null;
  if (digitos.startsWith(CODIGO_PAIS_WHATSAPP)) return digitos;
  if (digitos.startsWith('54')) digitos = digitos.slice(2);
  return `${CODIGO_PAIS_WHATSAPP}${digitos}`;
}

// "Apellido, Nombre" → "Nombre" para el saludo.
const nombreDePila = (nombreCompleto: string) => nombreCompleto.split(',')[1]?.trim() || nombreCompleto;

// Abre WhatsApp con el texto listo, pero lo envía la persona.
function linkWhatsApp(telefonoCargado: string | null, mensaje: string): string | null {
  const telefono = telefonoParaWhatsApp(telefonoCargado);
  return telefono ? `https://wa.me/${telefono}?text=${encodeURIComponent(mensaje)}` : null;
}

// Recordatorio de deuda en torneos (hoja Cobrar del Excel de torneos).
export function linkRecordatorioTorneoWhatsApp(alumno: { nombreCompleto: string; telefono: string | null }, torneo: string, saldo: number) {
  return linkWhatsApp(
    alumno.telefono,
    `Hola ${nombreDePila(alumno.nombreCompleto)}! Te recuerdo que tenés pendiente la inscripción a ${torneo} (${FORMATO_PESOS.format(saldo)}). ¡Gracias!`,
  );
}

// Recordatorio con todo lo que adeuda un alumno, un concepto por renglón (ficha del alumno).
export function linkRecordatorioDeudaWhatsApp(alumno: { nombreCompleto: string; telefono: string | null }, pendientes: Pendiente[]) {
  const total = pendientes.reduce((suma, p) => suma + p.monto, 0);
  const renglones = pendientes.map((p) => `- ${p.detalle}: ${FORMATO_PESOS.format(p.monto)}`).join('\n');
  return linkWhatsApp(
    alumno.telefono,
    `Hola ${nombreDePila(alumno.nombreCompleto)}! Te paso lo que tenés pendiente:\n${renglones}\nTotal: ${FORMATO_PESOS.format(total)}. ¡Gracias!`,
  );
}

// Invitación al portal. Al alumno, a su teléfono; a un tutor, WhatsApp pide elegir el contacto.
export function linkInvitacionWhatsApp(alumno: { nombreCompleto: string; telefono: string | null }, esTutor: boolean, enlace: string): string {
  const nombre = nombreDePila(alumno.nombreCompleto);
  const mensaje = esTutor
    ? `Hola! Te invito al portal del club para seguir las cuotas, clases y torneos de ${nombre}. Creá tu cuenta con este enlace (vence en 7 días y es personal):\n${enlace}`
    : `Hola ${nombre}! Ya podés ver tus cuotas, clases y torneos en el portal del club. Creá tu cuenta con este enlace (vence en 7 días y es personal):\n${enlace}`;
  return (esTutor ? null : linkWhatsApp(alumno.telefono, mensaje)) ?? `https://wa.me/?text=${encodeURIComponent(mensaje)}`;
}

// Recordatorio de cuota / clases sueltas del mes (hoja Cobrar del Excel de balance).
export function linkRecordatorioWhatsApp(deudor: Deudor, mes: string): string | null {
  const nombre = nombreDePila(deudor.alumno.nombreCompleto);
  const conceptos = [
    deudor.debeCuota > 0 ? `la cuota de ${mes} (${FORMATO_PESOS.format(deudor.debeCuota)})` : null,
    deudor.debeClases > 0 ? `clases sueltas de ${mes} (${FORMATO_PESOS.format(deudor.debeClases)})` : null,
  ].filter(Boolean);
  const mensaje =
    `Hola ${nombre}! Te recuerdo que tenés pendiente ${conceptos.join(' y ')}.` +
    (conceptos.length > 1 ? ` Total: ${FORMATO_PESOS.format(deudor.total)}.` : '') +
    ' ¡Gracias!';
  return linkWhatsApp(deudor.alumno.telefono, mensaje);
}
