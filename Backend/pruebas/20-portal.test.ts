// Portal de alumnos: invitaciones, cuentas separadas de las del club y que cada una vea solo lo suyo.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as esperar } from 'node:timers/promises';
import { ANIO, Cliente, cargarConfiguracion, cerrarTodo, crearAlumno, iniciarServidor, prisma, vaciarBase } from './ayudantes.js';

const PASSWORD = 'pelota-cancha-92';
let admin: Cliente;
let ana: string;
let beto: string;
let caro: string;
let portalAna: Cliente;

const fetchReal = globalThis.fetch;
let correos: any[] = [];

before(async () => {
  await vaciarBase();
  admin = await Cliente.como('admin');
  await cargarConfiguracion(admin);
  ana = (await crearAlumno(admin, { nombreCompleto: 'Alumna, Ana' })).id;
  beto = (await crearAlumno(admin, { nombreCompleto: 'Hijo, Beto' })).id;
  caro = (await crearAlumno(admin, { nombreCompleto: 'Hija, Caro' })).id;
  process.env.MAIL_BREVO_API_KEY = 'clave-de-prueba';
  process.env.MAIL_FROM_EMAIL = 'club@example.com';
  globalThis.fetch = async (url, opciones) => {
    if (String(url) !== 'https://api.brevo.com/v3/smtp/email') return fetchReal(url, opciones);
    correos.push(JSON.parse(String(opciones?.body)));
    return new Response('{}', { status: 201 });
  };
});
after(async () => {
  globalThis.fetch = fetchReal;
  delete process.env.MAIL_BREVO_API_KEY;
  await cerrarTodo();
});

const nuevo = async () => new Cliente(await iniciarServidor());
async function invitar(alumnoId: string, tipo: 'Alumno' | 'Tutor') {
  const r = await admin.post(`/api/accesos-portal/alumnos/${alumnoId}/invitaciones`, { tipo });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const token = /\/portal\/invitacion#token=([0-9a-f]{64})$/.exec(r.body.enlace)?.[1];
  assert.ok(token);
  return token;
}
async function activar(token: string, datos: Record<string, string>) {
  const cliente = await nuevo();
  return { cliente, r: await cliente.post('/api/portal/activar', { token, password: PASSWORD, ...datos }) };
}

test('Solo Admin y Jefe manejan los accesos', async () => {
  const ayudante = await Cliente.como('ayudante');
  const jefe = await Cliente.como('jefe');
  assert.equal((await ayudante.get(`/api/accesos-portal/alumnos/${ana}`)).status, 403);
  assert.equal((await ayudante.post(`/api/accesos-portal/alumnos/${ana}/invitaciones`, { tipo: 'Alumno' })).status, 403);
  assert.equal((await ayudante.delete('/api/accesos-portal/vinculos/x')).status, 403);
  assert.equal((await (await nuevo()).get(`/api/accesos-portal/alumnos/${ana}`)).status, 401);
  assert.equal((await jefe.get(`/api/accesos-portal/alumnos/${ana}`)).status, 200);
  assert.equal((await jefe.post('/api/accesos-portal/alumnos/no-existe/invitaciones', { tipo: 'Alumno' })).status, 404);
});

test('El alumno crea su cuenta con la invitación, que sirve una sola vez', async () => {
  const anterior = await invitar(ana, 'Alumno');
  const token = await invitar(ana, 'Alumno');
  assert.equal((await activar(anterior, { email: 'ana@example.com' })).r.status, 400, 'vale solo la última');
  const guardada = await prisma.invitacionPortal.findFirstOrThrow({ where: { alumnoId: ana } });
  assert.ok(!JSON.stringify(guardada).includes(token), 'en la base queda solo el hash');

  const info = await (await nuevo()).post('/api/portal/invitacion', { token });
  assert.deepEqual(info.body, { nombreAlumno: 'Alumna, Ana', tipo: 'Alumno' });
  assert.equal((await activar(token, { email: 'ana@example.com', password: 'corta' })).r.status, 400, 'no gasta la invitación');

  const { cliente, r } = await activar(token, { email: 'Ana@Example.com' });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  portalAna = cliente;
  assert.deepEqual((await portalAna.get('/api/portal/me')).body.alumnos, [{ id: ana, nombreCompleto: 'Alumna, Ana', tipo: 'Alumno' }]);
  assert.equal((await activar(token, { email: 'otra@example.com' })).r.status, 400);
  assert.equal((await admin.post(`/api/accesos-portal/alumnos/${ana}/invitaciones`, { tipo: 'Alumno' })).status, 409, 'una cuenta propia por alumno');
});

