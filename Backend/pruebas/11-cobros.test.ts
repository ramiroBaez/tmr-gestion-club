// Cobro de cuotas desde Cobrar (decisión del usuario 2026-10-15): el Ayudante registra pagos que le
// hacen a él; puede deshacer solo los suyos, el mismo día y si nadie tocó la cuota después.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { ANIO, CUOTA, Cliente, MES_ACTUAL, cargarConfiguracion, cerrarTodo, crearAlumno, cuotasDe, prisma, vaciarBase } from './ayudantes.js';

let admin: Cliente;
let ayudante: Cliente;

before(async () => {
  await vaciarBase();
  admin = await Cliente.como('admin');
  ayudante = await Cliente.como('ayudante');
  await cargarConfiguracion(admin);
});
after(cerrarTodo);

async function cuotaDelMes(nombreCompleto: string) {
  const { id } = await crearAlumno(admin, { nombreCompleto });
  return (await cuotasDe(admin, id)).find((c) => c.mes === MES_ACTUAL);
}

// El registro de auditoría se guarda al terminar la respuesta: se espera a que aparezca.
async function esperarMovimiento(cuotaId: string, accion: string) {
  for (let intento = 0; intento < 40; intento++) {
    const ultimo = await prisma.registroAuditoria.findFirst({ where: { registroId: cuotaId }, orderBy: { fecha: 'desc' } });
    if (ultimo?.accion === accion) return ultimo;
    await new Promise((resolver) => setTimeout(resolver, 50));
  }
  assert.fail(`No apareció "${accion}" para la cuota ${cuotaId}`);
}

const deudoresDelMes = async () => (await ayudante.get(`/api/resumenes/cobrar?mes=${MES_ACTUAL}`)).body.deudores as any[];

test('El Ayudante registra el pago desde Cobrar: la cuota queda pagada y sale de los deudores', async () => {
  const cuota = await cuotaDelMes('Cobrado, Carlos');
  const deudor = (await deudoresDelMes()).find((d) => d.alumno.nombreCompleto === 'Cobrado, Carlos');
  assert.equal(deudor.cuotaId, cuota.id, 'Cobrar trae el id de la cuota');

  const r = await ayudante.post(`/api/pagos/${cuota.id}/registrar-pago`, { medioDePago: 'Efectivo' });
  assert.equal(r.status, 200);
  assert.equal(r.body.pago, true);
  assert.equal(r.body.cobrado, CUOTA(MES_ACTUAL), 'monto vigente congelado al pagar');
  assert.ok(!(await deudoresDelMes()).some((d) => d.alumno.nombreCompleto === 'Cobrado, Carlos'));

  const movimiento = await esperarMovimiento(cuota.id, 'Registrar pago');
  assert.equal(movimiento.nombreUsuario, 'ayudante');

  const hoy = (await ayudante.get('/api/pagos/cobros/hoy')).body;
  const cobro = hoy.find((c: any) => c.cuotaId === cuota.id);
  assert.equal(cobro.puedeDeshacer, true);
  assert.equal(cobro.medioDePago, 'Efectivo');
});

test('Validaciones: sin medio de pago, cuota ya pagada o alumno que no vino', async () => {
  const cuota = await cuotaDelMes('Validado, Victor');
  assert.equal((await ayudante.post(`/api/pagos/${cuota.id}/registrar-pago`, {})).status, 400);
  assert.equal((await ayudante.post(`/api/pagos/${cuota.id}/registrar-pago`, { medioDePago: 'Transferencia' })).status, 200);
  assert.equal((await ayudante.post(`/api/pagos/${cuota.id}/registrar-pago`, { medioDePago: 'Efectivo' })).status, 409);

  const noVino = await cuotaDelMes('Ausente, Ana');
  await admin.put(`/api/pagos/${noVino.id}`, { pago: false, noVino: true });
  assert.equal((await ayudante.post(`/api/pagos/${noVino.id}/registrar-pago`, { medioDePago: 'Efectivo' })).status, 409);
});

test('El Ayudante deshace su propio pago del día y la cuota vuelve a deberse', async () => {
  const cuota = await cuotaDelMes('Deshecho, Diego');
  await ayudante.post(`/api/pagos/${cuota.id}/registrar-pago`, { medioDePago: 'Efectivo' });
  await esperarMovimiento(cuota.id, 'Registrar pago');

  const r = await ayudante.post(`/api/pagos/${cuota.id}/deshacer-pago`, {});
  assert.equal(r.status, 200);
  assert.equal(r.body.pago, false);
  assert.ok((await deudoresDelMes()).some((d) => d.alumno.nombreCompleto === 'Deshecho, Diego'));
  await esperarMovimiento(cuota.id, 'Deshacer pago');
  assert.ok(!(await ayudante.get('/api/pagos/cobros/hoy')).body.some((c: any) => c.cuotaId === cuota.id));
});

