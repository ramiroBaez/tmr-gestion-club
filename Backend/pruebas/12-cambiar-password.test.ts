// Cambiar mi contraseña desde la página: pide la actual, respeta los requisitos, cierra las otras sesiones
// (pero no la actual), tiene tope de intentos y queda en Actividad sin la contraseña.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { Cliente, cerrarTodo, prisma, vaciarBase } from './ayudantes.js';

before(vaciarBase);
after(cerrarTodo);

async function crearUsuario(nombreUsuario: string, password = 'clave-inicial-123') {
  await prisma.usuario.create({ data: { nombreUsuario, passwordHash: await bcrypt.hash(password, 4), rol: 'AYUDANTE' } });
}

async function entrar(nombreUsuario: string, password: string) {
  const cliente = await Cliente.como(null);
  const r = await cliente.post('/api/auth/login', { nombreUsuario, password });
  return { cliente, status: r.status };
}

test('Cambiar la contraseña: este dispositivo sigue adentro, los otros quedan afuera', async () => {
  await crearUsuario('maria');
  const { cliente: esteDispositivo } = await entrar('maria', 'clave-inicial-123');
  const { cliente: otroDispositivo } = await entrar('maria', 'clave-inicial-123');
  // El cierre de sesiones compara por segundos: se espera a que los tokens anteriores sean de un segundo previo.
  await new Promise((resolver) => setTimeout(resolver, 1100));

  const r = await esteDispositivo.post('/api/auth/cambiar-password', {
    passwordActual: 'clave-inicial-123',
    passwordNueva: 'pelota-cancha-martes',
  });
  assert.equal(r.status, 204);

  assert.equal((await esteDispositivo.get('/api/auth/me')).status, 200, 'sigue con sesión');
  assert.equal((await otroDispositivo.get('/api/auth/me')).status, 401, 'la otra sesión se cerró');
  assert.equal((await entrar('maria', 'clave-inicial-123')).status, 401, 'la vieja ya no sirve');
  assert.equal((await entrar('maria', 'pelota-cancha-martes')).status, 200, 'la nueva sí');
});

test('Requisitos: largo mínimo, sin el usuario, distinta de la actual y contraseña actual correcta', async () => {
  await crearUsuario('juan');
  const { cliente } = await entrar('juan', 'clave-inicial-123');
  const cambiar = (passwordActual: string, passwordNueva: string) =>
    cliente.post('/api/auth/cambiar-password', { passwordActual, passwordNueva });

  const corta = await cambiar('clave-inicial-123', 'corta');
  assert.equal(corta.status, 400);
  assert.match(corta.body.error, /al menos 10 caracteres/);
  assert.match((await cambiar('clave-inicial-123', 'mi-clave-juan-2026')).body.error, /nombre de usuario/);
  assert.match((await cambiar('clave-inicial-123', 'clave-inicial-123')).body.error, /distinta de la actual/);
  assert.match((await cambiar('incorrecta', 'otra-clave-larga-1')).body.error, /actual no es correcta/);

  assert.equal((await entrar('juan', 'clave-inicial-123')).status, 200, 'nada de eso cambió la contraseña');
});

test('Tras 5 intentos con la contraseña actual incorrecta, se bloquea un rato', async () => {
  await crearUsuario('pedro');
  const { cliente } = await entrar('pedro', 'clave-inicial-123');
  for (let i = 0; i < 5; i++) {
    const r = await cliente.post('/api/auth/cambiar-password', { passwordActual: `mala-${i}`, passwordNueva: 'otra-clave-larga-1' });
    assert.equal(r.status, 400);
  }
  const bloqueado = await cliente.post('/api/auth/cambiar-password', {
    passwordActual: 'clave-inicial-123',
    passwordNueva: 'otra-clave-larga-1',
  });
  assert.equal(bloqueado.status, 429);
});

test('Sin sesión no se puede, y el cambio queda en Actividad sin la contraseña', async () => {
  const anonimo = await Cliente.como(null);
  assert.equal(
    (await anonimo.post('/api/auth/cambiar-password', { passwordActual: 'x', passwordNueva: 'otra-clave-larga-1' })).status,
    401,
  );

  await crearUsuario('lucia');
  const { cliente } = await entrar('lucia', 'clave-inicial-123');
  await cliente.post('/api/auth/cambiar-password', { passwordActual: 'clave-inicial-123', passwordNueva: 'ContraseñaSecretaNueva1' });

  let registro = null;
  for (let intento = 0; intento < 40 && !registro; intento++) {
    registro = await prisma.registroAuditoria.findFirst({ where: { accion: 'Cambiar contraseña', nombreUsuario: 'lucia' } });
    if (!registro) await new Promise((resolver) => setTimeout(resolver, 50));
  }
  assert.ok(registro, 'quedó registrado');
  assert.equal(registro.seccion, 'Usuarios');
  assert.equal(registro.cambios, null);
  const todo = JSON.stringify(await prisma.registroAuditoria.findMany());
  assert.ok(!todo.includes('ContraseñaSecretaNueva1') && !todo.includes('clave-inicial-123'));
});
