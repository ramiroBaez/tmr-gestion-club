// Clases sueltas (hoja Clases), Gastos, Empleados y Sueldos.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { ANIO, Cliente, MESES, PRECIO_CLASE, cargarConfiguracion, cerrarTodo, crearAlumno, vaciarBase } from './ayudantes.js';

let admin: Cliente;
let ayudante: Cliente;
let alumnoId: string;
before(async () => {
  await vaciarBase();
  admin = await Cliente.como('admin');
  ayudante = await Cliente.como('ayudante');
  await cargarConfiguracion(admin);
  alumnoId = (await crearAlumno(admin, { nombreCompleto: 'Clases, Alumno' })).id;
});
after(cerrarTodo);

const fecha = (mes: number, dia = 10) => `${ANIO}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;

test('Clase suelta: mes de la fecha, precio de Configuración, Pagó/Debe', async () => {
  const debe = await ayudante.post('/api/clases', { fecha: fecha(3), alumnoId, pago: false });
  assert.equal(debe.status, 201, 'el Ayudante carga clases');
  assert.equal(debe.body.mes, 'Marzo');
  assert.equal(debe.body.precioPorClase, PRECIO_CLASE('Marzo'));
  assert.equal(debe.body.total, PRECIO_CLASE('Marzo'));
  assert.equal(debe.body.cobrado, 0);
  assert.equal(debe.body.estado, 'Debe');

  const pagada = await ayudante.post('/api/clases', { fecha: fecha(4), alumnoId, pago: true, medioDePago: 'Efectivo', recibidoPor: 'Matias' });
  assert.equal(pagada.body.estado, 'Pagó');
  assert.equal(pagada.body.cobrado, PRECIO_CLASE('Abril'));
});

test('Clase suelta: sin precio en Configuración → "Falta precio en Config" y no se puede pagar', async () => {
  const sinPrecio = await admin.post('/api/clases', { fecha: fecha(1), alumnoId, pago: false });
  assert.equal(sinPrecio.body.estado, 'Falta precio en Config');
  const pagar = await admin.post('/api/clases', { fecha: fecha(1, 11), alumnoId, pago: true, medioDePago: 'Efectivo', recibidoPor: 'Matias' });
  assert.equal(pagar.status, 400);
  assert.match(pagar.body.error, /Falta el precio de la clase suelta de Enero/);
});

test('Clase suelta: validaciones (medio si pagó, alumno existente)', async () => {
  assert.equal((await admin.post('/api/clases', { fecha: fecha(5), alumnoId, pago: true })).status, 400);
  const inexistente = await admin.post('/api/clases', { fecha: fecha(5), alumnoId: '00000000-0000-4000-8000-000000000000', pago: false });
  assert.equal(inexistente.status, 400);
});

test('Clase suelta: precio congelado al pagar, editar y borrar', async () => {
  const clase = (await admin.post('/api/clases', { fecha: fecha(6), alumnoId, pago: true, medioDePago: 'Transferencia' })).body;
  const conf = (await admin.get('/api/configuracion')).body.anual;
  await admin.put(`/api/configuracion/anual/${ANIO}`, {
    ...conf,
    preciosClaseSuelta: conf.preciosClaseSuelta.map((p: any) => ({ ...p, precio: p.precio + 1000 })),
  });
  const clases = (await admin.get('/api/clases')).body.clases;
  assert.equal(clases.find((c: any) => c.id === clase.id).precioPorClase, PRECIO_CLASE('Junio'), 'pagada: congelada');
  assert.equal(clases.find((c: any) => c.mes === 'Marzo').precioPorClase, PRECIO_CLASE('Marzo') + 1000, 'impaga: vigente');
  await cargarConfiguracion(admin);

  const editada = await ayudante.put(`/api/clases/${clase.id}`, { fecha: fecha(7), alumnoId, pago: false });
  assert.equal(editada.body.mes, 'Julio');
  assert.equal(editada.body.estado, 'Debe');
  assert.equal(editada.body.medioDePago, null);
  // Solo el Admin borra (decisión 2026-10-15).
  assert.equal((await ayudante.delete(`/api/clases/${clase.id}`)).status, 403);
  assert.equal((await admin.delete(`/api/clases/${clase.id}`)).status, 204);
  assert.equal((await admin.delete(`/api/clases/${clase.id}`)).status, 404);
});

test('Clases: ordenadas de la más nueva a la más vieja y filtradas por año', async () => {
  const { clases } = (await admin.get('/api/clases')).body;
  const fechas = clases.map((c: any) => c.fecha);
  assert.deepEqual(fechas, [...fechas].sort().reverse());
  assert.equal((await admin.get(`/api/clases?anio=${ANIO - 1}`)).body.clases.length, 0);
});

test('Alumno con clases no se puede borrar', async () => {
  assert.equal((await admin.delete(`/api/alumnos/${alumnoId}`)).status, 409);
});

test('Gastos: alta, edición, baja y categoría nueva al catálogo', async () => {
  const gasto = await admin.post('/api/gastos', { fecha: fecha(10, 1), mes: 'Octubre', categoria: 'Luz', detalle: 'Factura', monto: 8000 });
  assert.equal(gasto.status, 201);
  const categorias = (await admin.get('/api/configuracion')).body.general.categoriasGasto;
  assert.ok(categorias.includes('Luz'), 'la categoría nueva queda en el catálogo');

  const editado = await admin.put(`/api/gastos/${gasto.body.id}`, { monto: 9000 });
  assert.equal(editado.body.monto, 9000);
  assert.equal((await admin.post('/api/gastos', { fecha: 'x', mes: 'Octubre', categoria: '', monto: -1 })).status, 400);
  assert.equal((await admin.delete(`/api/gastos/${gasto.body.id}`)).status, 204);
});

test('Empleado nuevo: 12 sueldos ordenados por mes, pagados por hora más extras', async () => {
  const empleado = (await admin.post('/api/empleados', { nombre: 'Julián', valorHora: 5000, activo: true })).body;
  const sueldos = (await admin.get('/api/sueldos')).body.filter((s: any) => s.empleadoId === empleado.id);
  assert.deepEqual(sueldos.map((s: any) => s.mes), [...MESES]);
  assert.ok(sueldos.every((s: any) => s.totalAPagar === 0 && s.estado === 'Pendiente'));

  const enero = sueldos[0];
  assert.equal((await admin.put(`/api/sueldos/${enero.id}`, { horasTrabajadas: 2, pagado: true })).status, 400, 'medio obligatorio');
  assert.equal((await admin.put(`/api/sueldos/${enero.id}`, { horasTrabajadas: 2, extras: [{ descripcion: '', monto: 1 }], pagado: false })).status, 400, 'extra sin descripción');
  const extras = [{ descripcion: 'Ayudó a armar la cancha', monto: 3000 }, { descripcion: 'Llevó pelotas', monto: 2000 }];
  const pagado = await admin.put(`/api/sueldos/${enero.id}`, { horasTrabajadas: 2, extras, pagado: true, medioDePago: 'Efectivo' });
  assert.equal(pagado.body.pagoPorHoras, 10000);
  assert.equal(pagado.body.totalExtras, 5000);
  assert.equal(pagado.body.totalAPagar, 15000);
  assert.equal(pagado.body.extras.length, 2);
  assert.equal(pagado.body.estado, 'Pagado');
  assert.ok(pagado.body.fechaPago);

  // Aumento: enero (pagado) congelado, febrero (sin pagar) sigue al empleado.
  await admin.put(`/api/empleados/${empleado.id}`, { nombre: 'Julián', valorHora: 6000, activo: true });
  const despues = (await admin.get('/api/sueldos')).body.filter((s: any) => s.empleadoId === empleado.id);
  assert.equal(despues[0].totalAPagar, 15000);
  assert.equal(despues[1].valorHora, 6000);

  // Borrar el empleado borra sus sueldos.
  assert.equal((await admin.delete(`/api/empleados/${empleado.id}`)).status, 204);
  assert.equal((await admin.get('/api/sueldos')).body.filter((s: any) => s.empleadoId === empleado.id).length, 0);
});
