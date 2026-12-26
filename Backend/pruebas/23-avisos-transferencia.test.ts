// "Ya transferí": la familia avisa, y la deuda cambia recién cuando Admin o Jefe confirman.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { ANIO, CUOTA, Cliente, INDICE_MES_ACTUAL, MES_ACTUAL, cargarConfiguracion, cerrarTodo, crearAlumno, iniciarServidor, prisma, vaciarBase } from './ayudantes.js';
import { borrarFotosVencidas } from '../src/lib/avisosTransferencia.js';
import { enviarRecordatorios } from '../src/lib/recordatorios.js';

const HOY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date());
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(150_000, 7)]);
const fetchReal = globalThis.fetch;
let correos: any[] = [];
let admin: Cliente;
let ayudante: Cliente;
let familia: Cliente;
let ana: string;
let beto: string;

before(async () => {
  await vaciarBase();
  admin = await Cliente.como('admin');
  ayudante = await Cliente.como('ayudante');
  await cargarConfiguracion(admin);
  // Ingresan este mes: deben una sola cuota.
  ana = (await crearAlumno(admin, { nombreCompleto: 'Alumna, Ana', mesIngreso: MES_ACTUAL })).id;
  beto = (await crearAlumno(admin, { nombreCompleto: 'Ajeno, Beto', mesIngreso: MES_ACTUAL })).id;
  const { body } = await admin.post(`/api/accesos-portal/alumnos/${ana}/invitaciones`, { tipo: 'Tutor' });
  familia = new Cliente(await iniciarServidor());
  const alta = await familia.post('/api/portal/activar', { token: body.enlace.split('token=')[1], nombre: 'Mamá', email: 'mama@example.com', password: 'pelota-cancha-92' });
  assert.equal(alta.status, 201, JSON.stringify(alta.body));
});
after(async () => {
  globalThis.fetch = fetchReal;
  delete process.env.MAIL_BREVO_API_KEY;
  await cerrarTodo();
});

const ver = async () => (await familia.get(`/api/portal/alumnos/${ana}`)).body;
const avisar = (datos: object, alumno = ana) => familia.post(`/api/portal/alumnos/${alumno}/avisos`, { fecha: HOY, numeroOperacion: '123', ...datos });
const enClub = async () => (await admin.get('/api/avisos-transferencia')).body as any[];
const deuda = async () => (await admin.get(`/api/alumnos/${ana}`)).body.deudaTotal;

test('Valida lo que se avisa y no deja avisar por otros', async () => {
  const [cuota] = (await ver()).pendientes;
  assert.equal(cuota.enRevision, false);
  const movimientos = [cuota.id];
  assert.equal((await avisar({ movimientos: [] })).status, 400);
  assert.equal((await avisar({ movimientos, numeroOperacion: ' ' })).status, 400, 'ni número ni foto');
  assert.equal((await avisar({ movimientos, fecha: `${ANIO + 1}-12-31` })).status, 400, 'fecha futura');
  assert.equal((await avisar({ movimientos, foto: Buffer.from('<svg onload=alert(1)>').toString('base64') })).status, 400, 'no es JPEG');
  assert.equal((await avisar({ movimientos }, beto)).status, 404, 'alumno ajeno');
  const ajena = await prisma.pagoCuota.findFirstOrThrow({ where: { alumnoId: beto, mes: MES_ACTUAL } });
  assert.equal((await avisar({ movimientos: [ajena.id] })).status, 409, 'cuota ajena');
  assert.equal((await new Cliente(await iniciarServidor()).post(`/api/portal/alumnos/${ana}/avisos`, { movimientos })).status, 401);
  assert.equal(await prisma.avisoTransferencia.count(), 0);
});

