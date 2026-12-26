// Envío de correos, sin librerías: las dos opciones reciben un POST con JSON.
// - Brevo (https://www.brevo.com): el que se usa en el servidor público.
// - Mailpit: solo en desarrollo. Los correos no salen a internet, se ven en http://localhost:8026.
import { randomUUID } from 'node:crypto';
import { setTimeout as esperar } from 'node:timers/promises';
import { esProduccion } from './entorno.js';

export interface Correo {
  para: string;
  asunto: string;
  html: string;
  texto: string;
}

interface Pedido {
  url: string;
  cabeceras: Record<string, string>;
  cuerpo: unknown;
}

const URL_BREVO = 'https://api.brevo.com/v3/smtp/email';
const TIEMPO_MAXIMO_MS = 10_000;
const ESPERAS_ENTRE_INTENTOS_MS = [2_000, 10_000]; // tres intentos en total

const remitente = () => ({ email: process.env.MAIL_FROM_EMAIL ?? '', nombre: process.env.MAIL_FROM_NAME || 'TMR Gestión del club' });

function armarPedido({ para, asunto, html, texto }: Correo): Pedido | null {
  const { email, nombre } = remitente();
  if (!email) return null;
  const claveBrevo = process.env.MAIL_BREVO_API_KEY;
  if (claveBrevo) {
    return {
      url: URL_BREVO,
      cabeceras: { 'api-key': claveBrevo },
      cuerpo: {
        sender: { email, name: nombre },
        to: [{ email: para }],
        subject: asunto,
        htmlContent: html,
        textContent: texto,
        headers: { idempotencyKey: randomUUID() }, // si se reintenta, Brevo no lo manda dos veces
      },
    };
  }
  const mailpit = process.env.MAIL_MAILPIT_URL;
  if (mailpit && !esProduccion()) {
    return {
      url: `${mailpit.replace(/\/+$/, '')}/api/v1/send`,
      cabeceras: {},
      cuerpo: { From: { Email: email, Name: nombre }, To: [{ Email: para }], Subject: asunto, HTML: html, Text: texto },
    };
  }
  return null;
}

export const correoConfigurado = () => armarPedido({ para: '', asunto: '', html: '', texto: '' }) !== null;

// Manda el correo. Si el servicio no responde o está saturado, reintenta; si lo rechaza, falla en el acto.
export async function enviarCorreo(correo: Correo): Promise<void> {
  const pedido = armarPedido(correo);
  if (!pedido) throw new Error('El envío de correos no está configurado');

  for (let intento = 0; ; intento++) {
    let problema: string;
    let reintentable = true;
    try {
      const respuesta = await fetch(pedido.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...pedido.cabeceras },
        body: JSON.stringify(pedido.cuerpo),
        signal: AbortSignal.timeout(TIEMPO_MAXIMO_MS),
      });
      if (respuesta.ok) return;
      // Solo el código y el motivo del servicio: el contenido del correo (con el enlace) nunca va al log.
      const cuerpo = (await respuesta.json().catch(() => null)) as { code?: unknown; message?: unknown } | null;
      problema = `HTTP ${respuesta.status} ${String(cuerpo?.code ?? '')} ${String(cuerpo?.message ?? '')}`.trim().slice(0, 300);
      reintentable = respuesta.status === 429 || respuesta.status >= 500;
    } catch (error) {
      problema = `sin respuesta (${error instanceof Error ? error.message : String(error)})`;
    }
    const espera = ESPERAS_ENTRE_INTENTOS_MS[intento];
    if (!reintentable || espera === undefined) throw new Error(`No se pudo enviar el correo: ${problema}`);
    await esperar(espera);
  }
}

const escaparHtml = (texto: string) =>
  texto.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

