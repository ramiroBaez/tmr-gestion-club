// Excel "Inscripciones torneos": torneos, precios por edad, inscripciones y deuda por alumno.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { ANIO, Cliente, cargarConfiguracion, cerrarTodo, crearAlumno, vaciarBase } from './ayudantes.js';

let admin: Cliente;
let ayudante: Cliente;
const al: Record<string, string> = {};
const FUTURO = `${ANIO + 1}-03-01`;
const PASADO = `${ANIO - 1}-03-01`;

before(async () => {
  await vaciarBase();
  admin = await Cliente.como('admin');
  ayudante = await Cliente.como('ayudante');
  await cargarConfiguracion(admin);
  for (const n of ['A', 'B', 'C', 'D']) al[n] = (await crearAlumno(admin, { nombreCompleto: `Torneo, ${n}`, mesIngreso: 'Diciembre' })).id;
});
after(cerrarTodo);

const torneo = async (datos: Record<string, unknown>) => {
  const r = await admin.post('/api/torneos', { lugar: 'Club', cerrado: false, fecha: FUTURO, ...datos });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return r.body;
};
const inscribir = (cliente: Cliente, torneoId: string, alumno: string, extra: Record<string, unknown> = {}) =>
  cliente.post('/api/inscripciones', { torneoId, alumnoId: al[alumno], pagoTotal: false, ...extra });
const deTorneo = async (torneoId: string) =>
  Object.fromEntries(
    ((await admin.get(`/api/inscripciones?torneoId=${torneoId}`)).body as any[]).map((i) => [i.alumno.nombreCompleto.slice(-1), i]),
  );

test('Torneo: validaciones y permisos', async () => {
  assert.equal((await admin.post('/api/torneos', { nombre: 'X', tipoInscripcion: 'Por categoría', fecha: FUTURO, lugar: 'L', cerrado: false })).status, 400, 'Por categoría sin costo');
  assert.equal((await admin.post('/api/torneos', { nombre: 'X', tipoInscripcion: 'Otro', fecha: FUTURO, lugar: 'L', cerrado: false })).status, 400);
  assert.equal((await ayudante.post('/api/torneos', { nombre: 'X', tipoInscripcion: 'Por edad', fecha: FUTURO, lugar: 'L', cerrado: false })).status, 403);
});

test('Precios por edad y categorías de edad', async () => {
  const t = await torneo({ nombre: 'Copa Edad', tipoInscripcion: 'Por edad', costoInscripcion: 10000 });
  const nuevo = (categoriaEdad: string, precio: number, precioDosCategorias?: number) =>
    admin.post('/api/torneos/precios-edad', { torneoId: t.id, categoriaEdad, precio, precioDosCategorias });
  assert.equal((await nuevo('Caballeros Sub-13', 20000, 35000)).status, 201);
  assert.equal((await nuevo('Caballeros Sub-15', 22000)).status, 201);
  assert.equal((await nuevo('Damas Sub-13', 18000)).status, 201);
  assert.equal((await nuevo('Damas Sub-13', 1)).status, 409, 'una fila por categoría y torneo');
  assert.equal((await nuevo('Inventada', 1)).status, 400, 'categoría fuera de la lista');
  assert.equal((await ayudante.post('/api/torneos/precios-edad', { torneoId: t.id, categoriaEdad: 'Damas Sub-15', precio: 1 })).status, 403);

  const categorias = (await admin.get('/api/torneos/categorias-edad')).body as string[];
  const r = await admin.put('/api/torneos/categorias-edad', { categorias: [...categorias, 'Mixto Libre', 'Mixto Libre'] });
  assert.equal(r.status, 200);
  assert.equal(r.body.filter((c: string) => c === 'Mixto Libre').length, 1);
  assert.equal((await nuevo('Mixto Libre', 5000)).status, 201, 'categoría nueva disponible');
});

test('Inscripción: monto según tipo y categorías (con y sin precio combinado)', async () => {
  const t = (await admin.get('/api/torneos')).body.find((x: any) => x.nombre === 'Copa Edad');
  assert.equal((await inscribir(ayudante, t.id, 'A', { categoriaEdad1: 'Caballeros Sub-13', categoriaEdad2: 'Caballeros Sub-15' })).status, 201, 'el Ayudante inscribe');
  await inscribir(admin, t.id, 'B', { categoriaEdad1: 'Caballeros Sub-15', categoriaEdad2: 'Damas Sub-13' });
  await inscribir(admin, t.id, 'C');
  await inscribir(admin, t.id, 'D', { categoriaEdad1: 'Damas Sub-9' });
  const i = await deTorneo(t.id);
  assert.equal(i.A.montoAPagar, 35000, 'precio 2 categorías');
  assert.equal(i.B.montoAPagar, 40000, '22000 + 18000');
  assert.equal(i.C.montoAPagar, 10000);
  assert.equal(i.C.estado, 'Falta categoría');
  assert.equal(i.D.montoAPagar, 10000, 'sin precio para esa edad: costo del torneo');
  assert.equal(i.D.estado, 'Pendiente');

  const misma = await inscribir(admin, t.id, 'D', { categoriaEdad1: 'Damas Sub-13', categoriaEdad2: 'Damas Sub-13' });
  assert.equal(misma.status, 400);
  const sinPrimera = await admin.put(`/api/inscripciones/${i.D.id}`, { torneoId: t.id, alumnoId: al.D, pagoTotal: false, categoriaEdad2: 'Damas Sub-13' });
  assert.equal(sinPrimera.status, 400, '2ª sin 1ª');
});

