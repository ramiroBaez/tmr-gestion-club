// Configuración (hoja Config), Alumnos y Cuotas (hoja Pagos), incluido el cambio de temporada.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  ANIO,
  CUOTA,
  Cliente,
  DESCUENTO,
  INDICE_MES_ACTUAL,
  MESES,
  MES_ACTUAL,
  cargarConfiguracion,
  cerrarTodo,
  crearAlumno,
  cuotasDe,
  estadoEsperadoImpaga,
  prisma,
  vaciarBase,
} from './ayudantes.js';
import { obtenerConfiguracionAnual } from '../src/lib/configuracion.js';

let admin: Cliente;
before(async () => {
  await vaciarBase();
  admin = await Cliente.como('admin');
});
after(cerrarTodo);

test('Configuración: se crea sola con el año actual y los catálogos semilla', async () => {
  const r = await admin.get('/api/configuracion');
  assert.equal(r.status, 200);
  assert.equal(r.body.general.anioActivo, ANIO);
  assert.equal(r.body.general.mesActual, MES_ACTUAL);
  assert.ok(r.body.general.categoriasGasto.includes('Alquiler cancha'));
  assert.ok(r.body.general.categoriasEdadTorneo.length > 0);
  assert.equal(r.body.anual.cuotasMensuales.length, 12);
  assert.deepEqual(
    r.body.anual.cuotasMensuales.map((c: any) => c.mes),
    [...MESES],
    'los 12 meses en orden',
  );
});

test('Configuración: valida y guarda cuotas, precios y descuento', async () => {
  const invalida = await admin.put(`/api/configuracion/anual/${ANIO}`, {
    descuentoFamiliar: 1.5,
    cuotasMensuales: [],
    preciosClaseSuelta: [],
  });
  assert.equal(invalida.status, 400);
  const repetidos = await admin.put(`/api/configuracion/anual/${ANIO}`, {
    descuentoFamiliar: 0.1,
    cuotasMensuales: MESES.map(() => ({ mes: 'Enero', cuotaMensual: 1 })),
    preciosClaseSuelta: MESES.map((mes) => ({ mes, precio: 1 })),
  });
  assert.equal(repetidos.status, 400, 'cada mes una sola vez');

  await cargarConfiguracion(admin);
  const r = await admin.get('/api/configuracion');
  assert.equal(r.body.anual.descuentoFamiliar, DESCUENTO);
  assert.equal(r.body.anual.cuotaDelMesActual, CUOTA(MES_ACTUAL));
});

test('Configuración: categorías de gasto (sin repetidas y al menos una)', async () => {
  assert.equal((await admin.put('/api/configuracion/general', { anioActivo: ANIO, categoriasGasto: [] })).status, 400);
  const r = await admin.put('/api/configuracion/general', { anioActivo: ANIO, categoriasGasto: ['Alquiler cancha', 'Luz', 'Luz'] });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.general.categoriasGasto, ['Alquiler cancha', 'Luz']);
});

test('Alumno nuevo: se generan sus 12 cuotas con montos y estados del Excel', async () => {
  const { id } = await crearAlumno(admin, { nombreCompleto: 'Pérez, Ana', esFamiliar: true });
  const cuotas = await cuotasDe(admin, id);
  assert.equal(cuotas.length, 12);
  cuotas.forEach((c, i) => {
    assert.equal(c.mes, MESES[i], 'ordenadas por mes');
    assert.equal(c.cuota, CUOTA(c.mes) * (1 - DESCUENTO), `cuota ${c.mes} con descuento familiar`);
    assert.equal(c.cobrado, 0);
    assert.equal(c.estado, estadoEsperadoImpaga(i), `estado ${c.mes}`);
    assert.equal(c.activoEseMes, true);
  });
});

test('Alumno que empieza este mes: los meses anteriores quedan Inactivo', async () => {
  const { id } = await crearAlumno(admin, { nombreCompleto: 'Gómez, Beto', mesIngreso: MES_ACTUAL });
  const cuotas = await cuotasDe(admin, id);
  cuotas.forEach((c, i) => {
    assert.equal(c.estado, i < INDICE_MES_ACTUAL ? 'Inactivo' : estadoEsperadoImpaga(i), c.mes);
  });
  const alumno = (await admin.get(`/api/alumnos/${id}`)).body;
  assert.equal(alumno.desde, MES_ACTUAL);
  assert.equal(alumno.cuotaActual, CUOTA(MES_ACTUAL));
  assert.equal(alumno.debeCuotas, CUOTA(MES_ACTUAL), 'solo debe el mes en curso');
  assert.equal(alumno.telefono, '1100000001');
});

