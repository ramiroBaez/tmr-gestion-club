// Comprobantes de pago: uno por cada pago nuevo; si el pago se corrige o se deshace, se anula.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { ANIO, CUOTA, Cliente, INDICE_MES_ACTUAL, MES_ACTUAL, cargarConfiguracion, cerrarTodo, crearAlumno, iniciarServidor, prisma, vaciarBase } from './ayudantes.js';
import { pdfDeRecibo } from '../src/lib/pdfRecibo.js';
import { enviarRecibosPendientes } from '../src/lib/recibos.js';

const HOY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date());
const DIA = `${ANIO}-${String(INDICE_MES_ACTUAL + 1).padStart(2, '0')}-01`;
const fetchReal = globalThis.fetch;
const correos: any[] = [];
let brevoFalla = false;
let admin: Cliente;
let ayudante: Cliente;
let familia: Cliente;
let otra: Cliente;
let ana: string;
let beto: string;
let cuotaAna: string;

const recibos = (alumnoId = ana) => prisma.recibo.findMany({ where: { alumnoId }, include: { items: true }, orderBy: { numero: 'asc' } });
const vigentes = async (alumnoId = ana) => (await recibos(alumnoId)).filter((r) => !r.anuladoEn);
const pagar = (id: string, datos: object = {}, quien = admin) => quien.post(`/api/pagos/${id}/registrar-pago`, { medioDePago: 'Efectivo', recibidoPor: 'Matias', fechaPago: HOY, ...datos });

async function crearCuenta(alumno: string, email: string) {
  const { enlace } = (await admin.post(`/api/accesos-portal/alumnos/${alumno}/invitaciones`, { tipo: 'Tutor' })).body;
  const cliente = new Cliente(await iniciarServidor());
  assert.equal((await cliente.post('/api/portal/activar', { token: enlace.split('token=')[1], nombre: 'Mamá', email, password: 'pelota-cancha-92' })).status, 201);
  return cliente;
}

before(async () => {
  await vaciarBase();
  admin = await Cliente.como('admin');
  ayudante = await Cliente.como('ayudante');
  await cargarConfiguracion(admin);
  ana = (await crearAlumno(admin, { nombreCompleto: 'Alumna, Ana', mesIngreso: MES_ACTUAL })).id;
  beto = (await crearAlumno(admin, { nombreCompleto: 'Ajeno, Beto', mesIngreso: MES_ACTUAL })).id;
  cuotaAna = (await prisma.pagoCuota.findFirstOrThrow({ where: { alumnoId: ana, mes: MES_ACTUAL } })).id;
  familia = await crearCuenta(ana, 'mama@example.com');
  otra = await crearCuenta(beto, 'otra@example.com');
  process.env.MAIL_BREVO_API_KEY = 'clave-de-prueba';
  process.env.MAIL_FROM_EMAIL = 'club@example.com';
  globalThis.fetch = async (url, opciones) => {
    if (String(url) !== 'https://api.brevo.com/v3/smtp/email') return fetchReal(url, opciones);
    if (brevoFalla) return new Response('{"message":"rechazado"}', { status: 400 });
    correos.push(JSON.parse(String(opciones?.body)));
    return new Response('{}', { status: 201 });
  };
});
after(async () => {
  globalThis.fetch = fetchReal;
  delete process.env.MAIL_BREVO_API_KEY;
  await cerrarTodo();
});

test('Cobrar una cuota emite un solo recibo aunque se registre dos veces a la vez', async () => {
  await Promise.all([pagar(cuotaAna, {}, ayudante), pagar(cuotaAna)]);
  const [recibo, ...resto] = await vigentes();
  assert.equal(resto.length, 0);
  assert.deepEqual([recibo.numero, recibo.total, recibo.medioDePago, recibo.fecha.toISOString().slice(0, 10)], [1, CUOTA(MES_ACTUAL), 'Efectivo', HOY]);
  assert.equal(recibo.items[0].detalle, `Cuota de ${MES_ACTUAL} ${ANIO}`);
});

