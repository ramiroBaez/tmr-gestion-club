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

  const r = await ayudante.post(`/api/pagos/${cuota.id}/registrar-pago`, { medioDePago: 'Efectivo', recibidoPor: 'Matias' });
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
  assert.equal((await ayudante.post(`/api/pagos/${cuota.id}/registrar-pago`, { medioDePago: 'Efectivo', recibidoPor: 'Matias' })).status, 409);

  const noVino = await cuotaDelMes('Ausente, Ana');
  await admin.put(`/api/pagos/${noVino.id}`, { pago: false, noVino: true });
  assert.equal((await ayudante.post(`/api/pagos/${noVino.id}/registrar-pago`, { medioDePago: 'Efectivo', recibidoPor: 'Matias' })).status, 409);
});

test('El Ayudante deshace su propio pago del día y la cuota vuelve a deberse', async () => {
  const cuota = await cuotaDelMes('Deshecho, Diego');
  await ayudante.post(`/api/pagos/${cuota.id}/registrar-pago`, { medioDePago: 'Efectivo', recibidoPor: 'Matias' });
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
  await admin.post(`/api/pagos/${delAdmin.id}/registrar-pago`, { medioDePago: 'Efectivo', recibidoPor: 'Matias' });
  await esperarMovimiento(delAdmin.id, 'Registrar pago');
  assert.equal((await ayudante.post(`/api/pagos/${delAdmin.id}/deshacer-pago`, {})).status, 403);
  assert.ok(!(await ayudante.get('/api/pagos/cobros/hoy')).body.some((c: any) => c.cuotaId === delAdmin.id), 'no ve cobros ajenos');

  // Registrado por él ayer.
  const deAyer = await cuotaDelMes('Ayer, Alberto');
  await ayudante.post(`/api/pagos/${deAyer.id}/registrar-pago`, { medioDePago: 'Efectivo', recibidoPor: 'Matias' });
  const movimiento = await esperarMovimiento(deAyer.id, 'Registrar pago');
  await prisma.registroAuditoria.update({ where: { id: movimiento.id }, data: { fecha: new Date(Date.now() - 26 * 60 * 60 * 1000) } });
  assert.equal((await ayudante.post(`/api/pagos/${deAyer.id}/deshacer-pago`, {})).status, 403);

  // Registrado por él hoy, pero el Admin lo corrigió después.
  const corregido = await cuotaDelMes('Corregido, Camilo');
  await ayudante.post(`/api/pagos/${corregido.id}/registrar-pago`, { medioDePago: 'Efectivo', recibidoPor: 'Matias' });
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
  assert.equal((await ayudante.put(`/api/pagos/${cuota.id}`, { pago: true, medioDePago: 'Efectivo', recibidoPor: 'Matias', noVino: false })).status, 403);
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
  await admin.put(`/api/pagos/${cuota.id}`, { pago: true, medioDePago: 'Efectivo', recibidoPor: 'Matias', noVino: false });
  await esperarMovimiento(cuota.id, 'Registrar pago');
  assert.ok((await admin.get('/api/pagos/cobros/hoy')).body.some((c: any) => c.cuotaId === cuota.id));
  assert.ok(!(await ayudante.get('/api/pagos/cobros/hoy')).body.some((c: any) => c.cuotaId === cuota.id));
  // Y el Ayudante no puede deshacer un pago que registró el Admin.
  assert.equal((await ayudante.post(`/api/pagos/${cuota.id}/deshacer-pago`, {})).status, 403);
});

test('Efectivo: se anota quién lo recibió (opcional); con transferencia o al deshacer, no queda', async () => {
  const cuota = await cuotaDelMes('Recibido, Ramón');
  const guardada = () => prisma.pagoCuota.findUniqueOrThrow({ where: { id: cuota.id } });
  const registrar = (datos: object) => ayudante.post(`/api/pagos/${cuota.id}/registrar-pago`, datos);
  assert.equal((await registrar({ medioDePago: 'Efectivo', recibidoPor: 'Otro' })).status, 400);
  assert.equal((await registrar({ medioDePago: 'Efectivo', recibidoPor: 'Matias' })).body.recibidoPor, 'Matias');
  assert.match((await esperarMovimiento(cuota.id, 'Registrar pago')).descripcion!, /recibió Matias/);
  assert.equal((await ayudante.get('/api/pagos/cobros/hoy')).body.find((c: any) => c.cuotaId === cuota.id).recibidoPor, 'Matias');

  // Corregir solo quién lo recibió no anula el comprobante.
  const editar = (datos: object) => admin.put(`/api/pagos/${cuota.id}`, { pago: true, noVino: false, ...datos });
  assert.equal((await editar({ medioDePago: 'Efectivo', recibidoPor: 'Julian' })).body.recibidoPor, 'Julian');
  assert.deepEqual((await prisma.recibo.findMany({ where: { alumnoId: cuota.alumnoId } })).map((r) => r.anuladoEn), [null]);
  assert.equal((await editar({ medioDePago: 'Transferencia', recibidoPor: 'Julian' })).body.recibidoPor, null);
  await editar({ medioDePago: 'Efectivo', recibidoPor: 'Julian' });
  await editar({ pago: false });
  assert.equal((await guardada()).recibidoPor, null);
});

