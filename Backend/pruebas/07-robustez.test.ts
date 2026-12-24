// Casos borde: ids inexistentes, ids mal formados y cuerpos inválidos no tienen que romper el
// servidor (500): tienen que responder 404 o 400 con un mensaje.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Cliente, cerrarTodo, vaciarBase } from './ayudantes.js';

let admin: Cliente;
before(async () => {
  await vaciarBase();
  admin = await Cliente.como('admin');
});
after(cerrarTodo);

const INEXISTENTE = '00000000-0000-4000-8000-000000000000';
const RUTAS_CON_ID = [
  '/api/alumnos',
  '/api/empleados',
  '/api/gastos',
  '/api/pagos',
  '/api/sueldos',
  '/api/clases',
  '/api/torneos',
  '/api/torneos/precios-edad',
  '/api/inscripciones',
];

test('PUT y DELETE de ids que no existen → 404 (o 400 si el cuerpo es inválido), nunca 500', async () => {
  for (const ruta of RUTAS_CON_ID) {
    for (const id of [INEXISTENTE, 'no-es-un-uuid']) {
      const put = await admin.put(`${ruta}/${id}`, {});
      assert.ok([400, 404].includes(put.status), `PUT ${ruta}/${id} → ${put.status}`);
      const del = await admin.delete(`${ruta}/${id}`);
      // Pagos y sueldos no tienen DELETE (se generan solos): la ruta no existe → 404.
      assert.ok([400, 404].includes(del.status), `DELETE ${ruta}/${id} → ${del.status}`);
    }
  }
});

test('GET de un alumno inexistente → 404', async () => {
  assert.equal((await admin.get(`/api/alumnos/${INEXISTENTE}`)).status, 404);
});

test('JSON mal formado → 400', async () => {
  const r = await fetch(`${(admin as any).base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{ esto no es json',
  });
  assert.equal(r.status, 400);
});

test('Ruta inexistente de la API → 404', async () => {
  assert.equal((await admin.get('/api/no-existe')).status, 404);
});
