// Panel del mes, Cobrar y Resumen anual (hojas derivadas del Excel de balance), con cuentas a mano.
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
  PRECIO_CLASE,
  cargarConfiguracion,
  cerrarTodo,
  crearAlumno,
  cuotasDe,
  vaciarBase,
} from './ayudantes.js';

let admin: Cliente;
const FECHA_HOY = `${ANIO}-${String(INDICE_MES_ACTUAL + 1).padStart(2, '0')}-05`;

before(async () => {
  await vaciarBase();
  admin = await Cliente.como('admin');
  await cargarConfiguracion(admin);

  // A: paga la cuota del mes en efectivo y una clase por transferencia.
  // B: familiar, no paga la cuota ni una clase. C: inactivo.
  const a = await crearAlumno(admin, { nombreCompleto: 'A, Alumno' });
  const b = await crearAlumno(admin, { nombreCompleto: 'B, Alumno', esFamiliar: true });
  await crearAlumno(admin, { nombreCompleto: 'C, Alumno', activo: false });
  const cuotaA = (await cuotasDe(admin, a.id))[INDICE_MES_ACTUAL];
  await admin.put(`/api/pagos/${cuotaA.id}`, { pago: true, medioDePago: 'Efectivo', recibidoPor: 'Matias', noVino: false });
  if (PRECIO_CLASE(MES_ACTUAL) > 0) {
    await admin.post('/api/clases', { fecha: FECHA_HOY, alumnoId: a.id, pago: true, medioDePago: 'Transferencia' });
  }
  await admin.post('/api/clases', { fecha: FECHA_HOY, alumnoId: b.id, pago: false });

  await admin.post('/api/gastos', { fecha: FECHA_HOY, mes: MES_ACTUAL, categoria: 'Alquiler cancha', monto: 40000 });
  await admin.post('/api/gastos', { fecha: FECHA_HOY, mes: MES_ACTUAL, categoria: 'Pelotas', monto: 15000 });

  const empleado = (await admin.post('/api/empleados', { nombre: 'Román', valorHora: 5000, activo: true })).body;
  const sueldo = (await admin.get('/api/sueldos')).body.find((s: any) => s.empleadoId === empleado.id && s.mes === MES_ACTUAL);
  await admin.put(`/api/sueldos/${sueldo.id}`, { horasTrabajadas: 5, extras: [{ descripcion: 'Ayudó con el torneo', monto: 10000 }], pagado: true, medioDePago: 'Efectivo' });
});
after(cerrarTodo);

const cuotaB = (mes: string) => CUOTA(mes) * (1 - DESCUENTO);

test('Panel del mes: ingresos, egresos, ganancia y alumnos', async () => {
  const p = (await admin.get(`/api/resumenes/panel?mes=${MES_ACTUAL}`)).body;
  const ingresos = CUOTA(MES_ACTUAL) + PRECIO_CLASE(MES_ACTUAL);
  assert.deepEqual(p.ingresos, { efectivo: CUOTA(MES_ACTUAL), transferencia: PRECIO_CLASE(MES_ACTUAL), total: ingresos });
  assert.deepEqual(p.egresos, { alquilerCancha: 40000, otrosGastos: 15000, sueldosPagados: 35000, total: 90000 });
  assert.equal(p.ganancia, ingresos - 90000);
  assert.deepEqual(p.alumnos, {
    activos: 2,
    exentos: 0,
    pagaron: 1,
    deben: 1,
    totalPorCobrar: cuotaB(MES_ACTUAL) + PRECIO_CLASE(MES_ACTUAL),
    sueldosPendientes: 0,
  });
  assert.equal(p.deudores.length, 1);
  assert.equal(p.deudores[0].alumno.nombreCompleto, 'B, Alumno');
});

test('Cobrar: cuota y clases impagas por separado; también para el Ayudante', async () => {
  const ayudante = await Cliente.como('ayudante');
  const c = (await ayudante.get(`/api/resumenes/cobrar?mes=${MES_ACTUAL}`)).body;
  assert.equal(c.alumnosQueDeben, 1);
  assert.deepEqual(
    c.deudores.map((d: any) => [d.alumno.nombreCompleto, d.debeCuota, d.estadoCuota, d.debeClases, d.total]),
    [['B, Alumno', cuotaB(MES_ACTUAL), 'Debe', PRECIO_CLASE(MES_ACTUAL), cuotaB(MES_ACTUAL) + PRECIO_CLASE(MES_ACTUAL)]],
  );
  assert.equal(c.totalACobrar, cuotaB(MES_ACTUAL) + PRECIO_CLASE(MES_ACTUAL));
});

test('Cobrar de un mes futuro: lista "Por vencer" (el Excel no mira la fecha en Cobrar)', { skip: INDICE_MES_ACTUAL === 11 }, async () => {
  const mes = MESES[INDICE_MES_ACTUAL + 1];
  const c = (await admin.get(`/api/resumenes/cobrar?mes=${mes}`)).body;
  assert.deepEqual(
    c.deudores.map((d: any) => [d.alumno.nombreCompleto, d.estadoCuota]),
    [
      ['A, Alumno', 'Por vencer'],
      ['B, Alumno', 'Por vencer'],
    ],
  );
});

test('Resumen anual: una fila por mes y TOTAL AÑO; Por cobrar solo cuotas de meses empezados', async () => {
  const r = (await admin.get('/api/resumenes/resumen-anual')).body;
  assert.equal(r.anio, ANIO);
  assert.deepEqual(r.meses.map((m: any) => m.mes), [...MESES]);
  r.meses.forEach((m: any, i: number) => {
    const esActual = i === INDICE_MES_ACTUAL;
    assert.equal(m.ingresos, esActual ? CUOTA(m.mes) + PRECIO_CLASE(m.mes) : 0, `ingresos ${m.mes}`);
    assert.equal(m.gastos, esActual ? 55000 : 0, `gastos ${m.mes}`);
    assert.equal(m.sueldos, esActual ? 35000 : 0, `sueldos ${m.mes}`);
    assert.equal(m.totalEgresos, m.gastos + m.sueldos);
    assert.equal(m.ganancia, m.ingresos - m.totalEgresos);
    // Meses pasados: A + B + C (C se cargó hoy y, como en el Excel, los meses pasados figuran activos).
    const esperado =
      i < INDICE_MES_ACTUAL ? CUOTA(m.mes) + cuotaB(m.mes) + CUOTA(m.mes) : esActual ? cuotaB(m.mes) : 0;
    assert.equal(m.porCobrar, esperado, `por cobrar ${m.mes}`);
  });
  const suma = (campo: string) => r.meses.reduce((t: number, m: any) => t + m[campo], 0);
  for (const campo of ['ingresos', 'gastos', 'sueldos', 'totalEgresos', 'ganancia', 'porCobrar']) {
    assert.equal(r.totalAnual[campo], suma(campo), `TOTAL AÑO ${campo}`);
  }
});

test('Resúmenes: mes o año inválido → 400', async () => {
  assert.equal((await admin.get('/api/resumenes/panel?mes=Octubrex')).status, 400);
  assert.equal((await admin.get('/api/resumenes/resumen-anual?anio=12')).status, 400);
});
