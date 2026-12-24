// Medidas de seguridad: cabeceras, límite de intentos de login, sesiones revocables, CSRF y tamaños.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { cerrarTodo, iniciarServidor, prisma, vaciarBase } from './ayudantes.js';
import { LimiteIntentos } from '../src/lib/limiteIntentos.js';

let base = '';

before(async () => {
  await vaciarBase();
  base = await iniciarServidor();
});
after(cerrarTodo);

async function crearUsuario(nombreUsuario: string, rol: 'ADMIN' | 'AYUDANTE' = 'AYUDANTE') {
  return prisma.usuario.create({ data: { nombreUsuario, passwordHash: await bcrypt.hash('clave', 4), rol } });
}

async function login(nombreUsuario: string, password: string, cabeceras: Record<string, string> = {}) {
  return fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...cabeceras },
    body: JSON.stringify({ nombreUsuario, password }),
  });
}

const cookieDe = (r: Response) => (r.headers.get('set-cookie') ?? '').split(';')[0];
const pedirConCookie = (ruta: string, cookie: string) => fetch(base + ruta, { headers: { Cookie: cookie } });

test('Cabeceras de seguridad y sin X-Powered-By', async () => {
  const r = await fetch(`${base}/api/alumnos`);
  assert.equal(r.headers.get('x-powered-by'), null);
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(r.headers.get('x-frame-options'), 'DENY');
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.match(r.headers.get('content-security-policy') ?? '', /frame-ancestors 'none'/);
});

test('La cookie de sesión es httpOnly y SameSite=Strict', async () => {
  await crearUsuario('cookie');
  const r = await login('cookie', 'clave');
  assert.equal(r.status, 200);
  const setCookie = r.headers.get('set-cookie') ?? '';
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /SameSite=Strict/i);
});

test('Usuario inexistente y contraseña incorrecta responden igual', async () => {
  const inexistente = await login('no-existe', 'clave');
  const incorrecta = await login('admin', 'incorrecta', { 'X-Forwarded-For': '10.0.0.99' });
  assert.equal(inexistente.status, 401);
  assert.equal(incorrecta.status, 401);
  assert.deepEqual(await inexistente.json(), await incorrecta.json());
});

test('Tras 5 intentos fallidos se bloquea el login de ese usuario (aun con la clave correcta)', async () => {
  await crearUsuario('victima');
  for (let i = 0; i < 5; i++) assert.equal((await login('victima', `mala-${i}`)).status, 401);
  const bloqueado = await login('victima', 'clave');
  assert.equal(bloqueado.status, 429);
  assert.ok(bloqueado.headers.get('retry-after'));
  // Otro usuario desde la misma IP todavía puede entrar (el bloqueo es por usuario + IP).
  assert.equal((await login('admin', 'clave')).status, 200);
});

test('Un usuario desactivado pierde la sesión en el acto', async () => {
  const usuario = await crearUsuario('se-va');
  const cookie = cookieDe(await login('se-va', 'clave'));
  assert.equal((await pedirConCookie('/api/alumnos', cookie)).status, 200);

  await prisma.usuario.update({ where: { id: usuario.id }, data: { activo: false } });
  assert.equal((await pedirConCookie('/api/alumnos', cookie)).status, 401);
  assert.equal((await login('se-va', 'clave')).status, 401);
});

test('Cerrar sesiones (cambio de contraseña) invalida los tokens anteriores', async () => {
  const usuario = await crearUsuario('cambia-clave');
  const cookie = cookieDe(await login('cambia-clave', 'clave'));
  assert.equal((await pedirConCookie('/api/alumnos', cookie)).status, 200);

  await prisma.usuario.update({ where: { id: usuario.id }, data: { sesionesDesde: new Date(Date.now() + 2000) } });
  assert.equal((await pedirConCookie('/api/alumnos', cookie)).status, 401);
});

test('El rol se lee de la base: bajar a un admin aplica sin volver a loguearse', async () => {
  const usuario = await crearUsuario('admin-temporal', 'ADMIN');
  const cookie = cookieDe(await login('admin-temporal', 'clave'));
  assert.equal((await pedirConCookie('/api/gastos', cookie)).status, 200);

  await prisma.usuario.update({ where: { id: usuario.id }, data: { rol: 'AYUDANTE' } });
  assert.equal((await pedirConCookie('/api/gastos', cookie)).status, 403);
});

test('Se rechazan tokens sin firma (alg none) o firmados con otro secreto', async () => {
  const admin = await prisma.usuario.findUniqueOrThrow({ where: { nombreUsuario: 'admin' } });
  const payload = { usuarioId: admin.id, rol: 'ADMIN' };
  const sinFirma = jwt.sign(payload, '', { algorithm: 'none' });
  const otroSecreto = jwt.sign(payload, 'otro-secreto');
  assert.equal((await pedirConCookie('/api/gastos', `token=${sinFirma}`)).status, 401);
  assert.equal((await pedirConCookie('/api/gastos', `token=${otroSecreto}`)).status, 401);
});

test('Un pedido que modifica datos desde otro sitio (Origin ajeno) se rechaza', async () => {
  const cookie = cookieDe(await login('admin', 'clave'));
  const cuerpo = JSON.stringify({ nombre: 'x', valorHora: 1, activo: true });
  const desdeOtroSitio = await fetch(`${base}/api/empleados`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie, Origin: 'https://sitio-malicioso.com' },
    body: cuerpo,
  });
  assert.equal(desdeOtroSitio.status, 403);

  const desdeLaPagina = await fetch(`${base}/api/empleados`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie, Origin: 'http://localhost:5173' },
    body: cuerpo,
  });
  assert.equal(desdeLaPagina.status, 201);
});

test('Un cuerpo demasiado grande devuelve 413 (no 500)', async () => {
  const r = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nombreUsuario: 'admin', password: 'x'.repeat(200_000) }),
  });
  assert.equal(r.status, 413);
});

test('LimiteIntentos: bloquea al llegar al máximo y se libera al vencer la ventana', () => {
  const limite = new LimiteIntentos(3, 1000);
  const t0 = 1_000_000;
  for (let i = 0; i < 3; i++) {
    assert.equal(limite.bloqueadoPor('k', t0), 0);
    limite.registrar('k', t0);
  }
  assert.ok(limite.bloqueadoPor('k', t0 + 10) > 0);
  assert.equal(limite.bloqueadoPor('k', t0 + 1001), 0);
  limite.registrar('k', t0 + 1001);
  assert.equal(limite.bloqueadoPor('k', t0 + 1002), 0);
});