test('Avisar no cambia la deuda; dos avisos simultáneos por lo mismo, solo uno entra; se puede retirar', async () => {
  const [cuota] = (await ver()).pendientes;
  const antes = await deuda();
  const estados = (await Promise.all([avisar({ movimientos: [cuota.id] }), avisar({ movimientos: [cuota.id] })])).map((r) => r.status);
  assert.deepEqual(estados.sort(), [201, 409]);
  assert.equal(await deuda(), antes);
  const visto = await ver();
  assert.equal(visto.pendientes[0].enRevision, true);
  assert.equal(visto.totalPendiente, antes);
  assert.equal(visto.avisos[0].estado, 'En revisión');
  const cobrar = (await ayudante.get('/api/resumenes/cobrar')).body.deudores;
  assert.deepEqual(cobrar.map((d: any) => d.cuotaEnRevision).sort(), [false, true]);

  assert.equal((await familia.delete(`/api/portal/avisos/${visto.avisos[0].id}`)).status, 204);
  assert.equal((await ver()).pendientes[0].enRevision, false);
  assert.equal((await enClub()).length, 0);
});

test('Solo Admin y Jefe ven y resuelven los avisos', async () => {
  const [cuota] = (await ver()).pendientes;
  const { id } = (await avisar({ movimientos: [cuota.id], numeroOperacion: null, foto: JPEG.toString('base64') })).body;
  for (const r of [await ayudante.get('/api/avisos-transferencia'), await ayudante.get(`/api/avisos-transferencia/${id}/foto`), await ayudante.post(`/api/avisos-transferencia/${id}/confirmar`, {})]) {
    assert.equal(r.status, 403);
  }
  assert.equal((await familia.post(`/api/avisos-transferencia/${id}/confirmar`, {})).status, 401, 'la familia no se confirma sola');
  assert.equal((await (await Cliente.como('jefe')).get('/api/avisos-transferencia')).status, 200);
  const [aviso] = await enClub();
  assert.equal(aviso.tieneFoto, true);
  assert.ok(!('foto' in aviso));

  const base = await iniciarServidor();
  const login = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nombreUsuario: 'admin', password: 'clave' }) });
  const foto = await fetch(`${base}/api/avisos-transferencia/${id}/foto`, { headers: { Cookie: login.headers.get('set-cookie')!.split(';')[0] } });
  assert.equal(foto.headers.get('content-type'), 'image/jpeg');
  assert.ok(Buffer.from(await foto.arrayBuffer()).equals(JPEG));
});

test('Rechazar pide un motivo, que ve la familia, y se puede volver a avisar', async () => {
  const [{ id }] = await enClub();
  assert.equal((await admin.post(`/api/avisos-transferencia/${id}/rechazar`, { motivo: ' ' })).status, 400);
  assert.equal((await admin.post(`/api/avisos-transferencia/${id}/rechazar`, { motivo: 'No aparece en la cuenta' })).status, 204);
  const visto = await ver();
  assert.equal(visto.avisos[0].motivoRechazo, 'No aparece en la cuenta');
  assert.equal(visto.pendientes[0].enRevision, false);
  assert.equal((await avisar({ movimientos: [visto.pendientes[0].id], numeroOperacion: '555' })).status, 201);
  assert.deepEqual((await ver()).avisos.map((a: any) => a.estado), ['En revisión'], 'el rechazo anterior ya no se muestra');
  assert.equal((await familia.delete(`/api/portal/avisos/${id}`)).status, 409, 'uno resuelto no se retira');
});

test('El recordatorio no reclama lo que está en revisión', async () => {
  process.env.MAIL_BREVO_API_KEY = 'clave-de-prueba';
  process.env.MAIL_FROM_EMAIL = 'club@example.com';
  globalThis.fetch = async (url, opciones) => {
    if (String(url) !== 'https://api.brevo.com/v3/smtp/email') return fetchReal(url, opciones);
    correos.push(JSON.parse(String(opciones?.body)));
    return new Response('{}', { status: 201 });
  };
  await prisma.cuentaPortal.updateMany({ data: { emailVerificadoEn: new Date() } });
  await prisma.configuracionGeneral.updateMany({ data: { recordatoriosActivos: true } });
  const cinco = new Date(`${ANIO + 1}-01-05T15:00:00Z`);
  assert.equal(await enviarRecordatorios(cinco), 0);
  assert.equal(correos.length, 0);
});

