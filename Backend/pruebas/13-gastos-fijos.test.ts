// Gastos fijos: se generan solos todos los meses y un cambio de monto sigue en los meses sin tocar.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Cliente, MESES, cargarConfiguracion, cerrarTodo, vaciarBase } from './ayudantes.js';

let admin: Cliente;
before(async () => {
  await vaciarBase();
  admin = await Cliente.como('admin');
  await cargarConfiguracion(admin);
});
after(cerrarTodo);

const INDICE_ACTUAL = new Date().getMonth();
const delFijo = async (id: string) =>
  ((await admin.get('/api/gastos')).body as any[])
    .filter((g) => g.gastoFijoId === id)
    .sort((a, b) => MESES.indexOf(a.mes) - MESES.indexOf(b.mes));

test('Gasto fijo nuevo: genera los meses desde el actual hasta diciembre', async () => {
  const creado = await admin.post('/api/gastos-fijos', { categoria: 'Luz', monto: 10000 });
  assert.equal(creado.status, 201);
  const meses = await delFijo(creado.body.id);
  assert.deepEqual(meses.map((g) => g.mes), MESES.slice(INDICE_ACTUAL));
  assert.ok(meses.every((g) => g.monto === 10000 && g.categoria === 'Luz' && !g.editadoAMano));
});

test('Cambiar el monto de un mes sigue en los meses siguientes sin tocar y en el gasto fijo', async () => {
  const fijo = (await admin.post('/api/gastos-fijos', { categoria: 'Alquiler salón', monto: 50000, desdeMes: 'Enero' })).body;
  assert.equal((await delFijo(fijo.id)).length, 12, 'desdeMes Enero genera los 12 meses');

  // Un mes futuro tocado a mano (si hay): queda como lo puso la persona.
  const meses = await delFijo(fijo.id);
  const futuros = meses.slice(INDICE_ACTUAL + 1);
  if (futuros.length >= 2) await admin.put(`/api/gastos/${futuros[1].id}`, { monto: 70000 });

  // Sube el alquiler en el mes actual.
  assert.equal((await admin.put(`/api/gastos/${meses[INDICE_ACTUAL].id}`, { monto: 60000 })).status, 200);
  const despues = await delFijo(fijo.id);
  assert.ok(despues.slice(0, INDICE_ACTUAL).every((g) => g.monto === 50000), 'meses anteriores intactos');
  assert.equal(despues[INDICE_ACTUAL].monto, 60000);
  assert.ok(despues[INDICE_ACTUAL].editadoAMano);
  despues.slice(INDICE_ACTUAL + 1).forEach((g, i) => {
    assert.equal(g.monto, futuros.length >= 2 && i === 1 ? 70000 : 60000, `${g.mes}: ${i === 1 ? 'el tocado a mano se respeta' : 'sigue el nuevo monto'}`);
  });
  const lista = (await admin.get('/api/gastos-fijos')).body as any[];
  assert.equal(lista.find((f) => f.id === fijo.id).monto, 60000, 'el monto del fijo pasa a ser el nuevo');

  // Corregir un mes pasado no propaga.
  if (INDICE_ACTUAL > 0) {
    await admin.put(`/api/gastos/${despues[0].id}`, { monto: 45000 });
    const luego = await delFijo(fijo.id);
    assert.equal(luego[0].monto, 45000);
    assert.equal(luego[1].monto === 45000, false, 'no propaga hacia adelante desde un mes pasado');
    assert.equal((await admin.get('/api/gastos-fijos')).body.find((f: any) => f.id === fijo.id).monto, 60000);
  }
});

test('Editar el gasto fijo cambia los meses sin tocar; desactivar y borrar quitan los futuros', async () => {
  const fijo = (await admin.post('/api/gastos-fijos', { categoria: 'Internet', monto: 8000 })).body;
  await admin.put(`/api/gastos-fijos/${fijo.id}`, { monto: 9000 });
  assert.ok((await delFijo(fijo.id)).every((g) => g.monto === 9000));

  await admin.put(`/api/gastos-fijos/${fijo.id}`, { activo: false });
  assert.deepEqual((await delFijo(fijo.id)).map((g) => g.mes), [MESES[INDICE_ACTUAL]], 'queda el mes actual, se quitan los siguientes');

  await admin.put(`/api/gastos-fijos/${fijo.id}`, { activo: true });
  assert.deepEqual((await delFijo(fijo.id)).map((g) => g.mes), MESES.slice(INDICE_ACTUAL), 'al reactivar se vuelven a generar');

  assert.equal((await admin.delete(`/api/gastos-fijos/${fijo.id}`)).status, 204);
  const quedan = (await admin.get('/api/gastos')).body.filter((g: any) => g.categoria === 'Internet');
  assert.deepEqual(quedan.map((g: any) => g.mes), [MESES[INDICE_ACTUAL]]);
  assert.ok(quedan.every((g: any) => g.gastoFijoId === null), 'el mes ya cargado queda como gasto común');
});

test('Los gastos fijos entran en el Panel del mes y son solo del Admin', async () => {
  const ayudante = await Cliente.como('ayudante');
  assert.equal((await ayudante.get('/api/gastos-fijos')).status, 403);
  assert.equal((await ayudante.post('/api/gastos-fijos', { categoria: 'X', monto: 1 })).status, 403);

  const panel = (await admin.get(`/api/resumenes/panel?mes=${MESES[INDICE_ACTUAL]}`)).body;
  assert.ok(panel.egresos.otrosGastos > 0, 'la luz del mes cuenta como gasto');
  assert.equal((await admin.post('/api/gastos-fijos', { categoria: '', monto: 1 })).status, 400);
  assert.equal((await admin.post('/api/gastos-fijos', { categoria: 'X', monto: -1 })).status, 400);
  assert.equal((await admin.put('/api/gastos-fijos/no-existe', { monto: 1 })).status, 404);
});