test('Clase suelta en efectivo: también se anota quién lo recibió', async () => {
  const { id: alumnoId } = await crearAlumno(admin, { nombreCompleto: 'Suelta, Sonia' });
  const base = { fecha: `${ANIO}-12-01`, alumnoId, pago: true };
  const { body } = await ayudante.post('/api/clases', { ...base, medioDePago: 'Efectivo', recibidoPor: 'Julian' });
  assert.equal(body.recibidoPor, 'Julian');
  assert.equal((await admin.get(`/api/alumnos/${alumnoId}/detalle`)).body.clases[0].recibidoPor, 'Julian');
  assert.equal((await ayudante.put(`/api/clases/${body.id}`, { ...base, medioDePago: 'Transferencia', recibidoPor: 'Julian' })).body.recibidoPor, null);
});

test('En efectivo es obligatorio decir quién lo recibió, salvo en los pagos viejos que no lo tienen', async () => {
  const cuota = await cuotaDelMes('Obligada, Olga');
  assert.equal((await ayudante.post(`/api/pagos/${cuota.id}/registrar-pago`, { medioDePago: 'Efectivo' })).status, 400);
  const editar = (datos: object) => admin.put(`/api/pagos/${cuota.id}`, { pago: true, noVino: false, medioDePago: 'Efectivo', ...datos });
  assert.equal((await editar({})).status, 400);
  assert.equal((await admin.post('/api/clases', { fecha: `${ANIO}-12-01`, alumnoId: cuota.alumnoId, pago: true, medioDePago: 'Efectivo' })).status, 400);

  await prisma.pagoCuota.update({ where: { id: cuota.id }, data: { pago: true, medioDePago: 'Efectivo', cuota: 1, cobrado: 1, fechaPago: new Date(`${ANIO}-12-01`) } });
  assert.equal((await editar({ fechaPago: `${ANIO}-12-02` })).status, 200, 'pago viejo sin anotar');
  assert.equal((await editar({ recibidoPor: 'Julian' })).status, 200);
  assert.equal((await editar({})).status, 400, 'una vez anotado, no se borra');
});

test('Efectivo recibido: suma por persona según el día del pago; el Ayudante no lo ve', async () => {
  await prisma.pagoCuota.updateMany({ data: { pago: false, medioDePago: null, recibidoPor: null, fechaPago: null, cobrado: 0 } });
  await prisma.claseSuelta.deleteMany();
  const { id: alumnoId } = await crearAlumno(admin, { nombreCompleto: 'Efectiva, Eva' });
  const cuota = (mes: string) => ({ alumnoId_anio_mes: { alumnoId, anio: ANIO, mes } });
  const pagada = (monto: number, dia: string, recibidoPor: string | null, medioDePago = 'Efectivo') => ({ pago: true, cuota: monto, cobrado: monto, fechaPago: new Date(`${ANIO}-${dia}`), medioDePago, recibidoPor });
  await prisma.pagoCuota.update({ where: cuota('Enero'), data: pagada(100, '02-28', 'Julian') }); // atrasada: cuenta en febrero
  await prisma.pagoCuota.update({ where: cuota('Febrero'), data: pagada(200, '02-01', 'Matias') });
  await prisma.pagoCuota.update({ where: cuota('Marzo'), data: pagada(400, '02-10', null) });
  await prisma.pagoCuota.update({ where: cuota('Abril'), data: pagada(800, '02-10', null, 'Transferencia') });
  await prisma.pagoCuota.update({ where: cuota('Mayo'), data: pagada(1600, '03-01', 'Julian') });
  await prisma.claseSuelta.create({ data: { alumnoId, fecha: new Date(`${ANIO}-02-15`), mes: 'Febrero', pago: true, medioDePago: 'Efectivo', recibidoPor: 'Julian', precioPorClase: 7, cobrado: 7 } });

  const { body } = await admin.get('/api/resumenes/efectivo-recibido?mes=Febrero');
  assert.deepEqual(body.personas.map((p: any) => [p.nombre, p.total]), [['Matias', 200], ['Julian', 107], [null, 400]]);
  assert.deepEqual(body.personas[1].cobros.map((c: any) => c.detalle), ['Clase suelta', `Cuota de Enero ${ANIO}`]);
  assert.equal((await ayudante.get('/api/resumenes/efectivo-recibido')).status, 403);
});