test('Confirmar registra el monto avisado aunque la cuota haya aumentado, una sola vez', async () => {
  await admin.put(`/api/configuracion/anual/${ANIO}`, {
    descuentoFamiliar: 0,
    cuotasMensuales: (await admin.get('/api/configuracion')).body.anual.cuotasMensuales.map((c: any) => ({ ...c, cuotaMensual: 99000 })),
    preciosClaseSuelta: (await admin.get('/api/configuracion')).body.anual.preciosClaseSuelta.map((c: any) => ({ ...c, precio: 2000 })),
  });
  const [{ id }] = await enClub();
  const estados = (await Promise.all([1, 2].map(() => admin.post(`/api/avisos-transferencia/${id}/confirmar`, {})))).map((r) => r.status);
  assert.deepEqual(estados.sort(), [204, 409]);
  const cuota = await prisma.pagoCuota.findFirstOrThrow({ where: { alumnoId: ana, mes: MES_ACTUAL } });
  assert.deepEqual([cuota.pago, cuota.medioDePago, cuota.cobrado, cuota.fechaPago?.toISOString().slice(0, 10)], [true, 'Transferencia', CUOTA(MES_ACTUAL), HOY]);
  assert.equal(await deuda(), 0);
  let registro = null;
  for (let i = 0; i < 40 && !registro; i++) {
    registro = await prisma.registroAuditoria.findFirst({ where: { accion: 'Confirmar transferencia' } });
    if (!registro) await new Promise((listo) => setTimeout(listo, 50));
  }
  assert.match(registro!.descripcion!, /Alumna, Ana/);
});

test('Clase y saldo de un torneo juntos: si algo ya se pagó de otra forma, no se registra nada', async () => {
  const dia = `${ANIO}-${String(INDICE_MES_ACTUAL + 1).padStart(2, '0')}-01`;
  const clase = (await admin.post('/api/clases', { fecha: dia, alumnoId: ana, pago: false })).body;
  const torneo = (await admin.post('/api/torneos', { nombre: 'Apertura', tipoInscripcion: 'Por categoría', fecha: dia, lugar: 'Club', costoInscripcion: 9000, cerrado: false })).body;
  const inscripcion = (await admin.post('/api/inscripciones', { torneoId: torneo.id, alumnoId: ana, pagoParcial: 4000, pagoTotal: false })).body;
  const pagarClase = (pago: boolean) => admin.put(`/api/clases/${clase.id}`, { fecha: dia, alumnoId: ana, pago, medioDePago: pago ? 'Efectivo' : undefined, recibidoPor: 'Matias' });

  assert.equal((await avisar({ movimientos: [inscripcion.id, clase.id] })).status, 201);
  const [aviso] = await enClub();
  assert.equal(aviso.total, 7000, 'saldo 5000 + clase 2000');
  await pagarClase(true);
  const choque = await admin.post(`/api/avisos-transferencia/${aviso.id}/confirmar`, {});
  assert.equal(choque.status, 409);
  assert.equal((await prisma.inscripcion.findUniqueOrThrow({ where: { id: inscripcion.id } })).pagoTotal, false);
  assert.equal((await enClub()).length, 1, 'sigue en revisión');

  await pagarClase(false);
  assert.equal((await admin.post(`/api/avisos-transferencia/${aviso.id}/confirmar`, {})).status, 204);
  assert.equal(await deuda(), 0);
  const paga = await prisma.inscripcion.findUniqueOrThrow({ where: { id: inscripcion.id } });
  assert.deepEqual([paga.pagoTotal, paga.montoAPagar], [true, 9000]);
});

test('Las fotos se borran 3 meses después de resuelto el aviso, y el aviso queda', async () => {
  assert.equal(await prisma.fotoTransferencia.count(), 1);
  const avisos = await prisma.avisoTransferencia.count();
  await borrarFotosVencidas(new Date(Date.now() + 80 * 86400000));
  assert.equal(await prisma.fotoTransferencia.count(), 1);
  await borrarFotosVencidas(new Date(Date.now() + 91 * 86400000));
  assert.equal(await prisma.fotoTransferencia.count(), 0);
  assert.equal(await prisma.avisoTransferencia.count(), avisos);
});
