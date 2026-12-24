// Importa los dos Excels en la base de pruebas y compara los totales del sistema contra los valores
// que el propio Excel tiene calculados y guardados (no contra números fijos: el Excel puede cambiar).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { Cliente, cerrarTodo, prisma, vaciarBase } from './ayudantes.js';
import { leerLibro } from '../src/scripts/lectorXlsx.js';

// Con los Excel del club (solo en la compu, no van a git) se prueban esos; si no, los ficticios de ejemplos/.
const hayReales = existsSync('../Excels/Balance anual.xlsx') && existsSync('../Excels/Inscripciones torneos.xlsx');
const RUTA_BALANCE = hayReales ? '../Excels/Balance anual.xlsx' : '../ejemplos/balance-ejemplo.xlsx';
const RUTA_TORNEOS = hayReales ? '../Excels/Inscripciones torneos.xlsx' : '../ejemplos/torneos-ejemplo.xlsx';
const hayExcels = existsSync(RUTA_BALANCE) && existsSync(RUTA_TORNEOS);
const IMPORTAR = `npx tsx src/scripts/importarExcel.ts --balance "${RUTA_BALANCE}" --torneos "${RUTA_TORNEOS}"`;

let admin: Cliente;
before(async () => {
  if (!hayExcels) return;
  await vaciarBase();
  const r = spawnSync(IMPORTAR, { shell: true, env: process.env, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`El importador falló:\n${r.stdout}\n${r.stderr}`);
  admin = await Cliente.como('admin');
});
after(cerrarTodo);

const num = (v: string | null) => Number(v ?? 0) || 0;

test('Importador: cantidades iguales a las del Excel', { skip: !hayExcels }, async () => {
  const balance = leerLibro(RUTA_BALANCE);
  const torneos = leerLibro(RUTA_TORNEOS);
  const alumnos = new Set([
    ...balance.tabla('tblAlumnos').filter((a) => a['Alumno']).map((a) => a['Alumno']!.trim()),
    ...torneos.tabla('tblAlumnos').filter((a) => a['Alumno']).map((a) => a['Alumno']!.trim()),
  ]);
  assert.equal(await prisma.alumno.count(), alumnos.size);
  assert.equal(await prisma.pagoCuota.count(), balance.tabla('tblPagos').filter((p) => p['Alumno']).length);
  assert.equal(await prisma.pagoCuota.count({ where: { pago: true } }), balance.tabla('tblPagos').filter((p) => p['Alumno'] && p['Pagó'] === '1').length);
  assert.equal(await prisma.gasto.count(), balance.tabla('tblGastos').filter((g) => g['Monto']).length);
  assert.equal(await prisma.claseSuelta.count(), balance.tabla('tblClases').filter((c) => c['Fecha de la clase']).length);
  assert.equal(await prisma.torneo.count(), torneos.tabla('tblTorneos').filter((t) => t['Torneo']).length);
  assert.equal(await prisma.inscripcion.count(), torneos.tabla('tblInscripciones').filter((i) => i['Torneo']).length);
});

test('Importador: ingresos y gastos de cada mes iguales a los del Excel', { skip: !hayExcels }, async () => {
  const balance = leerLibro(RUTA_BALANCE);
  const resumen = (await admin.get('/api/resumenes/resumen-anual')).body;
  for (const m of resumen.meses) {
    const cuotas = balance.tabla('tblPagos').filter((p) => p['Mes'] === m.mes).reduce((t, p) => t + num(p['Cobrado']), 0);
    const clases = balance.tabla('tblClases').filter((c) => c['Mes'] === m.mes).reduce((t, c) => t + num(c['Cobrado']), 0);
    const gastos = balance.tabla('tblGastos').filter((g) => g['Mes'] === m.mes).reduce((t, g) => t + num(g['Monto']), 0);
    assert.equal(m.ingresos, cuotas + clases, `ingresos ${m.mes}`);
    assert.equal(m.gastos, gastos, `gastos ${m.mes}`);
  }
});

test('Importador: totales de cada torneo iguales a los del Excel', { skip: !hayExcels }, async () => {
  const torneosExcel = leerLibro(RUTA_TORNEOS).tabla('tblTorneos').filter((t) => t['Torneo']);
  const torneos = (await admin.get('/api/torneos')).body as any[];
  for (const t of torneosExcel) {
    const sistema = torneos.find((x) => x.nombre === t['Torneo']!.trim());
    assert.ok(sistema, `torneo ${t['Torneo']}`);
    assert.equal(sistema.anotados, num(t['Anotados']));
    assert.equal(sistema.pagaron, num(t['Pagaron']));
    assert.equal(sistema.recaudado, num(t['Recaudado']));
    assert.equal(sistema.porCobrar, num(t['Por cobrar']));
  }
});

test('Importador: no corre dos veces sobre la misma base', { skip: !hayExcels }, () => {
  const r = spawnSync(IMPORTAR, { shell: true, env: process.env, encoding: 'utf8' });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr + r.stdout, /ya tiene datos/);
});