// Marco común de los correos. Estilos en línea: muchos programas de correo ignoran <style>.
const armarHtml = (contenido: string) => `<!doctype html>
<html lang="es">
  <body style="margin:0;padding:24px;background:#f1f5f9;font-family:Arial,sans-serif;color:#1f2937">
    <div style="max-width:520px;margin:0 auto;background:#ffffff;border-top:4px solid #a3c952;border-radius:8px;padding:28px;line-height:1.5">
      <p style="margin:0 0 20px;font-size:18px;font-weight:bold;color:#195d8a">TMR Gestión del club</p>
${contenido}
    </div>
  </body>
</html>`;

const boton = (enlace: string, texto: string) =>
  `<p style="margin:24px 0"><a href="${escaparHtml(enlace)}" style="display:inline-block;padding:12px 20px;background:#195d8a;color:#ffffff;border-radius:8px;font-weight:bold;text-decoration:none">${texto}</a></p>`;
const letraChica = (html: string) => `<p style="color:#6b7280;font-size:13px">${html}</p>`;

export function correoDeRecuperacion(datos: { nombre: string; enlace: string; minutos: number }): Omit<Correo, 'para'> {
  const { nombre, enlace, minutos } = datos;
  const vencimiento = `El enlace vence en ${minutos} minutos y sirve una sola vez.`;
  const aviso = 'Si no pediste este cambio, ignorá este correo: tu contraseña sigue siendo la misma. No compartas el enlace con nadie.';
  return {
    asunto: 'Restablecer tu contraseña de TMR',
    html: armarHtml(`<p>Hola ${escaparHtml(nombre)}:</p>
<p>Pediste restablecer la contraseña con la que entrás a la página del club.</p>
${boton(enlace, 'Elegir una contraseña nueva')}
<p>${vencimiento}</p>
${letraChica(aviso)}`),
    texto: `Hola ${nombre}:

Pediste restablecer la contraseña con la que entrás a la página del club. Abrí este enlace para elegir una nueva:

${enlace}

${vencimiento}

${aviso}`,
  };
}

export function correoDeConfirmacion({ nombre, enlace }: { nombre: string; enlace: string }): Omit<Correo, 'para'> {
  const motivo = 'Confirmá que este email es tuyo para recibir los recordatorios de pago del club.';
  const aviso = 'El enlace vence en 7 días. Si no creaste una cuenta en el portal de alumnos de TMR, ignorá este correo.';
  return {
    asunto: 'Confirmá tu email para el portal de TMR',
    html: armarHtml(`<p>Hola ${escaparHtml(nombre)}:</p>
<p>${motivo}</p>
${boton(enlace, 'Confirmar mi email')}
${letraChica(aviso)}`),
    texto: `Hola ${nombre}:

${motivo}

${enlace}

${aviso}`,
  };
}

const FORMATO_PESOS = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });

const tablaDeMontos = (filas: { detalle: string; monto: number }[]) =>
  `<table role="presentation" width="100%" style="border-collapse:collapse">${filas
    .map(
      (f) =>
        `<tr><td style="padding:6px 0;border-bottom:1px solid #e5e7eb">${escaparHtml(f.detalle)}</td><td align="right" style="padding:6px 0;border-bottom:1px solid #e5e7eb;white-space:nowrap">${FORMATO_PESOS.format(f.monto)}</td></tr>`,
    )
    .join('')}</table>`;

export interface DatosRecordatorio {
  nombre: string;
  alumnos: { nombreCompleto: string; pendientes: { detalle: string; monto: number }[] }[]; // solo los que deben algo
  transferencia: { alias: string | null; cbu: string | null; titular: string | null };
  enlacePortal: string;
  enlaceBaja: string;
}


