// Pago de la cuota por clases (alumnos que vienen pocas veces por semana): clases × precio de la clase suelta.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  ANIO,
  CUOTA,
  Cliente,
  INDICE_MES_ACTUAL,
  MESES,
  PRECIO_CLASE,
  cargarConfiguracion,
  cerrarTodo,
  crearAlumno,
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

// Enero no tiene precio de clase en la configuración de pruebas: se usa un mes con precio.
const INDICE = INDICE_MES_ACTUAL === 0 ? 1 : INDICE_MES_ACTUAL;
const MES = MESES[INDICE];
const cuotaDe = async (alumnoId: string) => (await cuotasDe(admin, alumnoId))[INDICE];

test('Pagar por clases: la cuota pasa a valer clases × precio de la clase suelta y el mes queda saldado', async () => {
  const { id } = await crearAlumno(admin, { nombreCompleto: 'Una, Vez Por Semana' });
  const cuota = await cuotaDe(id);
  assert.equal(cuota.precioClase, PRECIO_CLASE(MES), 'la fila trae el precio de la clase para calcular en pantalla');

  const r = await admin.put(`/api/pagos/${cuota.id}`, { pago: true, medioDePago: 'Efectivo', recibidoPor: 'Matias', clasesPagadas: 4, noVino: false });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.clasesPagadas, 4);
  assert.equal(r.body.cuota, 4 * PRECIO_CLASE(MES));
  assert.equal(r.body.cobrado, 4 * PRECIO_CLASE(MES));
  assert.equal(r.body.estado, 'Pagó', 'no queda saldo de la diferencia con el mes entero');
  assert.notEqual(r.body.cuota, CUOTA(MES));

  // El ingreso entra al Panel con lo que realmente pagó.
  const panel = (await admin.get(`/api/resumenes/panel?mes=${MES}`)).body;
  assert.equal(panel.ingresos.efectivo, 4 * PRECIO_CLASE(MES));

  // Sigue congelado aunque después cambie el precio de la clase.
  await admin.put(`/api/configuracion/anual/${ANIO}`, {
    descuentoFamiliar: 0.2,
    cuotasMensuales: MESES.map((mes) => ({ mes, cuotaMensual: CUOTA(mes) })),
    preciosClaseSuelta: MESES.map((mes) => ({ mes, precio: 9999 })),
  });
  assert.equal((await cuotaDe(id)).cuota, 4 * PRECIO_CLASE(MES));
  await cargarConfiguracion(admin);
});

test('Cambiar la forma de pago: de clases a mes entero recalcula; desmarcar limpia las clases', async () => {
  const { id } = await crearAlumno(admin, { nombreCompleto: 'Cambia, Forma' });
  const cuota = await cuotaDe(id);
  await admin.put(`/api/pagos/${cuota.id}`, { pago: true, medioDePago: 'Efectivo', recibidoPor: 'Matias', clasesPagadas: 2, noVino: false });

  const entero = await admin.put(`/api/pagos/${cuota.id}`, { pago: true, medioDePago: 'Efectivo', recibidoPor: 'Matias', noVino: false });
  assert.equal(entero.body.clasesPagadas, null);
  assert.equal(entero.body.cuota, CUOTA(MES), 'pasa a mes entero');

  const clases = await admin.put(`/api/pagos/${cuota.id}`, { pago: true, medioDePago: 'Efectivo', recibidoPor: 'Matias', clasesPagadas: 3, noVino: false });
  assert.equal(clases.body.cuota, 3 * PRECIO_CLASE(MES));

  const sin = await admin.put(`/api/pagos/${cuota.id}`, { pago: false, clasesPagadas: 3, noVino: false });
  assert.equal(sin.body.clasesPagadas, null, 'sin pago no hay clases');
  assert.equal(sin.body.cobrado, 0);
  assert.equal(sin.body.cuota, CUOTA(MES), 'vuelve a mostrar la cuota completa que debe');
});