test('Una invitación vencida o anulada no sirve', async () => {
  const vencida = await invitar(beto, 'Tutor');
  await prisma.invitacionPortal.updateMany({ where: { alumnoId: beto }, data: { venceEn: new Date() } });
  assert.equal((await activar(vencida, { nombre: 'X', email: 'x@example.com' })).r.status, 400);
  const anulada = await invitar(beto, 'Tutor');
  const [{ id }] = (await admin.get(`/api/accesos-portal/alumnos/${beto}`)).body.invitaciones;
  assert.equal((await admin.delete(`/api/accesos-portal/invitaciones/${id}`)).status, 204);
  assert.equal((await activar(anulada, { nombre: 'X', email: 'x@example.com' })).r.status, 400);
});

test('Un tutor suma varios hijos a la misma cuenta, con su contraseña', async () => {
  const deBeto = await invitar(beto, 'Tutor');
  assert.equal((await activar(deBeto, { email: 'mama@example.com' })).r.status, 400, 'falta el nombre');
  assert.equal((await activar(deBeto, { nombre: 'Mamá', email: 'mama@example.com' })).r.status, 201);

  const deCaro = await invitar(caro, 'Tutor');
  assert.equal((await activar(deCaro, { nombre: 'Intruso', email: 'mama@example.com', password: 'otra-clave-larga' })).r.status, 400);
  const { cliente, r } = await activar(deCaro, { nombre: 'Mamá', email: 'mama@example.com' });
  assert.equal(r.status, 201);
  assert.deepEqual(r.body.alumnos.map((a: any) => a.id), [caro, beto]);
  assert.equal(await prisma.cuentaPortal.count({ where: { email: 'mama@example.com' } }), 1);
  for (const id of [beto, caro]) assert.equal((await cliente.get(`/api/portal/alumnos/${id}`)).status, 200);
  assert.equal((await cliente.get(`/api/portal/alumnos/${ana}`)).status, 404);
});

test('Dos activaciones simultáneas de la misma invitación crean una sola cuenta', async () => {
  const token = await invitar(beto, 'Alumno');
  const estados = (await Promise.all([activar(token, { email: 'b1@example.com' }), activar(token, { email: 'b2@example.com' })])).map(({ r }) => r.status);
  assert.deepEqual(estados.sort(), [201, 400]);
  assert.equal(await prisma.vinculoPortal.count({ where: { alumnoId: beto, tipo: 'Alumno' } }), 1);
  assert.equal((await activar(await invitar(caro, 'Alumno'), { email: 'ana@example.com' })).r.status, 409, 'el email ya es de otro alumno');
});

test('Ve exactamente la misma deuda que la ficha del club, sin la tarifa ni los motivos', async () => {
  await admin.put(`/api/alumnos/${ana}`, { tipoCuota: 'Becada', becaMonto: 4321, becaPorcentaje: null, motivoCuota: 'MOTIVO-PRIVADO' });
  await admin.post('/api/clases', { fecha: `${ANIO}-02-10`, alumnoId: ana, pago: false });
  const ficha = (await admin.get(`/api/alumnos/${ana}/detalle`)).body;
  const r = await portalAna.get(`/api/portal/alumnos/${ana}`);
  assert.equal(r.status, 200);
  assert.equal(r.body.totalPendiente, ficha.alumno.deudaTotal);
  assert.ok(r.body.totalPendiente > 0);
  assert.equal(r.body.cuotas.length, 12);
  const texto = JSON.stringify(r.body);
  for (const prohibido of ['MOTIVO-PRIVADO', 'tipoCuota', 'beca', 'motivoCuota', 'telefono', 'noVino', 'precioClase']) {
    assert.ok(!texto.includes(prohibido), `no debe salir ${prohibido}`);
  }
});

