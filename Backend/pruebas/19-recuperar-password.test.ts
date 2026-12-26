// "Olvidé mi contraseña": enlace por correo. Brevo se simula interceptando fetch: no sale ningún correo real.
import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as esperar } from 'node:timers/promises';
import bcrypt from 'bcryptjs';
import { Cliente, cerrarTodo, iniciarServidor, prisma, vaciarBase } from './ayudantes.js';
import { hashDeToken } from '../src/lib/recuperacion.js';

const EMAIL = 'ana@example.com';
const NUEVA = 'pelota-cancha-92';
const fetchReal = globalThis.fetch;
let correos: any[] = [];
let respuestasDeBrevo: number[] = []; // códigos a devolver antes de empezar a aceptar
let base = '';
let ip = 0;

before(async () => {
  await vaciarBase();
  base = await iniciarServidor();
  process.env.MAIL_BREVO_API_KEY = 'clave-de-prueba';
  process.env.MAIL_FROM_EMAIL = 'club@example.com';
  globalThis.fetch = async (url, opciones) => {
    if (String(url) !== 'https://api.brevo.com/v3/smtp/email') return fetchReal(url, opciones);
    const estado = respuestasDeBrevo.shift() ?? 201;
    if (estado === 201) correos.push({ ...JSON.parse(String(opciones?.body)), clave: (opciones?.headers as any)['api-key'] });
    return new Response('{}', { status: estado });
  };
});
beforeEach(async () => {
  correos = [];
  respuestasDeBrevo = [];
  await prisma.usuario.deleteMany({ where: { email: EMAIL } });
  await prisma.usuario.create({ data: { nombreUsuario: 'ana', email: EMAIL, passwordHash: await bcrypt.hash('clave', 4), rol: 'AYUDANTE' } });
});
after(async () => {
  globalThis.fetch = fetchReal;
  delete process.env.MAIL_BREVO_API_KEY;
  await cerrarTodo();
});