test('Corregir el pago anula el recibo y hace otro; guardar sin cambios no; deshacerlo solo anula', async () => {
  const guardar = (datos: object) => admin.put(`/api/pagos/${cuotaAna}`, { pago: true, noVino: false, fechaPago: HOY, medioDePago: 'Transferencia', ...datos });
  assert.equal((await guardar({})).status, 200);
  assert.equal((await guardar({})).status, 200);
  assert.deepEqual((await recibos()).map((r) => [r.numero, r.medioDePago, !!r.anuladoEn]), [[1, 'Efectivo', true], [2, 'Transferencia', false]]);

  assert.equal((await guardar({ pago: false, fechaPago: undefined, medioDePago: undefined })).status, 200);
  assert.equal((await vigentes()).length, 0);
  await pagar(cuotaAna);
  assert.deepEqual((await vigentes()).map((r) => r.numero), [3], 'los números no se reusan');
});

test('Los pagos anteriores a los recibos no generan ninguno al corregirse o deshacerse', async () => {
  const cuota = await prisma.pagoCuota.findFirstOrThrow({ where: { alumnoId: beto, mes: MES_ACTUAL } });
  await prisma.pagoCuota.update({ where: { id: cuota.id }, data: { pago: true, cuota: 5000, cobrado: 5000, fechaPago: new Date(HOY), medioDePago: 'Efectivo' } });
  await admin.put(`/api/pagos/${cuota.id}`, { pago: true, noVino: false, fechaPago: HOY, medioDePago: 'Transferencia' });
  await admin.put(`/api/pagos/${cuota.id}`, { pago: false, noVino: false });
  assert.equal((await recibos(beto)).length, 0);
});

test('Torneo en partes: un recibo por entrega, y al borrar la inscripción se anulan', async () => {
  const torneo = (await admin.post('/api/torneos', { nombre: 'Apertura', tipoInscripcion: 'Por categoría', fecha: DIA, lugar: 'Club', costoInscripcion: 9000, cerrado: false })).body;
  const base = { torneoId: torneo.id, alumnoId: beto };
  const { id } = (await admin.post('/api/inscripciones', { ...base, pagoParcial: 4000, pagoTotal: false })).body;
  assert.equal((await admin.put(`/api/inscripciones/${id}`, { ...base, pagoTotal: true, fechaPago: HOY })).status, 200);
  assert.deepEqual((await vigentes(beto)).map((r) => [r.items[0].detalle, r.total]), [['Inscripción a Apertura (pago parcial)', 4000], ['Inscripción a Apertura (saldo)', 5000]]);
  assert.equal((await admin.delete(`/api/inscripciones/${id}`)).status, 204);
  assert.equal((await vigentes(beto)).length, 0);
  assert.equal((await recibos(beto)).length, 2, 'quedan anulados, no se borran');
});

test('Una transferencia confirmada da un recibo con todo; deshacer una parte conserva el resto', async () => {
  const nueva = async () => (await admin.post('/api/clases', { fecha: DIA, alumnoId: beto, pago: false })).body.id as string;
  const [una, dos] = [await nueva(), await nueva()];
  assert.equal((await otra.post(`/api/portal/alumnos/${beto}/avisos`, { movimientos: [una, dos], fecha: HOY, numeroOperacion: '55' })).status, 201);
  assert.equal((await vigentes(beto)).length, 0, 'avisar no da recibo');
  const [aviso] = (await admin.get('/api/avisos-transferencia')).body;
  assert.equal((await admin.post(`/api/avisos-transferencia/${aviso.id}/confirmar`, {})).status, 204);
  const [recibo] = await vigentes(beto);
  assert.deepEqual([recibo.items.length, recibo.medioDePago], [2, 'Transferencia']);

  await admin.delete(`/api/clases/${una}`);
  const [queda, ...resto] = await vigentes(beto);
  assert.equal(resto.length, 0);
  assert.deepEqual([queda.items.map((i) => i.movimientoId), queda.total, queda.medioDePago], [[dos], recibo.total / 2, 'Transferencia']);
});

