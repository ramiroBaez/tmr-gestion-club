// El Ayudante da de alta, edita (incluido activo/inactivo) y borra alumnos como el Admin,
// incluida la tarifa de la cuota (Normal / Becada / Exenta); sigue sin ver cuota actual ni deuda.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { ALUMNO_BASE, Cliente, cargarConfiguracion, cerrarTodo, cuotasDe, vaciarBase } from './ayudantes.js';

let admin: Cliente;
let ayudante: Cliente;
before(async () => {
  await vaciarBase();
  admin = await Cliente.como('admin');
  ayudante = await Cliente.como('ayudante');
  await cargarConfiguracion(admin);
});
after(cerrarTodo);

const CAMPOS_OCULTOS = ['cuotaActual', 'debeCuotas', 'debeClases', 'debeTorneos', 'deudaTotal'];

test('El Ayudante crea un alumno con tarifa: queda guardada y la ve en la respuesta', async () => {
  const r = await ayudante.post('/api/alumnos', { ...ALUMNO_BASE, nombreCompleto: 'Nuevo, Del Ayudante', tipoCuota: 'Becada', becaMonto: 3500, motivoCuota: 'Arreglo particular' });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(r.body.tipoCuota, 'Becada');
  const delAdmin = (await admin.get(`/api/alumnos/${r.body.id}`)).body;
  assert.equal(delAdmin.tipoCuota, 'Becada');
  assert.equal(delAdmin.becaMonto, 3500);
  assert.equal(delAdmin.motivoCuota, 'Arreglo particular');
  const delAyudante = (await ayudante.get(`/api/alumnos/${r.body.id}`)).body;
  assert.equal(delAyudante.motivoCuota, 'Arreglo particular');
  for (const campo of CAMPOS_OCULTOS) assert.equal(campo in delAyudante, false, campo);
  assert.equal((await cuotasDe(admin, r.body.id)).length, 12, 'también se generan sus 12 cuotas');
});

test('El Ayudante edita el estado (activo/inactivo) y los datos del alumno', async () => {
  const { id } = (await admin.post('/api/alumnos', { ...ALUMNO_BASE, nombreCompleto: 'Edita, Ayudante' })).body;
  const baja = await ayudante.put(`/api/alumnos/${id}`, { activo: false, categoriaDivision: 'Cuarta División', esFamiliar: true });
  assert.equal(baja.status, 200);
  assert.equal(baja.body.activo, false);
  const alumno = (await ayudante.get(`/api/alumnos/${id}`)).body;
  assert.equal(alumno.categoriaDivision, 'Cuarta División');
  assert.equal(alumno.esFamiliar, true);
  for (const campo of CAMPOS_OCULTOS) assert.equal(campo in alumno, false, campo);

  const alta = await ayudante.put(`/api/alumnos/${id}`, { activo: true });
  assert.equal(alta.body.activo, true);
});

test('El Ayudante cambia la beca de un alumno al editarlo', async () => {
  const { id } = (await admin.post('/api/alumnos', { ...ALUMNO_BASE, nombreCompleto: 'Becado, Editable', tipoCuota: 'Becada', becaMonto: 3000, motivoCuota: 'Reservado' })).body;
  const r = await ayudante.put(`/api/alumnos/${id}`, { tipoCuota: 'Becada', becaMonto: null, becaPorcentaje: 0.5, motivoCuota: 'Nuevo arreglo' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const alumno = (await admin.get(`/api/alumnos/${id}`)).body;
  assert.equal(alumno.becaMonto, null);
  assert.equal(alumno.becaPorcentaje, 0.5);
  assert.equal(alumno.motivoCuota, 'Nuevo arreglo');
});

test('El Ayudante borra alumnos con la misma regla que el Admin: bloqueado si tiene historial', async () => {
  const sinHistorial = (await admin.post('/api/alumnos', { ...ALUMNO_BASE, nombreCompleto: 'Sin, Historial' })).body;
  assert.equal((await ayudante.delete(`/api/alumnos/${sinHistorial.id}`)).status, 204);
  assert.equal((await admin.get(`/api/alumnos/${sinHistorial.id}`)).status, 404);

  const conHistorial = (await admin.post('/api/alumnos', { ...ALUMNO_BASE, nombreCompleto: 'Con, Historial' })).body;
  const cuota = (await cuotasDe(admin, conHistorial.id))[0];
  await admin.put(`/api/pagos/${cuota.id}`, { pago: true, medioDePago: 'Efectivo', recibidoPor: 'Matias', noVino: false });
  const bloqueado = await ayudante.delete(`/api/alumnos/${conHistorial.id}`);
  assert.equal(bloqueado.status, 409);
  assert.match(bloqueado.body.error, /inactivo/);
});

test('Lo que hace el Ayudante con los alumnos queda en Actividad a su nombre', async () => {
  const { id } = (await ayudante.post('/api/alumnos', { ...ALUMNO_BASE, nombreCompleto: 'Auditado, Por Ayudante' })).body;
  await ayudante.put(`/api/alumnos/${id}`, { activo: false });
  // El registro de auditoría se guarda al terminar la respuesta: se espera a que aparezcan los dos.
  let registros: any[] = [];
  for (let intento = 0; intento < 40 && registros.length < 2; intento++) {
    const lista = (await admin.get('/api/auditoria?limite=50')).body;
    registros = (Array.isArray(lista) ? lista : lista.registros).filter((r: any) => r.registroId === id);
    if (registros.length < 2) await new Promise((resolver) => setTimeout(resolver, 50));
  }
  assert.ok(registros.length >= 2, 'alta y edición registradas');
  assert.ok(registros.every((r: any) => r.nombreUsuario === 'ayudante'));
});