export function correoDeRecordatorio({ nombre, alumnos, transferencia, enlacePortal, enlaceBaja }: DatosRecordatorio): Omit<Correo, 'para'> {
  const total = FORMATO_PESOS.format(alumnos.flatMap((a) => a.pendientes).reduce((suma, p) => suma + p.monto, 0));
  const pago = [
    transferencia.alias && `Alias: ${transferencia.alias}`,
    transferencia.cbu && `CBU: ${transferencia.cbu}`,
    transferencia.titular && (transferencia.alias || transferencia.cbu) && `A nombre de: ${transferencia.titular}`,
  ].filter((linea): linea is string => !!linea);
  const yaPago = 'Si ya pagaste, mandale el comprobante al club y no tengas en cuenta este correo.';
  const tablas = alumnos
    .map(
      (a) => `<p style="margin:20px 0 4px;font-weight:bold">${escaparHtml(a.nombreCompleto)}</p>
${tablaDeMontos(a.pendientes)}`,
    )
    .join('\n');
  return {
    asunto: 'Recordatorio de pago de TMR',
    html: armarHtml(`<p>Hola ${escaparHtml(nombre)}:</p>
<p>Te recordamos lo que está pendiente de pago en el club.</p>
${tablas}
<p style="font-size:18px"><strong>Total: ${total}</strong></p>
${pago.length > 0 ? `<p style="padding:12px 16px;background:#eff6fb;border-radius:8px"><strong>Para transferir</strong><br>${pago.map(escaparHtml).join('<br>')}</p>` : ''}
<p>${yaPago}</p>
${boton(enlacePortal, 'Ver el detalle en el portal')}
${letraChica(`<a href="${escaparHtml(enlaceBaja)}" style="color:#6b7280">Dejar de recibir estos recordatorios</a>`)}`),
    texto: `Hola ${nombre}:

Te recordamos lo que está pendiente de pago en el club.

${alumnos.map((a) => `${a.nombreCompleto}\n${a.pendientes.map((p) => `- ${p.detalle}: ${FORMATO_PESOS.format(p.monto)}`).join('\n')}`).join('\n\n')}

Total: ${total}
${pago.length > 0 ? `\nPara transferir\n${pago.join('\n')}\n` : ''}
${yaPago}

Ver el detalle: ${enlacePortal}

Dejar de recibir estos recordatorios: ${enlaceBaja}`,
  };
}

export interface DatosCorreoRecibo {
  nombre: string;
  alumno: string;
  numero: string;
  fecha: string;
  medioDePago: string | null;
  items: { detalle: string; monto: number }[];
  total: number;
  enlacePortal: string;
  enlaceBaja: string;
}

export function correoDeRecibo({ nombre, alumno, numero, fecha, medioDePago, items, total, enlacePortal, enlaceBaja }: DatosCorreoRecibo): Omit<Correo, 'para'> {
  const pago = `Pagado el ${fecha}${medioDePago ? ` (${medioDePago})` : ''}`;
  const leyenda = 'Recibo interno, no válido como factura.';
  return {
    asunto: `Comprobante de pago ${numero} de TMR`,
    html: armarHtml(`<p>Hola ${escaparHtml(nombre)}:</p>
<p>El club registró este pago. Gracias.</p>
<p style="margin:20px 0 4px"><strong>Recibo ${numero}, ${escaparHtml(alumno)}</strong><br>${escaparHtml(pago)}</p>
${tablaDeMontos(items)}
<p style="font-size:18px"><strong>Total pagado: ${FORMATO_PESOS.format(total)}</strong></p>
${boton(enlacePortal, 'Descargarlo en el portal')}
${letraChica(`${leyenda}<br><a href="${escaparHtml(enlaceBaja)}" style="color:#6b7280">Dejar de recibir recordatorios y comprobantes</a>`)}`),
    texto: `Hola ${nombre}:

El club registró este pago. Gracias.

Recibo ${numero}, ${alumno}
${pago}
${items.map((i) => `- ${i.detalle}: ${FORMATO_PESOS.format(i.monto)}`).join('\n')}

Total pagado: ${FORMATO_PESOS.format(total)}

Descargarlo en el portal: ${enlacePortal}

${leyenda}

Dejar de recibir recordatorios y comprobantes: ${enlaceBaja}`,
  };
}