test('Validaciones: cantidad positiva y entera, y precio de la clase cargado', async () => {
  const { id } = await crearAlumno(admin, { nombreCompleto: 'Valida, Clases' });
  const cuota = await cuotaDe(id);
  for (const clasesPagadas of [0, -1, 1.5, 32]) {
    const r = await admin.put(`/api/pagos/${cuota.id}`, { pago: true, medioDePago: 'Efectivo', recibidoPor: 'Matias', clasesPagadas, noVino: false });
    assert.equal(r.status, 400, `clasesPagadas ${clasesPagadas}`);
  }
  // Enero no tiene precio de clase en Configuración: no se puede calcular.
  const enero = (await cuotasDe(admin, id))[0];
  const r = await admin.put(`/api/pagos/${enero.id}`, { pago: true, medioDePago: 'Efectivo', recibidoPor: 'Matias', clasesPagadas: 2, noVino: false });
  assert.equal(r.status, 409);
  assert.match(r.body.error, /precio de la clase suelta/);
  assert.equal((await cuotasDe(admin, id))[0].pago, false, 'no se guardó nada');
});

test('Desde Cobrar: el Ayudante registra el pago por clases y la fila de deudores trae el precio de la clase', async () => {
  const { id } = await crearAlumno(admin, { nombreCompleto: 'Cobrar, Clases' });
  const deudores = (await ayudante.get(`/api/resumenes/cobrar?mes=${MES}`)).body.deudores as any[];
  const fila = deudores.find((d) => d.alumno.id === id);
  assert.ok(fila, 'debe la cuota del mes');
  assert.equal(fila.precioClase, PRECIO_CLASE(MES));

  const r = await ayudante.post(`/api/pagos/${fila.cuotaId}/registrar-pago`, { medioDePago: 'Transferencia', clasesPagadas: 3 });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.cuota, 3 * PRECIO_CLASE(MES));
  assert.equal(r.body.clasesPagadas, 3);
  assert.ok(!(await ayudante.get(`/api/resumenes/cobrar?mes=${MES}`)).body.deudores.some((d: any) => d.alumno.id === id), 'sale de los deudores');

  // Registrar sin clases sigue siendo el mes entero.
  const otro = await crearAlumno(admin, { nombreCompleto: 'Cobrar, Entero' });
  const filaOtro = ((await ayudante.get(`/api/resumenes/cobrar?mes=${MES}`)).body.deudores as any[]).find((d) => d.alumno.id === otro.id);
  const entero = await ayudante.post(`/api/pagos/${filaOtro.cuotaId}/registrar-pago`, { medioDePago: 'Efectivo', recibidoPor: 'Matias' });
  assert.equal(entero.body.cuota, CUOTA(MES));
  assert.equal(entero.body.clasesPagadas, null);

  // Mala cantidad desde Cobrar.
  const malo = await crearAlumno(admin, { nombreCompleto: 'Cobrar, Malo' });
  const filaMalo = ((await ayudante.get(`/api/resumenes/cobrar?mes=${MES}`)).body.deudores as any[]).find((d) => d.alumno.id === malo.id);
  assert.equal((await ayudante.post(`/api/pagos/${filaMalo.cuotaId}/registrar-pago`, { medioDePago: 'Efectivo', recibidoPor: 'Matias', clasesPagadas: 0 })).status, 400);
});

test('El pago por clases queda en Actividad con la cantidad de clases', async () => {
  const { id } = await crearAlumno(admin, { nombreCompleto: 'Auditado, Clases' });
  const cuota = await cuotaDe(id);
  await admin.put(`/api/pagos/${cuota.id}`, { pago: true, medioDePago: 'Efectivo', recibidoPor: 'Matias', clasesPagadas: 5, noVino: false });
  // El registro de auditoría se guarda al terminar la respuesta: se espera a que aparezca.
  let encontrado = false;
  for (let intento = 0; intento < 40 && !encontrado; intento++) {
    const lista = (await admin.get('/api/auditoria?limite=50')).body;
    const registros = Array.isArray(lista) ? lista : lista.registros;
    encontrado = registros.some((r: any) => r.registroId === cuota.id && /por 5 clases/.test(r.descripcion));
    if (!encontrado) await new Promise((resolver) => setTimeout(resolver, 50));
  }
  assert.ok(encontrado, 'el pago por clases figura en Actividad con la cantidad');
});