test('Aislamiento: ni ve alumnos ajenos, ni entra a la API del club, ni sirve la cookie cruzada', async () => {
  assert.equal((await portalAna.get(`/api/portal/alumnos/${beto}`)).status, 404);
  for (const ruta of ['alumnos', `alumnos/${ana}`, 'resumenes/cobrar', 'torneos', 'usuarios', 'configuracion', 'auditoria', 'auth/me']) {
    assert.equal((await portalAna.get(`/api/${ruta}`)).status, 401, ruta);
  }
  assert.equal((await admin.get('/api/portal/me')).status, 401);
  assert.equal((await admin.get(`/api/portal/alumnos/${ana}`)).status, 401);

  const base = await iniciarServidor();
  const cookieDe = async (ruta: string, cuerpo: unknown) =>
    (await fetchReal(base + ruta, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) })).headers
      .get('set-cookie')!
      .split(';')[0]
      .split('=')[1];
  const delPortal = await cookieDe('/api/portal/login', { email: 'ana@example.com', password: PASSWORD });
  const delClub = await cookieDe('/api/auth/login', { nombreUsuario: 'admin', password: 'clave' });
  const con = async (ruta: string, cookie: string) => (await fetchReal(base + ruta, { headers: { Cookie: cookie } })).status;
  assert.equal(await con('/api/portal/me', `token_portal=${delPortal}`), 200);
  assert.equal(await con('/api/alumnos', `token=${delPortal}`), 401);
  assert.equal(await con('/api/portal/me', `token_portal=${delClub}`), 401);
});

test('Datos para transferir: los carga el club, se validan y los ve el alumno', async () => {
  assert.equal((await portalAna.get(`/api/portal/alumnos/${ana}`)).body.transferencia, null);
  const datos = { aliasTransferencia: 'club.tmr.mp', cbuTransferencia: '', titularTransferencia: 'Club TMR' };
  assert.equal((await admin.put('/api/configuracion/transferencia', { ...datos, cbuTransferencia: '123' })).status, 400);
  assert.equal((await (await Cliente.como('ayudante')).put('/api/configuracion/transferencia', datos)).status, 403);
  assert.equal((await admin.put('/api/configuracion/transferencia', datos)).body.general.aliasTransferencia, 'club.tmr.mp');
  assert.deepEqual((await portalAna.get(`/api/portal/alumnos/${ana}`)).body.transferencia, { alias: 'club.tmr.mp', cbu: null, titular: 'Club TMR' });
});

test('Cambiar y recuperar la contraseña cierran las otras sesiones', async () => {
  const otro = await nuevo();
  assert.equal((await otro.post('/api/portal/login', { email: 'ana@example.com', password: PASSWORD })).status, 200);
  await esperar(1100); // las sesiones se comparan por segundo
  assert.equal((await portalAna.post('/api/portal/cambiar-password', { passwordActual: 'mal', passwordNueva: 'nueva-clave-larga' })).status, 400);
  assert.equal((await portalAna.post('/api/portal/cambiar-password', { passwordActual: PASSWORD, passwordNueva: 'nueva-clave-larga' })).status, 204);
  assert.equal((await otro.get('/api/portal/me')).status, 401);
  assert.equal((await portalAna.get('/api/portal/me')).status, 200);

  const anonimo = await nuevo();
  const existe = await anonimo.post('/api/portal/olvide-password', { email: 'ana@example.com' });
  assert.deepEqual(existe, await anonimo.post('/api/portal/olvide-password', { email: 'nadie@example.com' }));
  const deRecuperacion = () => correos.filter((c) => c.subject.startsWith('Restablecer'));
  for (let i = 0; i < 60 && deRecuperacion().length === 0; i++) await esperar(50);
  assert.equal(deRecuperacion().length, 1);
  const token = /\/portal\/restablecer-password#token=([0-9a-f]{64})/.exec(deRecuperacion()[0].textContent)![1];
  await esperar(1100);
  assert.equal((await anonimo.post('/api/portal/restablecer-password', { token, passwordNueva: PASSWORD })).status, 204);
  assert.equal((await anonimo.post('/api/portal/restablecer-password', { token, passwordNueva: PASSWORD })).status, 400);
  assert.equal((await portalAna.get('/api/portal/me')).status, 401);
  assert.equal((await portalAna.post('/api/portal/login', { email: 'ana@example.com', password: PASSWORD })).status, 200);
});

