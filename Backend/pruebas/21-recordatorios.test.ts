// Recordatorios de pago por mail: cuándo salen, a quién, qué dicen y cómo se dejan de recibir.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as esperar } from 'node:timers/promises';
import { enviarRecordatorios, tandaVigente } from '../src/lib/recordatorios.js';
import { ANIO, Cliente, cargarConfiguracion, cerrarTodo, crearAlumno, iniciarServidor, prisma, vaciarBase } from './ayudantes.js';

const PASSWORD = 'pelota-cancha-92';
const dia = (d: number, hora = 12) => new Date(`${ANIO}-12-${String(d).padStart(2, '0')}T${String(hora).padStart(2, '0')}:00:00-03:00`);
const fetchReal = globalThis.fetch;
let correos: any[] = [];
let brevoFalla = false;
let admin: Cliente;
const ids: Record<string, string> = {};

const recordatorios = () => correos.filter((c) => c.subject.startsWith('Recordatorio'));
const destinatarios = () => recordatorios().map((c) => c.to[0].email).sort();
const tokenDe = (correo: any, ruta: string) => new RegExp(`/portal/${ruta}#token=([\\w.-]+)`).exec(correo.textContent)![1];
async function hasta(condicion: () => boolean) {
  for (let i = 0; i < 60 && !condicion(); i++) await esperar(50);
  assert.ok(condicion());
}

async function crearCuenta(alumno: string, tipo: 'Alumno' | 'Tutor', email: string) {
  const { enlace } = (await admin.post(`/api/accesos-portal/alumnos/${ids[alumno]}/invitaciones`, { tipo })).body;
  const cliente = new Cliente(await iniciarServidor());
  const r = await cliente.post('/api/portal/activar', { token: enlace.split('#token=')[1], nombre: 'Mamá <b>', email, password: PASSWORD });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return cliente;
}

before(async () => {
  await vaciarBase();
  process.env.MAIL_BREVO_API_KEY = 'clave-de-prueba';
  process.env.MAIL_FROM_EMAIL = 'club@example.com';
  globalThis.fetch = async (url, opciones) => {
    if (String(url) !== 'https://api.brevo.com/v3/smtp/email') return fetchReal(url, opciones);
    if (brevoFalla) return new Response('{"message":"rechazado"}', { status: 400 });
    correos.push(JSON.parse(String(opciones?.body)));
    return new Response('{}', { status: 201 });
  };
  admin = await Cliente.como('admin');
  await cargarConfiguracion(admin);
  for (const nombre of ['Ana', 'Beto', 'Caro', 'Dani']) ids[nombre] = (await crearAlumno(admin, { nombreCompleto: `Prueba, ${nombre}` })).id;
  await admin.put('/api/configuracion/transferencia', { aliasTransferencia: 'club.tmr.mp', cbuTransferencia: '', titularTransferencia: 'Club TMR' });
});
after(async () => {
  globalThis.fetch = fetchReal;
  delete process.env.MAIL_BREVO_API_KEY;
  await cerrarTodo();
});

test('Sale el 5 y el 15, con unos días de margen y en horario razonable', () => {
  assert.equal(tandaVigente(dia(4)), null);
  assert.deepEqual(tandaVigente(dia(5)), { anio: ANIO, mes: 12, tanda: 5 });
  assert.equal(tandaVigente(dia(9))?.tanda, 5);
  assert.equal(tandaVigente(dia(10)), null);
  assert.equal(tandaVigente(dia(15))?.tanda, 15);
  assert.equal(tandaVigente(dia(20)), null);
  assert.equal(tandaVigente(dia(5, 8)), null);
  assert.equal(tandaVigente(dia(5, 21)), null);
});

test('Al crear la cuenta llega el correo para confirmar el email', async () => {
  await crearCuenta('Ana', 'Alumno', 'ana@example.com');
  await crearCuenta('Beto', 'Alumno', 'beto@example.com');
  await crearCuenta('Beto', 'Tutor', 'mama@example.com');
  await crearCuenta('Caro', 'Tutor', 'mama@example.com');
  await crearCuenta('Dani', 'Alumno', 'dani@example.com');
  await hasta(() => ['ana', 'beto', 'mama', 'dani'].every((n) => correos.some((c) => c.to[0].email === `${n}@example.com`)));

  const anonimo = new Cliente(await iniciarServidor());
  assert.equal((await anonimo.post('/api/portal/confirmar-email', { token: 'x' })).status, 400);
  for (const n of ['ana', 'beto', 'mama']) {
    const token = tokenDe(correos.find((c) => c.to[0].email === `${n}@example.com`), 'confirmar-email');
    assert.equal((await anonimo.post('/api/portal/baja-recordatorios', { token })).status, 400, 'un enlace no sirve para lo otro');
    assert.equal((await anonimo.post('/api/portal/confirmar-email', { token })).status, 204);
  }
  const { accesos } = (await admin.get(`/api/accesos-portal/alumnos/${ids.Dani}`)).body;
  assert.equal(accesos[0].emailConfirmado, false);
});

