// Descarga a Excel: se lee el archivo con el mismo lector del importador y se compara con las pantallas.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { leerLibro, fechaExcelAIso } from '../src/scripts/lectorXlsx.js';
import { escribirLibro, crearHoja } from '../src/lib/escritorXlsx.js';
import { ANIO, Cliente, INDICE_MES_ACTUAL, MES_ACTUAL, cargarConfiguracion, cerrarTodo, crearAlumno, cuotasDe, iniciarServidor, prisma, vaciarBase } from './ayudantes.js';

let admin: Cliente;
const RARO = 'Ñandú & <Hijos>, "José"';
const FECHA = `${ANIO}-${String(INDICE_MES_ACTUAL + 1).padStart(2, '0')}-05`;
const carpeta = mkdtempSync(join(tmpdir(), 'tmr-excel-'));

before(async () => {
  await vaciarBase();
  admin = await Cliente.como('admin');
  await cargarConfiguracion(admin);
  const a = await crearAlumno(admin, { nombreCompleto: RARO, telefono: '01112345678' });
  const b = await crearAlumno(admin, { nombreCompleto: '=1+1', esFamiliar: true, anioIngreso: ANIO - 1, mesIngreso: 'Diciembre' });
  await admin.put(`/api/alumnos/${b.id}`, { tipoCuota: 'Becada', becaMonto: 3000, motivoCuota: 'dato reservado' });
  await prisma.pagoCuota.create({ data: { alumnoId: b.id, anio: ANIO - 1, mes: 'Diciembre', tipoCuota: 'Becada', becaMonto: 3000 } }); // debe del año anterior
  const cuota = (await cuotasDe(admin, a.id))[INDICE_MES_ACTUAL];
  await admin.put(`/api/pagos/${cuota.id}`, { pago: true, fechaPago: FECHA, medioDePago: 'Efectivo', recibidoPor: 'Matias', noVino: false });
  await admin.post('/api/clases', { fecha: FECHA, alumnoId: b.id, pago: false });
  const torneo = (await admin.post('/api/torneos', { nombre: 'Apertura', tipoInscripcion: 'Por categoría', fecha: `${ANIO}-12-30`, lugar: 'Club', costoInscripcion: 9000, cerrado: false })).body;
  const inscripcion = await admin.post('/api/inscripciones', { torneoId: torneo.id, alumnoId: a.id, pagoParcial: 4000, pagoTotal: false });
  assert.equal(inscripcion.status, 201, JSON.stringify(inscripcion.body));
});
after(async () => {
  rmSync(carpeta, { recursive: true, force: true });
  await cerrarTodo();
});

function abrir(archivo: Buffer) {
  const ruta = join(carpeta, 'prueba.xlsx');
  writeFileSync(ruta, archivo);
  return leerLibro(ruta);
}

// Filas de una hoja como { encabezado: valor }, hasta la primera fila sin nada en la columna A.
function filasDe(libro: ReturnType<typeof abrir>, hoja: string, columnas: number) {
  const letras = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].slice(0, columnas);
  const filas: Record<string, string | null>[] = [];
  for (let f = 2; libro.celda(hoja, `A${f}`) !== null; f++) {
    filas.push(Object.fromEntries(letras.map((l) => [libro.celda(hoja, `${l}1`)!, libro.celda(hoja, `${l}${f}`)])));
  }
  return filas;
}

async function descargar(usuario: string, cuerpo: unknown = {}) {
  const base = await iniciarServidor();
  const json = { 'Content-Type': 'application/json' };
  const login = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: json, body: JSON.stringify({ nombreUsuario: usuario, password: 'clave' }) });
  const Cookie = (login.headers.get('set-cookie') ?? '').split(';')[0];
  return fetch(`${base}/api/exportar/excel`, { method: 'POST', headers: { ...json, Cookie }, body: JSON.stringify(cuerpo) });
}