test('Quitar el acceso corta la sesión en el acto y no toca los datos del alumno', async () => {
  const { accesos } = (await admin.get(`/api/accesos-portal/alumnos/${ana}`)).body;
  assert.equal(accesos.length, 1);
  assert.equal(accesos[0].email, 'ana@example.com');
  assert.ok(accesos[0].ultimoIngreso);
  assert.ok(!JSON.stringify(accesos).includes('passwordHash'));
  assert.equal((await admin.delete(`/api/accesos-portal/vinculos/${accesos[0].id}`)).status, 204);
  assert.equal((await portalAna.get('/api/portal/me')).status, 401);
  assert.equal(await prisma.cuentaPortal.count({ where: { email: 'ana@example.com' } }), 0);
  assert.equal((await admin.get(`/api/alumnos/${ana}`)).status, 200);
});

test('Borrar un alumno sin movimientos borra también la cuenta que solo lo veía a él', async () => {
  const { id } = await crearAlumno(admin, { nombreCompleto: 'Breve, Bruno' });
  assert.equal((await activar(await invitar(id, 'Alumno'), { email: 'bruno@example.com' })).r.status, 201);
  assert.equal((await admin.delete(`/api/alumnos/${id}`)).status, 204);
  assert.equal(await prisma.cuentaPortal.count({ where: { email: 'bruno@example.com' } }), 0);
  assert.equal(await prisma.cuentaPortal.count({ where: { email: 'mama@example.com' } }), 1);
});

test('Tope de intentos, y el registro de actividad sin tokens ni contraseñas', async () => {
  const anonimo = await nuevo();
  // Ya sumó un fallido al querer activar con otra contraseña: con cuatro más llega al tope de cinco.
  for (let i = 0; i < 4; i++) assert.equal((await anonimo.post('/api/portal/login', { email: 'mama@example.com', password: 'mal' })).status, 401);
  assert.equal((await anonimo.post('/api/portal/login', { email: 'mama@example.com', password: PASSWORD })).status, 429);
  await esperar(300);
  const actividad = JSON.stringify(await prisma.registroAuditoria.findMany({ where: { seccion: 'Portal de alumnos' } }));
  assert.ok(actividad.includes('aceptó la invitación') && actividad.includes('Ingreso fallido'));
  assert.ok(!actividad.includes(PASSWORD) && !/[0-9a-f]{64}/.test(actividad));
});

test('En la demo no se crean invitaciones ni cuentas', async () => {
  process.env.DEMO_MODE = 'true';
  assert.equal((await admin.post(`/api/accesos-portal/alumnos/${ana}/invitaciones`, { tipo: 'Alumno' })).status, 403);
  const anonimo = await nuevo();
  for (const ruta of ['activar', 'olvide-password', 'restablecer-password', 'cambiar-password']) {
    assert.equal((await anonimo.post(`/api/portal/${ruta}`, { token: 'x' })).status, 403, ruta);
  }
  assert.equal((await anonimo.post('/api/portal/login', { email: 'nadie@example.com', password: 'x' })).status, 401, 'ingresar sí se puede');
  delete process.env.DEMO_MODE;
});
