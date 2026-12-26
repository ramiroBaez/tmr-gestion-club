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

// Estilos en línea: muchos programas de correo ignoran <style>.
export function correoDeRecuperacion(datos: { nombre: string; enlace: string; minutos: number }): Omit<Correo, 'para'> {
  const { nombre, enlace, minutos } = datos;
  const vencimiento = `El enlace vence en ${minutos} minutos y sirve una sola vez.`;
  const aviso = 'Si no pediste este cambio, ignorá este correo: tu contraseña sigue siendo la misma. No compartas el enlace con nadie.';
  return {
    asunto: 'Restablecer tu contraseña de TMR',
    html: `<!doctype html>
<html lang="es">
  <body style="margin:0;padding:24px;background:#f1f5f9;font-family:Arial,sans-serif;color:#1f2937">
    <div style="max-width:520px;margin:0 auto;background:#ffffff;border-top:4px solid #a3c952;border-radius:8px;padding:28px;line-height:1.5">
      <p style="margin:0 0 20px;font-size:18px;font-weight:bold;color:#195d8a">TMR Gestión del club</p>
      <p>Hola ${escaparHtml(nombre)}:</p>
      <p>Pediste restablecer la contraseña con la que entrás a la página del club.</p>
      <p style="margin:24px 0"><a href="${escaparHtml(enlace)}" style="display:inline-block;padding:12px 20px;background:#195d8a;color:#ffffff;border-radius:8px;font-weight:bold;text-decoration:none">Elegir una contraseña nueva</a></p>
      <p>${vencimiento}</p>
      <p style="color:#6b7280;font-size:13px">${aviso}</p>
    </div>
  </body>
</html>`,
    texto: `Hola ${nombre}:

Pediste restablecer la contraseña con la que entrás a la página del club. Abrí este enlace para elegir una nueva:

${enlace}

${vencimiento}

${aviso}`,
  };
}
