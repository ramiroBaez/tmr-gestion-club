// Cuotas becadas y alumnos exentos: montos, estados, vigencia desde el mes actual, permisos y deuda.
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
  ALUMNO_BASE,
  cargarConfiguracion,
  cerrarTodo,
  cuotasDe,
  vaciarBase,
} from './ayudantes.js';

let admin: Cliente;
let ayudante: Cliente;
before(async () => {
  await vaciarBase();
  admin = await Cliente.como('admin');
  ayudante = await Cliente.como('ayudante');
  await cargarConfiguracion(admin);
});
after(cerrarTodo);

const nuevo = async (nombreCompleto: string, extra: Record<string, unknown> = {}) => {
  const r = await admin.post('/api/alumnos', { ...ALUMNO_BASE, nombreCompleto, ...extra });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return r.body as { id: string };
};

test('Alumno exento: cuota $0, estado Exento, sin deuda y fuera de Cobrar', async () => {
  const a = await nuevo('Exento, Alumno', { tipoCuota: 'Exenta', motivoCuota: 'Hijo del profe' });
  const cuotas = await cuotasDe(admin, a.id);
  assert.ok(cuotas.every((c) => c.tipoCuota === 'Exenta' && c.cuota === 0));
  assert.equal(cuotas[INDICE_MES_ACTUAL].estado, 'Exento');

  const alumno = (await admin.get(`/api/alumnos/${a.id}`)).body;
  assert.equal(alumno.cuotaActual, 0);
  assert.equal(alumno.debeCuotas, 0);
  assert.equal(alumno.motivoCuota, 'Hijo del profe');

  const cobrar = (await admin.get(`/api/resumenes/cobrar?mes=${MES_ACTUAL}`)).body;
  assert.ok(!JSON.stringify(cobrar).includes(a.id), 'no figura como deudor');

  // No hay nada que cobrarle: ni desde Cuotas ni desde Cobrar.
  const cuota = cuotas[INDICE_MES_ACTUAL];
  assert.equal((await admin.put(`/api/pagos/${cuota.id}`, { pago: true, medioDePago: 'Efectivo', recibidoPor: 'Matias', noVino: false })).status, 409);
  assert.equal((await ayudante.post(`/api/pagos/${cuota.id}/registrar-pago`, { medioDePago: 'Efectivo', recibidoPor: 'Matias' })).status, 409);
});

test('Alumno becado: monto fijo no sube con la cuota, porcentaje sí; la beca reemplaza al descuento familiar', async () => {
  const fijo = await nuevo('Becado, Fijo', { tipoCuota: 'Becada', becaMonto: 4000, esFamiliar: true });
  const porcentaje = await nuevo('Becado, Porcentaje', { tipoCuota: 'Becada', becaPorcentaje: 0.5, esFamiliar: true });

  const deFijo = await cuotasDe(admin, fijo.id);
  const dePorcentaje = await cuotasDe(admin, porcentaje.id);
  assert.ok(deFijo.every((c) => c.cuota === 4000), 'monto fijo todos los meses (incluso cuando la cuota general sube)');
  MESES.forEach((mes, i) => assert.equal(dePorcentaje[i].cuota, CUOTA(mes) * 0.5, mes));
  assert.equal(deFijo[INDICE_MES_ACTUAL].estado, 'Debe', 'el becado debe lo suyo');
  assert.notEqual(dePorcentaje[INDICE_MES_ACTUAL].cuota, CUOTA(MES_ACTUAL) * (1 - DESCUENTO) * 0.5, 'no se acumula con el familiar');

  // Aparece en Cobrar con su monto real y su deuda de alumno lo refleja.
  const cobrar = (await admin.get(`/api/resumenes/cobrar?mes=${MES_ACTUAL}`)).body;
  const fila = JSON.stringify(cobrar);
  assert.ok(fila.includes(fijo.id));
  assert.equal((await admin.get(`/api/alumnos/${fijo.id}`)).body.debeCuotas, 4000 * (INDICE_MES_ACTUAL + 1));
});

