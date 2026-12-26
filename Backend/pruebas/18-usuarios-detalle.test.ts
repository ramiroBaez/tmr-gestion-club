// Usuarios y roles (email, alta, baja, siempre un Admin activo) y la ficha del alumno.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { ANIO, Cliente, INDICE_MES_ACTUAL, MESES, MES_ACTUAL, cargarConfiguracion, cerrarTodo, crearAlumno, cuotasDe, iniciarServidor, prisma, vaciarBase } from './ayudantes.js';

let admin: Cliente;
before(async () => {
  await vaciarBase();
  admin = await Cliente.como('admin');
  await cargarConfiguracion(admin);
});
after(cerrarTodo);

const PASSWORD = 'pelota-cancha-92';
const NUEVO = { nombreUsuario: 'Lucia', email: 'Lucia@Example.com', rol: 'AYUDANTE', password: PASSWORD };
async function entrar(nombreUsuario: string, password: string) {
  const cliente = new Cliente(await iniciarServidor());
  return { cliente, r: await cliente.post('/api/auth/login', { nombreUsuario, password }) };
}

test('Alta con email: ingresa con el email (sin distinguir mayúsculas) o con el nombre', async () => {
  const alta = await admin.post('/api/usuarios', NUEVO);
  assert.equal(alta.status, 201, JSON.stringify(alta.body));
  assert.equal(alta.body.email, 'lucia@example.com');
  assert.equal('passwordHash' in alta.body, false);
  assert.ok((await admin.get('/api/usuarios')).body.every((u: any) => !('passwordHash' in u)));

  for (const identificador of ['lucia@example.com', 'LUCIA@example.com', 'Lucia']) {
    assert.equal((await entrar(identificador, PASSWORD)).r.status, 200, identificador);
  }
  const { cliente } = await entrar('lucia@example.com', PASSWORD);
  assert.equal((await cliente.get('/api/auth/me')).body.email, 'lucia@example.com');
});

test('Valida email, nombre, contraseña y repetidos', async () => {
  assert.equal((await admin.post('/api/usuarios', { ...NUEVO, email: 'no-es-email' })).status, 400);
  assert.equal((await admin.post('/api/usuarios', { ...NUEVO, nombreUsuario: 'a@b.com' })).status, 400);
  assert.equal((await admin.post('/api/usuarios', { ...NUEVO, nombreUsuario: 'Otro', email: 'o@example.com', password: 'corta' })).status, 400);
  assert.equal((await admin.post('/api/usuarios', { ...NUEVO, nombreUsuario: 'Otro' })).status, 409, 'email repetido');
  assert.equal((await admin.post('/api/usuarios', { ...NUEVO, nombreUsuario: 'LUCIA', email: 'o@example.com' })).status, 409, 'nombre repetido');
});

test('Cambiar rol rige en el acto; contraseña nueva y baja cierran las sesiones', async () => {
  const id = (await admin.get('/api/usuarios')).body.find((u: any) => u.nombreUsuario === 'Lucia').id;
  const { cliente } = await entrar('lucia@example.com', PASSWORD);
  assert.equal((await cliente.get('/api/usuarios')).status, 403);
  assert.equal((await admin.put(`/api/usuarios/${id}`, { rol: 'ADMIN' })).status, 200);
  assert.equal((await cliente.get('/api/usuarios')).status, 200);
  await admin.put(`/api/usuarios/${id}`, { rol: 'AYUDANTE' });

  await new Promise((resolver) => setTimeout(resolver, 1100)); // el token guarda segundos enteros
  assert.equal((await admin.put(`/api/usuarios/${id}`, { password: 'otra-frase-larga-7' })).status, 200);
  assert.equal((await cliente.get('/api/auth/me')).status, 401);
  assert.equal((await entrar('lucia@example.com', PASSWORD)).r.status, 401);

  assert.equal((await admin.put(`/api/usuarios/${id}`, { activo: false })).body.activo, false);
  assert.equal((await entrar('lucia@example.com', 'otra-frase-larga-7')).r.status, 401);
  await admin.put(`/api/usuarios/${id}`, { activo: true });
  assert.equal((await entrar('lucia@example.com', 'otra-frase-larga-7')).r.status, 200);
});