test('El Ayudante no puede deshacer pagos ajenos, de otro día ni si la cuota se tocó después', async () => {
  // Registrado por el Admin.
  const delAdmin = await cuotaDelMes('Ajeno, Andrés');
  await admin.post(`/api/pagos/${delAdmin.id}/registrar-pago`, { medioDePago: 'Efectivo' });
  await esperarMovimiento(delAdmin.id, 'Registrar pago');
  assert.equal((await ayudante.post(`/api/pagos/${delAdmin.id}/deshacer-pago`, {})).status, 403);
  assert.ok(!(await ayudante.get('/api/pagos/cobros/hoy')).body.some((c: any) => c.cuotaId === delAdmin.id), 'no ve cobros ajenos');

  // Registrado por él ayer.
  const deAyer = await cuotaDelMes('Ayer, Alberto');
  await ayudante.post(`/api/pagos/${deAyer.id}/registrar-pago`, { medioDePago: 'Efectivo' });
  const movimiento = await esperarMovimiento(deAyer.id, 'Registrar pago');
  await prisma.registroAuditoria.update({ where: { id: movimiento.id }, data: { fecha: new Date(Date.now() - 26 * 60 * 60 * 1000) } });
  assert.equal((await ayudante.post(`/api/pagos/${deAyer.id}/deshacer-pago`, {})).status, 403);

  // Registrado por él hoy, pero el Admin lo corrigió después.
  const corregido = await cuotaDelMes('Corregido, Camilo');
  await ayudante.post(`/api/pagos/${corregido.id}/registrar-pago`, { medioDePago: 'Efectivo' });
  await esperarMovimiento(corregido.id, 'Registrar pago');
  await admin.put(`/api/pagos/${corregido.id}`, { pago: true, medioDePago: 'Transferencia', noVino: false });
  await esperarMovimiento(corregido.id, 'Editar');
  assert.equal((await ayudante.post(`/api/pagos/${corregido.id}/deshacer-pago`, {})).status, 403);

  // El Admin sí puede deshacer cualquiera.
  assert.equal((await admin.post(`/api/pagos/${delAdmin.id}/deshacer-pago`, {})).status, 200);
});

test('El Ayudante sigue sin acceso a la hoja Cuotas', async () => {
  const cuota = await cuotaDelMes('Restringido, Raúl');
  assert.equal((await ayudante.get(`/api/pagos?anio=${ANIO}`)).status, 403);
  assert.equal((await ayudante.put(`/api/pagos/${cuota.id}`, { pago: true, medioDePago: 'Efectivo', noVino: false })).status, 403);
});

test('Un pago registrado desde Cuotas también aparece en "pagos registrados hoy" (y sale al desmarcarlo)', async () => {
  const cuota = await cuotaDelMes('Molina, Samuel');
  const hoy = async () => (await admin.get('/api/pagos/cobros/hoy')).body as any[];

  const r = await admin.put(`/api/pagos/${cuota.id}`, { pago: true, medioDePago: 'Transferencia', noVino: false });
  assert.equal(r.status, 200);
  await esperarMovimiento(cuota.id, 'Registrar pago');
  const cobro = (await hoy()).find((c) => c.cuotaId === cuota.id);
  assert.ok(cobro, 'figura en los pagos de hoy');
  assert.equal(cobro.registradoPor, 'admin');
  assert.equal(cobro.monto, CUOTA(MES_ACTUAL));
  assert.equal(cobro.medioDePago, 'Transferencia');

  // Una edición que no cambia el pago (ej. "No vino" en otra cuota, o guardar sin cambios) no lo duplica ni lo quita de golpe.
  assert.equal((await hoy()).filter((c) => c.cuotaId === cuota.id).length, 1);

  // Desmarcarlo desde Cuotas lo saca de la lista.
  assert.equal((await admin.put(`/api/pagos/${cuota.id}`, { pago: false, noVino: false })).status, 200);
  await esperarMovimiento(cuota.id, 'Deshacer pago');
  assert.ok(!(await hoy()).some((c) => c.cuotaId === cuota.id));
});

test('Una cuota pagada desde Cuotas la ve el Admin, pero el Ayudante solo ve los pagos que registró él', async () => {
  const cuota = await cuotaDelMes('Pagada, Desde Cuotas');
  await admin.put(`/api/pagos/${cuota.id}`, { pago: true, medioDePago: 'Efectivo', noVino: false });
  await esperarMovimiento(cuota.id, 'Registrar pago');
  assert.ok((await admin.get('/api/pagos/cobros/hoy')).body.some((c: any) => c.cuotaId === cuota.id));
  assert.ok(!(await ayudante.get('/api/pagos/cobros/hoy')).body.some((c: any) => c.cuotaId === cuota.id));
  // Y el Ayudante no puede deshacer un pago que registró el Admin.
  assert.equal((await ayudante.post(`/api/pagos/${cuota.id}/deshacer-pago`, {})).status, 403);
});