test('Apagado por defecto; lo prenden Admin y Jefe', async () => {
  assert.equal(await enviarRecordatorios(dia(5)), 0);
  assert.equal((await (await Cliente.como('ayudante')).put('/api/configuracion/recordatorios', { recordatoriosActivos: true })).status, 403);
  const r = await (await Cliente.como('jefe')).put('/api/configuracion/recordatorios', { recordatoriosActivos: true });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.cuentas, { total: 4, reciben: 3, sinConfirmar: 1, dadosDeBaja: 0 });
});

test('Le llega a quien debe y confirmó su email; con tutor, solo al tutor, y una sola vez', async () => {
  assert.equal((await Promise.all([enviarRecordatorios(dia(5)), enviarRecordatorios(dia(5))])).reduce((a, b) => a + b), 2);
  assert.deepEqual(destinatarios(), ['ana@example.com', 'mama@example.com']);
  assert.equal(await enviarRecordatorios(dia(6)), 0);

  const deMama = recordatorios().find((c) => c.to[0].email === 'mama@example.com');
  assert.ok(deMama.textContent.includes('Prueba, Beto') && deMama.textContent.includes('Prueba, Caro') && !deMama.textContent.includes('Prueba, Ana'));
  assert.ok(deMama.textContent.includes('Alias: club.tmr.mp'));
  assert.ok(!deMama.htmlContent.includes('Mamá <b>'), 'el nombre va escapado');
  const { deudaTotal } = (await admin.get(`/api/alumnos/${ids.Ana}/detalle`)).body.alumno;
  const deAna = recordatorios().find((c) => c.to[0].email === 'ana@example.com');
  assert.ok(deAna.textContent.includes(`Total: ${new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(deudaTotal)}`));
});

test('El 15 solo a quien sigue debiendo y no se dio de baja', async () => {
  const token = tokenDe(recordatorios().find((c) => c.to[0].email === 'mama@example.com'), 'baja-recordatorios');
  assert.equal((await new Cliente(await iniciarServidor()).post('/api/portal/baja-recordatorios', { token })).status, 204);
  await prisma.pagoCuota.updateMany({ where: { alumnoId: ids.Ana }, data: { pago: true, medioDePago: 'Efectivo', fechaPago: new Date(), cobrado: 1 } });
  correos = [];
  assert.equal(await enviarRecordatorios(dia(15)), 0);

  const mama = new Cliente(await iniciarServidor());
  await mama.post('/api/portal/login', { email: 'mama@example.com', password: PASSWORD });
  assert.equal((await mama.get('/api/portal/me')).body.recibeRecordatorios, false);
  assert.equal((await mama.put('/api/portal/recordatorios', { recibeRecordatorios: true })).body.recibeRecordatorios, true);

  brevoFalla = true;
  assert.equal(await enviarRecordatorios(dia(15)), 0);
  brevoFalla = false;
  assert.equal(await enviarRecordatorios(dia(16)), 1, 'si falló, se reintenta');
  assert.deepEqual(destinatarios(), ['mama@example.com']);
  assert.equal((await admin.get('/api/configuracion/recordatorios')).body.ultimoEnvio.cantidad, 1);
});

test('En la demo no se manda nada, y Actividad no guarda los enlaces', async () => {
  await prisma.recordatorioPortal.deleteMany();
  process.env.DEMO_MODE = 'true';
  assert.equal(await enviarRecordatorios(dia(5)), 0);
  delete process.env.DEMO_MODE;
  await esperar(200);
  const actividad = JSON.stringify(await prisma.registroAuditoria.findMany());
  assert.ok(actividad.includes('Se mandaron 2 recordatorios') && !actividad.includes('eyJ'));
});