test('Nunca queda el sistema sin Admin activo, y nadie se da de baja ni se pisa la contraseña a sí mismo', async () => {
  const yo = (await admin.get('/api/auth/me')).body.id;
  assert.equal((await admin.put(`/api/usuarios/${yo}`, { rol: 'AYUDANTE' })).status, 409);
  assert.equal((await admin.put(`/api/usuarios/${yo}`, { rol: 'JEFE' })).status, 409, 'el Jefe no cuenta como Admin');
  assert.equal((await admin.put(`/api/usuarios/${yo}`, { activo: false })).status, 409);
  assert.equal((await admin.put(`/api/usuarios/${yo}`, { password: PASSWORD })).status, 400);
  assert.equal((await admin.get('/api/auth/me')).body.rol, 'ADMIN');
});

test('Los intentos fallidos se cuentan juntos aunque se alterne email y nombre', async () => {
  await admin.post('/api/usuarios', { nombreUsuario: 'Bloqueable', email: 'b@example.com', rol: 'AYUDANTE', password: PASSWORD });
  for (let i = 0; i < 5; i++) assert.equal((await entrar(i % 2 ? 'Bloqueable' : 'b@example.com', 'mal')).r.status, 401);
  assert.equal((await entrar('Bloqueable', PASSWORD)).r.status, 429);
  assert.equal((await entrar('b@example.com', PASSWORD)).r.status, 429);
});

test('Ficha del alumno: 12 meses, movimientos del año y pendientes que suman la deuda', async () => {
  const { id } = await crearAlumno(admin, { nombreCompleto: 'Ficha, Completa' });
  // Deuda de un año anterior: tiene que aparecer en pendientes aunque se mire el año activo.
  await admin.put(`/api/configuracion/anual/${ANIO - 1}`, {
    descuentoFamiliar: 0,
    cuotasMensuales: MESES.map((mes) => ({ mes, cuotaMensual: 8000 })),
    preciosClaseSuelta: MESES.map((mes) => ({ mes, precio: 1000 })),
  });
  await prisma.pagoCuota.create({ data: { alumnoId: id, anio: ANIO - 1, mes: 'Diciembre' } });
  const actual = (await cuotasDe(admin, id)).find((c) => c.mes === MES_ACTUAL);
  await admin.post(`/api/pagos/${actual.id}/registrar-pago`, { medioDePago: 'Efectivo', recibidoPor: 'Matias' });
  const mes = String(INDICE_MES_ACTUAL + 1).padStart(2, '0');
  await admin.post('/api/clases', { alumnoId: id, fecha: `${ANIO}-${mes}-01`, pago: false });
  const torneo = (await admin.post('/api/torneos', { nombre: 'Copa', tipoInscripcion: 'Por categoría', fecha: `${ANIO}-12-01`, lugar: 'Club', costoInscripcion: 5000, cerrado: false })).body;
  const inscripcion = await admin.post('/api/inscripciones', { torneoId: torneo.id, alumnoId: id, pagoParcial: 2000, pagoTotal: false });
  assert.equal(inscripcion.status, 201, JSON.stringify(inscripcion.body));

  const r = await admin.get(`/api/alumnos/${id}/detalle`);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const { alumno, cuotas, clases, torneos, pendientes, pagadoEnElAnio, aniosDisponibles } = r.body;
  assert.equal(cuotas.length, 12);
  assert.equal(cuotas[0].mes, 'Enero');
  assert.equal(clases.length, 1);
  assert.equal(torneos[0].saldo, 3000);
  assert.deepEqual(aniosDisponibles, [ANIO, ANIO - 1]);
  assert.equal(pagadoEnElAnio.total, cuotas[INDICE_MES_ACTUAL].cobrado + 2000);
  assert.equal(pendientes.reduce((t: number, p: any) => t + p.monto, 0), alumno.deudaTotal);
  assert.ok(pendientes.some((p: any) => p.detalle === `Cuota de Diciembre ${ANIO - 1}`));
  assert.ok(!pendientes.some((p: any) => p.id === actual.id), 'la pagada no figura');

  const anterior = await admin.get(`/api/alumnos/${id}/detalle?anio=${ANIO - 1}`);
  assert.equal(anterior.body.cuotas.length, 1);
  assert.equal(anterior.body.pendientes.length, pendientes.length, 'los pendientes no dependen del año elegido');
  assert.equal((await admin.get(`/api/alumnos/${id}/detalle?anio=1990`)).status, 404);
  assert.equal((await admin.get(`/api/alumnos/${id}/detalle?anio=x`)).status, 400);
});