// Cada pedido sale de otra IP, salvo que se indique una: así no se mezcla con el tope por IP.
const post = (ruta: string, cuerpo: unknown, desde = `10.1.0.${++ip}`, cookie = '') =>
  fetchReal(`${base}/api/auth/${ruta}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': desde, Cookie: cookie },
    body: JSON.stringify(cuerpo),
  });
const login = (password: string, desde?: string) => post('login', { nombreUsuario: EMAIL, password }, desde);
const restablecer = (token: string, passwordNueva = NUEVA, desde?: string) => post('restablecer-password', { token, passwordNueva }, desde);

async function pedirEnlace() {
  const previos = correos.length;
  assert.equal((await post('olvide-password', { email: EMAIL })).status, 200);
  for (let i = 0; i < 100 && correos.length === previos; i++) await esperar(50);
  const enlace = /(http\S+)\/restablecer-password#token=([0-9a-f]{64})/.exec(correos.at(-1)?.textContent ?? '');
  assert.ok(enlace, 'no llegó el correo con el enlace');
  return enlace[2];
}

test('Recupera la contraseña: correo, cambio, sesiones cerradas y enlace de un solo uso', async () => {
  const cookie = ((await login('clave')).headers.get('set-cookie') ?? '').split(';')[0];
  await esperar(1100); // las sesiones se comparan por segundo
  const token = await pedirEnlace();
  assert.deepEqual(correos[0].to, [{ email: EMAIL }]);
  assert.equal(correos[0].sender.email, 'club@example.com');
  assert.ok(correos[0].htmlContent.includes(token));

  const registro = await prisma.recuperacionPassword.findFirstOrThrow({ where: { usuario: { email: EMAIL } } });
  assert.equal(registro.tokenHash, hashDeToken(token));

  assert.equal((await restablecer(token)).status, 204);
  assert.equal((await login('clave')).status, 401);
  assert.equal((await login(NUEVA)).status, 200);
  assert.equal((await fetchReal(`${base}/api/auth/me`, { headers: { Cookie: cookie } })).status, 401);
  assert.equal((await restablecer(token, 'otra-clave-larga')).status, 400);

  await esperar(300);
  const actividad = JSON.stringify(await prisma.registroAuditoria.findMany());
  assert.ok(actividad.includes('Restablecer contraseña') && actividad.includes('Pedir recuperación'));
  assert.ok(!actividad.includes(token) && !actividad.includes(NUEVA), 'la actividad no puede tener el token ni la contraseña');
});

test('Responde igual exista o no la cuenta, y no manda nada a inexistentes ni dados de baja', async () => {
  await prisma.usuario.update({ where: { email: EMAIL }, data: { activo: false } });
  const baja = await post('olvide-password', { email: EMAIL });
  const inexistente = await post('olvide-password', { email: 'nadie@example.com' });
  assert.equal(baja.status, 200);
  assert.deepEqual(await baja.json(), await inexistente.json());
  await esperar(300);
  assert.equal(correos.length, 0);
});

test('Solo sirve el último enlace, vence y no lo gasta una contraseña que no cumple los requisitos', async () => {
  const primero = await pedirEnlace();
  const segundo = await pedirEnlace();
  assert.equal((await restablecer(primero)).status, 400);
  assert.equal((await restablecer(segundo, 'corta')).status, 400);
  assert.equal((await restablecer(segundo, 'contiene-ana-adentro')).status, 400);
  await prisma.recuperacionPassword.updateMany({ data: { venceEn: new Date() } });
  assert.equal((await restablecer(segundo)).status, 400);
  await prisma.recuperacionPassword.updateMany({ data: { venceEn: new Date(Date.now() + 60_000) } });
  assert.equal((await restablecer(segundo)).status, 204);
});

test('Dos usos simultáneos del mismo enlace: solo uno cambia la contraseña', async () => {
  const token = await pedirEnlace();
  const estados = (await Promise.all([restablecer(token), restablecer(token, 'otra-clave-larga')])).map((r) => r.status);
  assert.deepEqual(estados.sort(), [204, 400]);
});

test('Cambiar el email o dar de baja la cuenta anula los enlaces pendientes', async () => {
  const admin = await Cliente.como('admin');
  const { id } = await prisma.usuario.findUniqueOrThrow({ where: { email: EMAIL } });
  const token = await pedirEnlace();
  assert.equal((await admin.put(`/api/usuarios/${id}`, { email: 'otra@example.com' })).status, 200);
  assert.equal((await restablecer(token)).status, 400);
  assert.equal((await admin.put(`/api/usuarios/${id}`, { email: EMAIL })).status, 200);

  const otro = await pedirEnlace();
  await admin.put(`/api/usuarios/${id}`, { activo: false });
  await admin.put(`/api/usuarios/${id}`, { activo: true });
  assert.equal((await restablecer(otro)).status, 400);
});

test('Topes: 3 correos por hora por cuenta (aun simultáneos) y 5 pedidos por IP', async () => {
  await Promise.all(Array.from({ length: 6 }, () => post('olvide-password', { email: EMAIL })));
  await esperar(800);
  assert.equal(correos.length, 3);

  for (let i = 0; i < 5; i++) assert.equal((await post('olvide-password', { email: 'nadie@example.com' }, '10.2.0.1')).status, 200);
  const bloqueado = await post('olvide-password', { email: 'nadie@example.com' }, '10.2.0.1');
  assert.equal(bloqueado.status, 429);
  assert.ok(bloqueado.headers.get('retry-after'));
});

test('Quien se bloqueó probando contraseñas entra en el acto con la nueva', async () => {
  const desde = '10.3.0.1';
  for (let i = 0; i < 5; i++) await login(`mala-${i}`, desde);
  assert.equal((await login('clave', desde)).status, 429);
  assert.equal((await restablecer(await pedirEnlace(), NUEVA, desde)).status, 204);
  assert.equal((await login(NUEVA, desde)).status, 200);
});

test('Si Brevo falla un momento, reintenta', async () => {
  respuestasDeBrevo = [503];
  await pedirEnlace();
  assert.equal(correos.length, 1);
});

test('Sin correo configurado avisa, y en la demo está bloqueado', async () => {
  delete process.env.MAIL_BREVO_API_KEY;
  assert.equal((await post('olvide-password', { email: EMAIL })).status, 503);
  process.env.MAIL_BREVO_API_KEY = 'clave-de-prueba';
  process.env.DEMO_MODE = 'true';
  assert.equal((await post('olvide-password', { email: EMAIL })).status, 403);
  assert.equal((await restablecer('x')).status, 403);
  delete process.env.DEMO_MODE;
});