test('PDF: cada familia baja solo los suyos y vigentes; en el club, solo Admin y Jefe', async () => {
  const [vigente] = await vigentes();
  const anulado = (await recibos()).find((r) => r.anuladoEn)!;
  const base = await iniciarServidor();
  const estado = async (quien: Cliente, ruta: string) => (await quien.get(ruta)).status;
  assert.equal(await estado(familia, `/api/portal/recibos/${vigente.id}/pdf`), 200);
  assert.equal(await estado(familia, `/api/portal/recibos/${anulado.id}/pdf`), 404);
  assert.equal(await estado(otra, `/api/portal/recibos/${vigente.id}/pdf`), 404);
  assert.equal(await estado(new Cliente(base), `/api/portal/recibos/${vigente.id}/pdf`), 401);
  assert.equal(await estado(admin, `/api/recibos/${anulado.id}/pdf`), 200);
  assert.equal(await estado(ayudante, `/api/recibos/${vigente.id}/pdf`), 403);
  assert.equal(await estado(familia, `/api/recibos/${vigente.id}/pdf`), 401);

  const enPortal = (await familia.get(`/api/portal/alumnos/${ana}`)).body.recibos;
  assert.deepEqual(enPortal.map((r: any) => r.numero), ['000003']);
  const enFicha = (await admin.get(`/api/alumnos/${ana}/detalle`)).body.recibos;
  assert.deepEqual(enFicha.map((r: any) => r.anulado), [false, true, true]);
});

test('El PDF tiene la tabla de posiciones bien armada y escapa los textos', () => {
  const pdf = pdfDeRecibo({
    numero: 7, fecha: new Date(HOY), nombreAlumno: 'Ñandú (h), José \\ Ω', medioDePago: null, total: 40, anuladoEn: null,
    items: Array.from({ length: 40 }, (_, i) => ({ detalle: `Clase ${i}`, monto: 1 })),
  }).toString('latin1');
  assert.match(pdf, /^%PDF-1\.4/);
  assert.ok(pdf.includes('Ñandú \\(h\\), José \\\\ ?'));
  const inicio = Number(/startxref\n(\d+)/.exec(pdf)![1]);
  assert.equal(pdf.slice(inicio, inicio + 4), 'xref');
  [...pdf.matchAll(/^(\d{10}) 00000 n $/gm)].forEach((m, i) => assert.ok(pdf.slice(Number(m[1])).startsWith(`${i + 1} 0 obj`)));
  assert.ok(Number(/\/Count (\d+)/.exec(pdf)![1]) > 1, 'pasa a otra hoja');
});

test('Mail: espera unos minutos, solo a emails confirmados, una vez, y reintenta si falla', async () => {
  const luego = new Date(Date.now() + 6 * 60_000);
  assert.equal(await enviarRecibosPendientes(luego), 0, 'nadie confirmó el email');
  await prisma.cuentaPortal.updateMany({ where: { email: 'mama@example.com' }, data: { emailVerificadoEn: new Date() } });
  assert.equal(await enviarRecibosPendientes(), 0, 'recién registrado: todavía se puede deshacer');
  brevoFalla = true;
  assert.equal(await enviarRecibosPendientes(luego), 0);
  brevoFalla = false;
  assert.equal(await enviarRecibosPendientes(luego), 1);
  assert.equal(await enviarRecibosPendientes(luego), 0, 'no se repite');
  const correo = correos.filter((c) => c.subject.startsWith('Comprobante'));
  assert.deepEqual(correo.map((c) => [c.to[0].email, c.subject]), [['mama@example.com', 'Comprobante de pago 000003 de TMR']]);
  assert.match(correo[0].textContent, /no válido como factura/);
});
