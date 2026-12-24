// Modo demo (DEMO_MODE=true): usuarios compartidos, así que no se cambian contraseñas ni se guardan IPs.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as esperar } from 'node:timers/promises';
import { Cliente, cerrarTodo, prisma, vaciarBase } from './ayudantes.js';

before(vaciarBase);
after(async () => {
  delete process.env.DEMO_MODE;
  await cerrarTodo();
});

const CAMBIO = { passwordActual: 'clave', passwordNueva: 'una-clave-bien-larga' };

// El registro de actividad se guarda después de responder.
async function ultimoIngreso() {
  await esperar(300);
  return prisma.registroAuditoria.findFirstOrThrow({ where: { accion: 'Ingreso' }, orderBy: { fecha: 'desc' } });
}

test('Demo: no deja cambiar la contraseña ni guarda la IP', async () => {
  process.env.DEMO_MODE = 'true';
  const admin = await Cliente.como('admin');
  assert.equal((await ultimoIngreso()).ip, null);
  assert.equal((await admin.post('/api/auth/cambiar-password', CAMBIO)).status, 403);
  await Cliente.como('admin'); // la contraseña sigue siendo la misma
});

test('Sin DEMO_MODE: se guarda la IP y se puede cambiar la contraseña', async () => {
  delete process.env.DEMO_MODE;
  const admin = await Cliente.como('admin');
  assert.ok((await ultimoIngreso()).ip);
  assert.equal((await admin.post('/api/auth/cambiar-password', CAMBIO)).status, 204);
});