test('Alumno: validaciones del alta (teléfono opcional, división y mes válidos)', async () => {
  const sinTelefono = await admin.post('/api/alumnos', {
    nombreCompleto: 'Sin Teléfono',
    telefono: '',
    esFamiliar: false,
    anioIngreso: ANIO,
    mesIngreso: 'Enero',
    activo: true,
    categoriaDivision: 'Octava División',
  });
  assert.equal(sinTelefono.status, 201);
  assert.equal(sinTelefono.body.telefono, null, 'vacío se guarda como null');
  const invalido = await admin.post('/api/alumnos', { nombreCompleto: '', mesIngreso: 'Enerito', categoriaDivision: 'X' });
  assert.equal(invalido.status, 400);
});

test('Cuota: pagar exige medio, completa la fecha con hoy, se corrige y se congela el monto', async () => {
  const { id } = await crearAlumno(admin, { nombreCompleto: 'Pago, Prueba' });
  const enero = (await cuotasDe(admin, id))[0];

  const sinMedio = await admin.put(`/api/pagos/${enero.id}`, { pago: true, noVino: false });
  assert.equal(sinMedio.status, 400);

  const pagada = await admin.put(`/api/pagos/${enero.id}`, { pago: true, medioDePago: 'Efectivo', recibidoPor: 'Matias', noVino: false });
  assert.equal(pagada.status, 200);
  assert.equal(pagada.body.estado, 'Pagó');
  assert.equal(pagada.body.cobrado, CUOTA('Enero'));
  assert.ok(pagada.body.fechaPago, 'fecha completada');

  const corregida = await admin.put(`/api/pagos/${enero.id}`, {
    pago: true,
    medioDePago: 'Transferencia',
    fechaPago: `${ANIO}-01-05`,
    noVino: false,
  });
  assert.equal(corregida.body.fechaPago, `${ANIO}-01-05`);
  assert.equal(corregida.body.medioDePago, 'Transferencia');

  // Subo la cuota de enero y de febrero: enero (pagada) queda igual, febrero sigue a la configuración.
  const conf = (await admin.get('/api/configuracion')).body.anual;
  const subir = (cuotas: any[]) => cuotas.map((c: any) => ({ ...c, cuotaMensual: c.cuotaMensual + 500 }));
  await admin.put(`/api/configuracion/anual/${ANIO}`, { ...conf, cuotasMensuales: subir(conf.cuotasMensuales) });
  const despues = await cuotasDe(admin, id);
  assert.equal(despues[0].cuota, CUOTA('Enero'), 'pagada: congelada');
  assert.equal(despues[1].cuota, CUOTA('Febrero') + 500, 'sin pagar: vigente');
  await cargarConfiguracion(admin);

  // Despagar: vuelve a Debe y a la cuota vigente.
  const despagada = await admin.put(`/api/pagos/${enero.id}`, { pago: false, noVino: false });
  assert.equal(despagada.body.estado, 'Debe');
  assert.equal(despagada.body.fechaPago, null);
  assert.equal(despagada.body.medioDePago, null);
  assert.equal(despagada.body.cobrado, 0);
});

test('Cuota: No vino → Inactivo; al destildar vuelve', async () => {
  const { id } = await crearAlumno(admin, { nombreCompleto: 'NoVino, Prueba' });
  const enero = (await cuotasDe(admin, id))[0];
  const noVino = await admin.put(`/api/pagos/${enero.id}`, { pago: false, noVino: true });
  assert.equal(noVino.body.estado, 'Inactivo');
  assert.equal(noVino.body.activoEseMes, false);
  const vuelve = await admin.put(`/api/pagos/${enero.id}`, { pago: false, noVino: false });
  assert.equal(vuelve.body.estado, 'Debe');
  assert.equal(vuelve.body.activoEseMes, true);
});

test('Alumno: dar de baja cambia solo del mes actual en adelante; reactivar los vuelve', async () => {
  const { id } = await crearAlumno(admin, { nombreCompleto: 'Baja, Prueba' });
  const alumno = (await admin.get(`/api/alumnos/${id}`)).body;
  const datos = (activo: boolean) => ({
    nombreCompleto: alumno.nombreCompleto,
    telefono: alumno.telefono,
    esFamiliar: alumno.esFamiliar,
    anioIngreso: alumno.anioIngreso,
    mesIngreso: alumno.mesIngreso,
    categoriaDivision: alumno.categoriaDivision,
    activo,
  });
  await admin.put(`/api/alumnos/${id}`, datos(false));
  let cuotas = await cuotasDe(admin, id);
  cuotas.forEach((c, i) => assert.equal(c.estado, i < INDICE_MES_ACTUAL ? 'Debe' : 'Inactivo', `baja: ${c.mes}`));
  assert.equal((await admin.get(`/api/alumnos/${id}`)).body.desde, null, 'Desde vacío si no está activo');

  await admin.put(`/api/alumnos/${id}`, datos(true));
  cuotas = await cuotasDe(admin, id);
  cuotas.forEach((c, i) => assert.equal(c.estado, estadoEsperadoImpaga(i), `alta: ${c.mes}`));
});