test('Validaciones: becada pide monto o porcentaje (uno solo) y los demás tipos los limpian', async () => {
  const mal = { ...ALUMNO_BASE, nombreCompleto: 'X', tipoCuota: 'Becada' };
  assert.equal((await admin.post('/api/alumnos', mal)).status, 400, 'sin monto ni porcentaje');
  assert.equal((await admin.post('/api/alumnos', { ...mal, becaMonto: 1, becaPorcentaje: 0.5 })).status, 400, 'los dos a la vez');
  assert.equal((await admin.post('/api/alumnos', { ...mal, becaPorcentaje: 1.5 })).status, 400, 'porcentaje fuera de rango');
  assert.equal((await admin.post('/api/alumnos', { ...mal, becaMonto: -1 })).status, 400, 'monto negativo');
  assert.equal((await admin.post('/api/alumnos', { ...mal, tipoCuota: 'Rara' })).status, 400, 'tipo desconocido');

  const normal = await admin.post('/api/alumnos', { ...ALUMNO_BASE, nombreCompleto: 'Normal, Con Restos', becaMonto: 999, becaPorcentaje: 0.3 });
  assert.equal(normal.status, 201);
  assert.equal(normal.body.tipoCuota, 'Normal');
  assert.equal(normal.body.becaMonto, null, 'Normal no guarda datos de beca');
  assert.equal(normal.body.becaPorcentaje, null);
});

test('Cambiar la tarifa rige desde el mes actual; los meses pasados y las cuotas pagadas no cambian', async () => {
  const a = await nuevo('Cambia, Tarifa');
  const antes = await cuotasDe(admin, a.id);

  // Si no es enero, se paga el mes actual antes del cambio: queda congelado.
  const pagada = antes[INDICE_MES_ACTUAL];
  assert.equal((await admin.put(`/api/pagos/${pagada.id}`, { pago: true, medioDePago: 'Efectivo', recibidoPor: 'Matias', noVino: false })).status, 200);

  assert.equal((await admin.put(`/api/alumnos/${a.id}`, { tipoCuota: 'Becada', becaMonto: 3000 })).status, 200);
  const despues = await cuotasDe(admin, a.id);
  despues.forEach((c, i) => {
    if (i < INDICE_MES_ACTUAL) assert.equal(c.cuota, CUOTA(MESES[i]), `${c.mes}: mes pasado sin pagar conserva la tarifa anterior`);
    else if (i === INDICE_MES_ACTUAL) assert.equal(c.cuota, CUOTA(MES_ACTUAL), 'la cuota pagada sigue congelada');
    else assert.equal(c.cuota, 3000, `${c.mes}: rige desde el mes actual`);
  });
  assert.equal(despues[INDICE_MES_ACTUAL].tipoCuota, 'Normal', 'la cuota pagada conserva su tarifa');

  // Y se puede volver a Normal: lo futuro vuelve a la cuota general, con los datos de beca limpios.
  const vuelta = await admin.put(`/api/alumnos/${a.id}`, { tipoCuota: 'Normal' });
  assert.equal(vuelta.status, 200);
  assert.equal(vuelta.body.becaMonto, null);
  const final = await cuotasDe(admin, a.id);
  assert.ok(final.slice(INDICE_MES_ACTUAL + 1).every((c, i) => c.cuota === CUOTA(MESES[INDICE_MES_ACTUAL + 1 + i]) && c.tipoCuota === 'Normal'));
});

test('Una edición sin mencionar la tarifa no la toca (ni el motivo)', async () => {
  const a = await nuevo('Conserva, Tarifa', { tipoCuota: 'Becada', becaMonto: 5000, motivoCuota: 'Situación económica' });
  assert.equal((await admin.put(`/api/alumnos/${a.id}`, { categoriaDivision: 'Segunda División' })).status, 200);
  const alumno = (await admin.get(`/api/alumnos/${a.id}`)).body;
  assert.equal(alumno.tipoCuota, 'Becada');
  assert.equal(alumno.becaMonto, 5000);
  assert.equal(alumno.motivoCuota, 'Situación económica');
  assert.equal(alumno.cuotaActual, 5000);
});

