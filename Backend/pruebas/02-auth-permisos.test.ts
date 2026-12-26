// Login, sesión y la tabla de permisos por rol (tabla de permisos en el README).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Cliente, cerrarTodo, vaciarBase } from './ayudantes.js';

before(vaciarBase);
after(cerrarTodo);

test('Login: credenciales correctas, incorrectas, /me y logout', async () => {
  const anonimo = await Cliente.como(null);
  assert.equal((await anonimo.post('/api/auth/login', { nombreUsuario: 'admin', password: 'mal' })).status, 401);
  assert.equal((await anonimo.post('/api/auth/login', { nombreUsuario: 'nadie', password: 'clave' })).status, 401);
  assert.equal((await anonimo.get('/api/auth/me')).status, 401);

  const admin = await Cliente.como('admin');
  const me = await admin.get('/api/auth/me');
  assert.equal(me.status, 200);
  assert.equal(me.body.rol, 'ADMIN');
  assert.equal(me.body.passwordHash, undefined, 'nunca se devuelve el hash');

  assert.equal((await admin.post('/api/auth/logout', {})).status, 204);
});

// [método, ruta, ayudante puede?] — el admin puede todo. Para las escrituras alcanza con ver que
// el ayudante recibe 403 (o que pasa el control de rol: 400/404 por datos inválidos, no 403).
const RUTAS: [string, string, boolean][] = [
  ['GET', '/api/alumnos', true],
  ['POST', '/api/alumnos', true], // decisión 2026-10-16: el Ayudante gestiona alumnos (con la tarifa de la cuota, 2026-11-19)
  ['PUT', '/api/alumnos/x', true],
  ['DELETE', '/api/alumnos/x', true],
  ['GET', '/api/pagos', false],
  ['PUT', '/api/pagos/x', false],
  ['GET', '/api/clases', true],
  ['POST', '/api/clases', true],
  ['DELETE', '/api/clases/x', false], // decisión 2026-10-15: solo el Admin borra
  ['GET', '/api/gastos', false],
  ['POST', '/api/gastos', false],
  ['GET', '/api/sueldos', false],
  ['GET', '/api/empleados', false],
  ['GET', '/api/configuracion', false],
  ['PUT', '/api/configuracion/general', false],
  ['GET', '/api/resumenes/panel', false],
  ['GET', '/api/resumenes/resumen-anual', false],
  ['GET', '/api/resumenes/cobrar', true],
  ['GET', '/api/torneos', true],
  ['POST', '/api/torneos', false],
  ['GET', '/api/torneos/precios-edad', true],
  ['POST', '/api/torneos/precios-edad', false],
  ['GET', '/api/torneos/categorias-edad', true],
  ['PUT', '/api/torneos/categorias-edad', false],
  ['GET', '/api/inscripciones', true],
  ['POST', '/api/inscripciones', true],
  ['DELETE', '/api/inscripciones/x', false], // ídem
  ['GET', '/api/auditoria', false],
  ['GET', '/api/auditoria/filtros', false],
  ['GET', '/api/usuarios', false],
  ['POST', '/api/usuarios', false],
  ['PUT', '/api/usuarios/x', false],
  ['GET', '/api/alumnos/x/detalle', false], // cuota y deuda: solo el Admin
];

async function llamar(cliente: Cliente, metodo: string, ruta: string) {
  if (metodo === 'GET') return cliente.get(ruta);
  if (metodo === 'POST') return cliente.post(ruta, {});
  if (metodo === 'PUT') return cliente.put(ruta, {});
  return cliente.delete(ruta);
}

test('Sin sesión: toda la API responde 401', async () => {
  const anonimo = await Cliente.como(null);
  for (const [metodo, ruta] of RUTAS) {
    assert.equal((await llamar(anonimo, metodo, ruta)).status, 401, `${metodo} ${ruta}`);
  }
});

test('Ayudante: solo lo que permite la tabla de permisos', async () => {
  const ayudante = await Cliente.como('ayudante');
  for (const [metodo, ruta, puede] of RUTAS) {
    const { status } = await llamar(ayudante, metodo, ruta);
    if (puede) assert.notEqual(status, 403, `${metodo} ${ruta} debería estar permitido`);
    else assert.equal(status, 403, `${metodo} ${ruta} debería estar prohibido`);
  }
});

test('Admin: acceso a todo', async () => {
  const admin = await Cliente.como('admin');
  for (const [metodo, ruta] of RUTAS) {
    const { status } = await llamar(admin, metodo, ruta);
    assert.ok(![401, 403].includes(status), `${metodo} ${ruta} → ${status}`);
  }
});

test('Jefe: lo mismo que el Admin, salvo usuarios y roles', async () => {
  const jefe = await Cliente.como('jefe');
  for (const [metodo, ruta] of RUTAS) {
    const { status } = await llamar(jefe, metodo, ruta);
    if (ruta.startsWith('/api/usuarios')) assert.equal(status, 403, `${metodo} ${ruta} debería estar prohibido`);
    else assert.ok(![401, 403].includes(status), `${metodo} ${ruta} → ${status}`);
  }
});

test('Ayudante: ve a los alumnos sin la cuota ni la deuda; el Admin y el Jefe las ven', async () => {
  const admin = await Cliente.como('admin');
  const ayudante = await Cliente.como('ayudante');
  const creado = await admin.post('/api/alumnos', {
    nombreCompleto: 'Privado, Alumno',
    telefono: '1100000000',
    esFamiliar: false,
    anioIngreso: new Date().getFullYear(),
    mesIngreso: 'Enero',
    activo: true,
    categoriaDivision: 'Primera División',
  });
  assert.equal(creado.status, 201);
  const camposPrivados = ['cuotaActual', 'debeCuotas', 'debeClases', 'debeTorneos', 'deudaTotal'];

  const delAyudante = [(await ayudante.get('/api/alumnos')).body.find((a: any) => a.id === creado.body.id), (await ayudante.get(`/api/alumnos/${creado.body.id}`)).body];
  for (const alumno of delAyudante) {
    assert.equal(alumno.nombreCompleto, 'Privado, Alumno');
    assert.equal(alumno.telefono, '1100000000', 'el teléfono sí lo ve');
    for (const campo of camposPrivados) assert.equal(alumno[campo], undefined, `el Ayudante no recibe ${campo}`);
  }

  for (const rol of ['admin', 'jefe'] as const) {
    const alumno = (await (await Cliente.como(rol)).get(`/api/alumnos/${creado.body.id}`)).body;
    for (const campo of camposPrivados) assert.equal(typeof alumno[campo], 'number', `${rol} recibe ${campo}`);
  }
});