test('Alumno: no se borra si tiene una cuota pagada; sin movimientos se borra con sus cuotas', async () => {
  const conPago = await crearAlumno(admin, { nombreCompleto: 'Borrar, ConPago' });
  const enero = (await cuotasDe(admin, conPago.id))[0];
  await admin.put(`/api/pagos/${enero.id}`, { pago: true, medioDePago: 'Efectivo', recibidoPor: 'Matias', noVino: false });
  assert.equal((await admin.delete(`/api/alumnos/${conPago.id}`)).status, 409);

  const sinPago = await crearAlumno(admin, { nombreCompleto: 'Borrar, SinPago' });
  assert.equal((await admin.delete(`/api/alumnos/${sinPago.id}`)).status, 204);
  assert.equal((await cuotasDe(admin, sinPago.id)).length, 0);
});

test('Cuotas: filtro por año y años sin configuración', async () => {
  const anterior = await admin.get(`/api/pagos?anio=${ANIO - 1}`);
  assert.equal(anterior.status, 200);
  assert.equal(anterior.body.cuotas.length, 0, 'nadie ingresó antes del año activo');
  assert.equal((await admin.get('/api/pagos?anio=abc')).status, 400);
});

test('Mirar otro año no guarda nada, y ese año sigue los precios vigentes', async () => {
  await crearAlumno(admin, { nombreCompleto: 'Mira, Años', anioIngreso: ANIO - 2 });
  const contar = async () => [await prisma.pagoCuota.count(), await prisma.configuracionAnual.count()];
  const antes = await contar();
  for (const anio of [ANIO - 1, ANIO + 1, ANIO + 5]) {
    for (const ruta of ['pagos', 'resumenes/resumen-anual', 'resumenes/panel', 'resumenes/cobrar', 'clases']) {
      assert.equal((await admin.get(`/api/${ruta}?anio=${anio}`)).status, 200, `${ruta} ${anio}`);
    }
    assert.equal((await admin.get(`/api/pagos?anio=${anio}`)).body.cuotas.length, 0);
  }
  assert.deepEqual(await contar(), antes);

  // Un aumento cargado después de mirar el año siguiente llega a ese año.
  const conCuota = (cuotaDe: (mes: string) => number) => ({
    descuentoFamiliar: DESCUENTO,
    cuotasMensuales: MESES.map((mes) => ({ mes, cuotaMensual: cuotaDe(mes) })),
    preciosClaseSuelta: MESES.map((mes) => ({ mes, precio: 2000 })),
  });
  await admin.put(`/api/configuracion/anual/${ANIO}`, conCuota(() => 15000));
  assert.ok((await obtenerConfiguracionAnual(ANIO + 1)).cuotasMensuales.every((c) => c.cuotaMensual === 15000));
  await cargarConfiguracion(admin); // como estaba, para las pruebas que siguen
});

test('Cambio de temporada: config copiada, 12 cuotas por alumno y 12 sueldos por empleado activo', async () => {
  const empleado = (await admin.post('/api/empleados', { nombre: 'Román', valorHora: 5000, activo: true })).body;
  await admin.post('/api/empleados', { nombre: 'Inactivo', valorHora: 1, activo: false });
  const alumnos = (await admin.get('/api/alumnos')).body;

  const r = await admin.put('/api/configuracion/general', { anioActivo: ANIO + 1, categoriasGasto: ['Alquiler cancha'] });
  assert.equal(r.status, 200);
  assert.equal(r.body.general.anioActivo, ANIO + 1);
  assert.equal(r.body.anual.anio, ANIO + 1);
  assert.deepEqual(
    r.body.anual.cuotasMensuales.map((c: any) => c.cuotaMensual),
    MESES.map(CUOTA),
    'cuotas copiadas del año anterior',
  );
  assert.equal(r.body.anual.descuentoFamiliar, DESCUENTO);

  const cuotasNuevas = (await admin.get(`/api/pagos?anio=${ANIO + 1}`)).body.cuotas;
  assert.equal(cuotasNuevas.length, alumnos.length * 12);
  assert.ok(cuotasNuevas.every((c: any) => c.estado === 'Por vencer' || c.estado === 'Inactivo'));

  const sueldosNuevos = (await admin.get(`/api/sueldos?anio=${ANIO + 1}`)).body;
  assert.equal(sueldosNuevos.length, 12, 'solo el empleado activo');
  assert.ok(sueldosNuevos.every((s: any) => s.empleadoId === empleado.id));

  // Volver al año actual no duplica nada.
  await admin.put('/api/configuracion/general', { anioActivo: ANIO, categoriasGasto: ['Alquiler cancha'] });
  await admin.put('/api/configuracion/general', { anioActivo: ANIO + 1, categoriasGasto: ['Alquiler cancha'] });
  assert.equal((await admin.get(`/api/pagos?anio=${ANIO + 1}`)).body.cuotas.length, alumnos.length * 12);
  await admin.put('/api/configuracion/general', { anioActivo: ANIO, categoriasGasto: ['Alquiler cancha'] });
});
