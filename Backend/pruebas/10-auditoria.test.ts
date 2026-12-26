// Registro de auditoría: quién hizo qué y cuándo, con el antes y el después; ingresos y fallidos;
// solo lo ve el Admin, no se puede editar ni borrar, y se conserva 2 años.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { ANIO, Cliente, MES_ACTUAL, cargarConfiguracion, cerrarTodo, crearAlumno, cuotasDe, prisma, vaciarBase } from './ayudantes.js';
import { borrarRegistrosVencidos, calcularCambios } from '../src/lib/auditoria.js';

let admin: Cliente;
let ayudante: Cliente;

before(async () => {
  await vaciarBase();
  admin = await Cliente.como('admin');
  ayudante = await Cliente.como('ayudante');
  await cargarConfiguracion(admin);
});
after(cerrarTodo);

// El registro se guarda al terminar la respuesta: se espera un momento a que aparezca.
async function esperarRegistro(condicion: (r: any) => boolean, mensaje: string) {
  for (let intento = 0; intento < 40; intento++) {
    const { body } = await admin.get('/api/auditoria?limite=1000');
    const encontrado = body.registros.find(condicion);
    if (encontrado) return encontrado;
    await new Promise((resolver) => setTimeout(resolver, 50));
  }
  assert.fail(`No apareció el registro: ${mensaje}`);
}

test('Alta y edición de un alumno: quién, qué y el antes/después', async () => {
  const { id } = await crearAlumno(admin, { nombreCompleto: 'Auditado, Ana' });
  const alta = await esperarRegistro((r) => r.registroId === id && r.accion === 'Crear', 'alta del alumno');
  assert.equal(alta.nombreUsuario, 'admin');
  assert.equal(alta.seccion, 'Alumnos');
  assert.equal(alta.descripcion, 'Alta del alumno Auditado, Ana');
  assert.equal(alta.cambios.nombreCompleto, 'Auditado, Ana');

  await admin.put(`/api/alumnos/${id}`, { telefono: '1100000002' });
  const edicion = await esperarRegistro((r) => r.registroId === id && r.accion === 'Editar', 'edición del alumno');
  assert.deepEqual(edicion.cambios.telefono, { antes: '1100000001', despues: '1100000002' });
  assert.equal(Object.keys(edicion.cambios).length, 1, 'solo los campos que cambiaron');
});

test('Pagar una cuota queda registrado con el monto y el medio de pago', async () => {
  const { id } = await crearAlumno(admin, { nombreCompleto: 'Pagador, Pedro' });
  const cuota = (await cuotasDe(admin, id)).find((c) => c.mes === MES_ACTUAL);
  const r = await admin.put(`/api/pagos/${cuota.id}`, { pago: true, medioDePago: 'Efectivo', recibidoPor: 'Matias', noVino: false });
  assert.equal(r.status, 200);
  const registro = await esperarRegistro((x) => x.registroId === cuota.id, 'pago de cuota');
  assert.equal(registro.seccion, 'Cuotas');
  assert.match(registro.descripcion, new RegExp(`^Marcó como pagada la cuota de ${MES_ACTUAL} ${ANIO} de Pagador, Pedro \\(.+, Efectivo, recibió Matias\\)$`));
  assert.deepEqual(registro.cambios.pago, { antes: false, despues: true });
});