test('Inscripción "Por categoría": pagos, monto congelado al primer pago, duplicados', async () => {
  const t = await torneo({ nombre: 'Grand Slam', tipoInscripcion: 'Por categoría', costoInscripcion: 32000 });
  const pagoTodo = await inscribir(admin, t.id, 'A', { pagoTotal: true, categoriaEdad1: 'Damas Sub-13' });
  assert.equal(pagoTodo.body.estado, 'Pagado');
  assert.equal(pagoTodo.body.categoriaEdad1, null, 'Por categoría no lleva categoría de edad');
  assert.ok(pagoTodo.body.fechaPago, 'fecha completada con hoy');
  await inscribir(admin, t.id, 'B', { pagoParcial: 10000 });
  await inscribir(admin, t.id, 'C');
  assert.equal((await inscribir(admin, t.id, 'A')).status, 409, 'alumno repetido');
  assert.equal((await inscribir(admin, t.id, 'D', { pagoParcial: 40000 })).status, 400, 'parcial mayor al monto');

  await admin.put(`/api/torneos/${t.id}`, { nombre: t.nombre, tipoInscripcion: 'Por categoría', fecha: t.fecha, lugar: t.lugar, costoInscripcion: 35000, cerrado: false });
  const i = await deTorneo(t.id);
  assert.equal(i.A.montoAPagar, 32000, 'pagó todo: congelado');
  assert.equal(i.B.montoAPagar, 32000, 'pago parcial: congelado');
  assert.equal(i.B.saldo, 22000);
  assert.equal(i.B.estado, 'Parcial');
  assert.equal(i.C.montoAPagar, 35000, 'sin pagos: sigue al torneo');

  const resumen = (await admin.get('/api/torneos')).body.find((x: any) => x.id === t.id);
  assert.deepEqual(
    { anotados: resumen.anotados, pagaron: resumen.pagaron, recaudado: resumen.recaudado, porCobrar: resumen.porCobrar, estado: resumen.estado },
    { anotados: 3, pagaron: 1, recaudado: 42000, porCobrar: 57000, estado: 'Activo' },
  );

  // Completar el parcial hasta el monto lo pasa a Pagado.
  const completo = await admin.put(`/api/inscripciones/${i.B.id}`, { torneoId: t.id, alumnoId: al.B, pagoTotal: false, pagoParcial: 32000 });
  assert.equal(completo.body.estado, 'Pagado');
});

test('Torneo cerrado: no inscribe gente nueva pero se puede seguir cobrando', async () => {
  const t = (await admin.get('/api/torneos')).body.find((x: any) => x.nombre === 'Grand Slam');
  await admin.put(`/api/torneos/${t.id}`, { nombre: t.nombre, tipoInscripcion: t.tipoInscripcion, fecha: t.fecha, lugar: t.lugar, costoInscripcion: t.costoInscripcion, cerrado: true });
  assert.equal((await inscribir(admin, t.id, 'D')).status, 400);
  const c = (await deTorneo(t.id)).C;
  const pago = await admin.put(`/api/inscripciones/${c.id}`, { torneoId: t.id, alumnoId: al.C, pagoTotal: true, fechaPago: `${ANIO}-01-15` });
  assert.equal(pago.status, 200);
  assert.equal(pago.body.estado, 'Pagado');
  assert.equal(pago.body.fechaPago, `${ANIO}-01-15`);
  assert.equal(pago.body.torneoActivo, false);
  assert.equal((await admin.get('/api/torneos')).body.find((x: any) => x.id === t.id).estado, 'Cerrado');
});

test('Torneo pasado y todo cobrado → "Listo para cerrar"; no se borra si tiene pagos', async () => {
  const t = await torneo({ nombre: 'Copa Vieja', tipoInscripcion: 'Por categoría', costoInscripcion: 5000, fecha: PASADO });
  await inscribir(admin, t.id, 'A', { pagoTotal: true });
  assert.equal((await admin.get('/api/torneos')).body.find((x: any) => x.id === t.id).estado, 'Listo para cerrar');
  assert.equal((await admin.delete(`/api/torneos/${t.id}`)).status, 409);

  const vacio = await torneo({ nombre: 'Sin pagos', tipoInscripcion: 'Por categoría', costoInscripcion: 5000 });
  await inscribir(admin, vacio.id, 'A');
  assert.equal((await admin.delete(`/api/torneos/${vacio.id}`)).status, 204, 'sin pagos: se borra con sus inscripciones');
});

test('Alumnos: torneos anotados/pagados y deuda separada por concepto', async () => {
  const alumnos = (await admin.get('/api/alumnos')).body as any[];
  const d = alumnos.find((a) => a.id === al.D);
  // D: Copa Edad pendiente 10000. Cuotas: empezó en diciembre (sin deuda salvo que hoy sea diciembre).
  assert.equal(d.torneosAnotados, 1);
  assert.equal(d.torneosPagados, 0);
  assert.equal(d.debeTorneos, 10000);
  assert.equal(d.deudaTotal, d.debeCuotas + d.debeClases + d.debeTorneos);
  const a = alumnos.find((x) => x.id === al.A);
  assert.equal(a.torneosAnotados, 3);
  assert.equal(a.torneosPagados, 2);
  assert.equal(a.debeTorneos, 35000, 'solo la Copa Edad');
  assert.equal((await admin.delete(`/api/alumnos/${al.A}`)).status, 409, 'con inscripciones no se borra');
});