test('Panel: los exentos no cuentan como "pagaron" ni "deben"', async () => {
  const panel = (await admin.get(`/api/resumenes/panel?mes=${MES_ACTUAL}`)).body.alumnos;
  assert.ok(panel.exentos >= 1);
  assert.equal(panel.pagaron + panel.deben, panel.activos, 'activos = pagaron + deben (sin exentos)');
});

test('El Ayudante ve y cambia la tarifa, pero no la cuota actual ni la deuda', async () => {
  const lista = (await ayudante.get('/api/alumnos')).body as any[];
  assert.ok(lista.length > 0);
  for (const alumno of lista) {
    for (const campo of ['cuotaActual', 'deudaTotal']) assert.equal(campo in alumno, false, `${campo} no debe llegarle al Ayudante`);
    assert.ok('tipoCuota' in alumno, 'la tarifa sí le llega');
  }

  const becado = (await admin.get('/api/alumnos')).body.find((x: any) => x.nombreCompleto === 'Becado, Fijo');
  assert.equal((await ayudante.get(`/api/alumnos/${becado.id}`)).body.becaMonto, 4000);
  const cuota = (await cuotasDe(admin, becado.id))[INDICE_MES_ACTUAL];
  const pago = await ayudante.post(`/api/pagos/${cuota.id}/registrar-pago`, { medioDePago: 'Efectivo', recibidoPor: 'Matias' });
  assert.equal(pago.status, 200);
  assert.equal(pago.body.cuota, 4000, 'cobra el monto de la beca');
  assert.equal(pago.body.tipoCuota, 'Becada');

  const cambio = await ayudante.put(`/api/alumnos/${becado.id}`, { tipoCuota: 'Exenta', becaMonto: null, motivoCuota: 'Arreglo del ayudante' });
  assert.equal(cambio.status, 200, JSON.stringify(cambio.body));
  const ahora = (await admin.get(`/api/alumnos/${becado.id}`)).body;
  assert.equal(ahora.tipoCuota, 'Exenta');
  assert.equal(ahora.motivoCuota, 'Arreglo del ayudante');
});

test('El cambio de tarifa queda en Actividad con el antes y el después', async () => {
  const a = await nuevo('Auditado, Tarifa');
  await admin.put(`/api/alumnos/${a.id}`, { tipoCuota: 'Exenta', motivoCuota: 'Colaborador' });
  // El registro de auditoría se guarda al terminar la respuesta: se espera a que aparezca.
  let registro: any;
  for (let intento = 0; intento < 40 && !registro; intento++) {
    const registros = (await admin.get('/api/auditoria?limite=50')).body;
    const lista = Array.isArray(registros) ? registros : registros.registros;
    registro = lista.find((r: any) => r.registroId === a.id && r.descripcion.includes('Cambió la cuota'));
    if (!registro) await new Promise((resolver) => setTimeout(resolver, 50));
  }
  assert.ok(registro, 'hay un registro del cambio de cuota');
  assert.match(registro.descripcion, /Normal → Exenta/);
});

test('Año nuevo: las cuotas generadas heredan la tarifa del alumno', async () => {
  const a = await nuevo('Hereda, Tarifa', { tipoCuota: 'Becada', becaPorcentaje: 0.25 });
  await admin.put('/api/configuracion/general', { anioActivo: ANIO + 1, categoriasGasto: ['Otros'] });
  const siguiente = (await admin.get(`/api/pagos?anio=${ANIO + 1}`)).body.cuotas.filter((c: any) => c.alumnoId === a.id);
  await admin.put('/api/configuracion/general', { anioActivo: ANIO, categoriasGasto: ['Otros'] });
  assert.equal(siguiente.length, 12);
  assert.ok(siguiente.every((c: any) => c.tipoCuota === 'Becada' && c.becaPorcentaje === 0.25));
});