test('Solo Admin y Jefe, y con un año válido', async () => {
  assert.equal((await (await Cliente.como(null)).post('/api/exportar/excel', {})).status, 401);
  assert.equal((await descargar('ayudante')).status, 403);
  assert.equal((await descargar('jefe')).status, 200);
  assert.equal((await descargar('admin', { anio: 1990 })).status, 400);
  assert.equal((await descargar('admin', { anio: 9999 })).status, 400);
});

test('Los números coinciden con las pantallas', async () => {
  const r = await descargar('admin');
  assert.match(r.headers.get('content-disposition') ?? '', new RegExp(`tmr-${ANIO}\\.xlsx`));
  const libro = abrir(Buffer.from(await r.arrayBuffer()));

  const resumen = (await admin.get('/api/resumenes/resumen-anual')).body;
  const filasResumen = filasDe(libro, `Resumen ${ANIO}`, 7);
  assert.equal(filasResumen.length, 13);
  assert.equal(filasResumen[12].Mes, 'TOTAL AÑO');
  assert.equal(Number(filasResumen[12].Ingresos), resumen.totalAnual.ingresos);
  assert.equal(Number(filasResumen[12]['Por cobrar']), resumen.totalAnual.porCobrar);

  const alumnos = (await admin.get('/api/alumnos')).body as any[];
  const filasAlumnos = filasDe(libro, 'Alumnos', 15);
  assert.equal(filasAlumnos.length, alumnos.length);
  const deudas = filasDe(libro, 'Deudas', 6);
  for (const alumno of alumnos) {
    const fila = filasAlumnos.find((f) => f.Alumno === alumno.nombreCompleto);
    assert.ok(fila, `falta ${alumno.nombreCompleto}`);
    assert.equal(Number(fila['Deuda total']), alumno.deudaTotal);
    const suma = deudas.filter((d) => d.Alumno === alumno.nombreCompleto).reduce((t, d) => t + Number(d.Debe), 0);
    assert.equal(suma, alumno.deudaTotal, 'la hoja Deudas suma lo mismo');
  }
  assert.equal(filasAlumnos.find((f) => f.Alumno === RARO)!.Teléfono, '01112345678', 'no pierde el cero');
  assert.ok(deudas.some((d) => d.Detalle === `Cuota de Diciembre ${ANIO - 1}`), 'incluye deudas de otros años');
  assert.ok(deudas.some((d) => d.Detalle === 'Saldo de Apertura' && Number(d.Debe) === 5000));

  const cuotas = filasDe(libro, `Cuotas ${ANIO}`, 8);
  assert.equal(cuotas.length, 24);
  const pagada = cuotas.find((c) => c.Alumno === RARO && c.Mes === MES_ACTUAL)!;
  assert.equal(pagada.Estado, 'Pagó');
  assert.equal(fechaExcelAIso(pagada['Fecha de pago']), FECHA);
});

test('El motivo de la beca no sale en el archivo y la descarga queda en Actividad', async () => {
  const libro = abrir(Buffer.from(await (await descargar('admin')).arrayBuffer()));
  const encabezados = [...'ABCDEFGHIJKLMNOPQRST'].map((l) => libro.celda('Alumnos', `${l}1`));
  assert.ok(!encabezados.some((e) => e && /motivo/i.test(e)));
  assert.ok(filasDe(libro, 'Alumnos', 15).every((f) => !Object.values(f).includes('dato reservado')));

  let registro = null;
  for (let i = 0; i < 20 && !registro; i++) {
    registro = await prisma.registroAuditoria.findFirst({ where: { accion: 'Descargar', nombreUsuario: 'admin' } });
    if (!registro) await new Promise((listo) => setTimeout(listo, 50));
  }
  assert.equal(registro?.seccion, 'Descargas');
});

test('Los caracteres de control no rompen el archivo y una hoja vacía es válida', () => {
  const libro = abrir(escribirLibro([
    crearHoja('A', [{ encabezado: 'Texto', valor: (t: string) => t }], ['a\u0001b\u000b']),
    crearHoja('Vacía', [{ encabezado: 'Nada', valor: () => null }], []),
  ]));
  assert.equal(libro.celda('A', 'A2'), 'ab');
  assert.equal(libro.celda('Vacía', 'A1'), 'Nada');
});