test('Lo que hace el Ayudante queda a su nombre; borrar guarda cómo era el registro', async () => {
  const { id: alumnoId } = await crearAlumno(admin, { nombreCompleto: 'Clase, Carla' });
  const clase = await ayudante.post('/api/clases', { fecha: `${ANIO}-03-10`, alumnoId, pago: false });
  assert.equal(clase.status, 201);
  const alta = await esperarRegistro((r) => r.registroId === clase.body.id && r.accion === 'Crear', 'alta de clase');
  assert.equal(alta.nombreUsuario, 'ayudante');
  assert.equal(alta.seccion, 'Clases sueltas');

  assert.equal((await admin.delete(`/api/clases/${clase.body.id}`)).status, 204);
  const baja = await esperarRegistro((r) => r.registroId === clase.body.id && r.accion === 'Borrar', 'baja de clase');
  assert.equal(baja.nombreUsuario, 'admin');
  assert.equal(baja.cambios.alumnoId, alumnoId);
  assert.match(baja.descripcion, /^Borró la clase suelta de Clase, Carla del 10\/03\//);
});

test('Ingresos correctos y fallidos, sin guardar nunca la contraseña', async () => {
  const anonimo = await Cliente.como(null);
  const passwordIntentada = 'ContraseñaQueNoDebeQuedar123';
  assert.equal((await anonimo.post('/api/auth/login', { nombreUsuario: 'ayudante', password: passwordIntentada })).status, 401);
  const fallido = await esperarRegistro((r) => r.accion === 'Ingreso fallido' && r.nombreUsuario === 'ayudante', 'ingreso fallido');
  assert.equal(fallido.seccion, 'Ingresos');
  assert.equal(fallido.cambios, null);

  await esperarRegistro((r) => r.accion === 'Ingreso' && r.nombreUsuario === 'ayudante', 'ingreso correcto');

  const todo = JSON.stringify(await prisma.registroAuditoria.findMany());
  assert.ok(!todo.includes(passwordIntentada), 'la contraseña no aparece en ningún registro');
  assert.ok(!/passwordHash|"password"/.test(todo), 'ni el hash ni el campo password');
});

test('Los pedidos rechazados (datos inválidos o sin permiso) no quedan como cambios', async () => {
  const antes = await prisma.registroAuditoria.count({ where: { accion: { in: ['Crear', 'Editar', 'Borrar'] } } });
  assert.equal((await admin.post('/api/gastos', { monto: -1 })).status, 400);
  assert.equal((await ayudante.post('/api/gastos', {})).status, 403);
  await new Promise((resolver) => setTimeout(resolver, 200));
  const despues = await prisma.registroAuditoria.count({ where: { accion: { in: ['Crear', 'Editar', 'Borrar'] } } });
  assert.equal(despues, antes);
});

test('Solo el Admin ve el registro, y nadie lo puede editar ni borrar por la API', async () => {
  assert.equal((await ayudante.get('/api/auditoria')).status, 403);
  assert.equal((await ayudante.get('/api/auditoria/filtros')).status, 403);
  const uno = (await admin.get('/api/auditoria?limite=1')).body.registros[0];
  assert.equal((await admin.put(`/api/auditoria/${uno.id}`, { descripcion: 'x' })).status, 404);
  assert.equal((await admin.delete(`/api/auditoria/${uno.id}`)).status, 404);

  const filtros = (await admin.get('/api/auditoria/filtros')).body;
  assert.ok(filtros.secciones.includes('Alumnos'));
  assert.ok(filtros.usuarios.some((u: any) => u.nombreUsuario === 'ayudante'));
  const soloAlumnos = (await admin.get('/api/auditoria?seccion=Alumnos')).body.registros;
  assert.ok(soloAlumnos.length > 0 && soloAlumnos.every((r: any) => r.seccion === 'Alumnos'));
});

test('Se conservan 2 años: lo más viejo se borra, lo reciente queda', async () => {
  const hace = (anios: number, dias = 0) => {
    const fecha = new Date();
    fecha.setFullYear(fecha.getFullYear() - anios);
    fecha.setDate(fecha.getDate() + dias);
    return fecha;
  };
  const base = { accion: 'Editar', seccion: 'Pruebas', descripcion: 'viejo', metodo: 'PUT', ruta: '/x', estado: 200 };
  const viejo = await prisma.registroAuditoria.create({ data: { ...base, fecha: hace(2, -1) } });
  const casi = await prisma.registroAuditoria.create({ data: { ...base, fecha: hace(2, 1) } });

  assert.ok((await borrarRegistrosVencidos()) >= 1);
  assert.equal(await prisma.registroAuditoria.findUnique({ where: { id: viejo.id } }), null);
  assert.ok(await prisma.registroAuditoria.findUnique({ where: { id: casi.id } }));
});

test('calcularCambios: solo lo que cambió y nunca datos sensibles', () => {
  assert.deepEqual(
    calcularCambios({ id: '1', monto: 10, detalle: 'a', passwordHash: 'x' }, { id: '1', monto: 20, detalle: 'a', passwordHash: 'y' }),
    { monto: { antes: 10, despues: 20 } },
  );
  assert.deepEqual(calcularCambios(undefined, { id: '1', nombre: 'N', token: 't' }), { nombre: 'N' });
  assert.equal(calcularCambios({ monto: 1 }, { monto: 1 }), null);
});
