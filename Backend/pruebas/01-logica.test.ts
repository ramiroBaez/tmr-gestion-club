// Fórmulas del Excel, probadas de forma aislada (sin base ni servidor).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { ANIO, INDICE_MES_ACTUAL, MESES, cerrarTodo } from './ayudantes.js';
import {
  calcularActivoEseMes,
  calcularCuotaVigente,
  calcularDesde,
  calcularEstadoPagoCuota,
} from '../src/lib/pagosCuota.js';
import { calcularEstadoClase, calcularPrecioClaseVigente, mesDeFecha } from '../src/lib/clasesSueltas.js';
import { calcularMontoAPagar, calcularPagosInscripcion, calcularResumenTorneo } from '../src/lib/torneos.js';
import { fechaExcelAIso } from '../src/scripts/lectorXlsx.js';

after(cerrarTodo);

const configuracion = {
  descuentoFamiliar: 0.15,
  cuotasMensuales: MESES.map((mes, i) => ({ mes, cuotaMensual: i < 3 ? 45000 : i < 9 ? 60000 : 65000 })),
  preciosClaseSuelta: MESES.map((mes, i) => ({ mes, precio: i >= 9 ? 12000 : 0 })),
} as never;

test('Cuota: valor del mes con y sin descuento familiar (hoja Pagos, columna Cuota)', () => {
  assert.equal(calcularCuotaVigente(configuracion, 'Enero', false), 45000);
  assert.equal(calcularCuotaVigente(configuracion, 'Enero', true), 38250);
  assert.equal(calcularCuotaVigente(configuracion, 'Abril', true), 51000);
  assert.equal(calcularCuotaVigente(configuracion, 'Octubre', true), 55250);
});

test('Cuota: tarifa exenta, becada (monto o porcentaje) y la beca reemplaza al descuento familiar', () => {
  const becaMonto = { tipoCuota: 'Becada', becaMonto: 20000, becaPorcentaje: null };
  const becaPorcentaje = { tipoCuota: 'Becada', becaMonto: null, becaPorcentaje: 0.5 };
  assert.equal(calcularCuotaVigente(configuracion, 'Enero', false, { tipoCuota: 'Exenta', becaMonto: null, becaPorcentaje: null }), 0);
  assert.equal(calcularCuotaVigente(configuracion, 'Enero', false, becaMonto), 20000, 'monto fijo');
  assert.equal(calcularCuotaVigente(configuracion, 'Abril', false, becaMonto), 20000, 'el monto fijo no sube con la cuota general');
  assert.equal(calcularCuotaVigente(configuracion, 'Enero', false, becaPorcentaje), 22500);
  assert.equal(calcularCuotaVigente(configuracion, 'Abril', false, becaPorcentaje), 30000, 'el porcentaje acompaña a la cuota general');
  assert.equal(calcularCuotaVigente(configuracion, 'Enero', true, becaPorcentaje), 22500, 'familiar + beca: no se acumulan');
  assert.equal(calcularCuotaVigente(configuracion, 'Enero', true, becaMonto), 20000);
  assert.equal(calcularCuotaVigente(configuracion, 'Enero', true, { tipoCuota: 'Normal', becaMonto: 1, becaPorcentaje: 1 }), 38250, 'Normal ignora los datos de beca');
});

test('Cuota: estado Exento (después de Pagó e Inactivo, antes de Debe)', () => {
  const base = { anio: ANIO, mes: MESES[INDICE_MES_ACTUAL], pago: false, noVino: false, activoEseMes: true, tipoCuota: 'Exenta' };
  assert.equal(calcularEstadoPagoCuota(base), 'Exento');
  assert.equal(calcularEstadoPagoCuota({ ...base, anio: ANIO + 1, mes: 'Enero' }), 'Exento', 'tampoco queda "Por vencer"');
  assert.equal(calcularEstadoPagoCuota({ ...base, noVino: true }), 'Inactivo');
  assert.equal(calcularEstadoPagoCuota({ ...base, activoEseMes: false }), 'Inactivo');
  assert.equal(calcularEstadoPagoCuota({ ...base, pago: true }), 'Pagó');
  assert.equal(calcularEstadoPagoCuota({ ...base, tipoCuota: 'Becada' }), 'Debe', 'la beca sí debe lo suyo');
});

test('Cuota: estado Pagó / Inactivo / Por vencer / Debe', () => {
  const base = { anio: ANIO, mes: MESES[INDICE_MES_ACTUAL], pago: false, noVino: false, activoEseMes: true };
  assert.equal(calcularEstadoPagoCuota({ ...base, pago: true }), 'Pagó');
  assert.equal(calcularEstadoPagoCuota({ ...base, pago: true, noVino: true }), 'Pagó', 'Pagó gana a No vino');
  assert.equal(calcularEstadoPagoCuota({ ...base, noVino: true }), 'Inactivo');
  assert.equal(calcularEstadoPagoCuota({ ...base, activoEseMes: false }), 'Inactivo');
  assert.equal(calcularEstadoPagoCuota(base), 'Debe', 'el mes en curso ya es Debe');
  assert.equal(calcularEstadoPagoCuota({ ...base, anio: ANIO + 1, mes: 'Enero' }), 'Por vencer');
  assert.equal(calcularEstadoPagoCuota({ ...base, anio: ANIO - 1, mes: 'Diciembre' }), 'Debe');
});

test('Cuota: Activo ese mes según ingreso, No vino y meses pasados', () => {
  const alumno = { id: 'x', activo: true, esFamiliar: false, anioIngreso: ANIO, mesIngreso: 'Marzo' };
  assert.equal(calcularActivoEseMes(alumno, ANIO, 'Febrero', false), false, 'antes de empezar');
  assert.equal(calcularActivoEseMes(alumno, ANIO, 'Diciembre', true), false, 'No vino fuerza No');
  assert.equal(calcularActivoEseMes(alumno, ANIO + 1, 'Enero', false), true);
  assert.equal(calcularActivoEseMes({ ...alumno, activo: false }, ANIO + 1, 'Enero', false), false, 'futuro sigue a Activo');
  assert.equal(calcularActivoEseMes({ ...alumno, activo: false }, ANIO - 1, 'Diciembre', false), false, 'antes del año de ingreso');
  assert.equal(
    calcularActivoEseMes({ ...alumno, activo: false, anioIngreso: ANIO - 1 }, ANIO - 1, 'Diciembre', false),
    true,
    'meses pasados sin valor previo: el Excel no mira Activo',
  );
});

test('Alumno: columna Desde', () => {
  const todos = (inactivos: string[]) => MESES.map((mes) => ({ mes, activoEseMes: !inactivos.includes(mes) }));
  assert.equal(calcularDesde({ activo: false }, todos([]), ANIO), null, 'vacío si no está activo');
  assert.equal(calcularDesde({ activo: true }, todos([]), ANIO), 'Enero');
  assert.equal(calcularDesde({ activo: true }, todos(['Enero']), ANIO - 1), 'Febrero');
  assert.equal(calcularDesde({ activo: true }, todos(['Enero', 'Febrero', 'Marzo']), ANIO - 1), 'Abril');
  // Año en curso: tope en el mes actual (no mira meses inactivos posteriores).
  if (INDICE_MES_ACTUAL < 11) assert.equal(calcularDesde({ activo: true }, todos(['Diciembre']), ANIO), 'Enero');
  assert.equal(calcularDesde({ activo: true }, todos([MESES[INDICE_MES_ACTUAL]]), ANIO), MESES[INDICE_MES_ACTUAL]);
});

test('Clase suelta: mes de la fecha, precio y estado', () => {
  assert.equal(mesDeFecha('2026-10-03'), 'Octubre');
  assert.equal(mesDeFecha('2026-01-31'), 'Enero');
  assert.equal(calcularPrecioClaseVigente(configuracion, 'Octubre'), 12000);
  assert.equal(calcularEstadoClase({ pago: false }, 0), 'Falta precio en Config');
  assert.equal(calcularEstadoClase({ pago: true }, 0), 'Falta precio en Config');
  assert.equal(calcularEstadoClase({ pago: true }, 12000), 'Pagó');
  assert.equal(calcularEstadoClase({ pago: false }, 12000), 'Debe');
});

test('Inscripción: monto a pagar (fórmula de tblInscripciones)', () => {
  const porCategoria = { id: 't1', tipoInscripcion: 'Por categoría', costoInscripcion: 32000 };
  const porEdad = { id: 't2', tipoInscripcion: 'Por edad', costoInscripcion: 10000 };
  const precios = [
    { torneoId: 't2', categoriaEdad: 'A', precio: 20000, precioDosCategorias: 35000 },
    { torneoId: 't2', categoriaEdad: 'B', precio: 22000, precioDosCategorias: null },
    { torneoId: 't2', categoriaEdad: 'C', precio: 18000, precioDosCategorias: null },
  ];
  assert.equal(calcularMontoAPagar(porCategoria, 'A', null, precios), 32000, 'Por categoría: costo');
  assert.equal(calcularMontoAPagar(porEdad, 'B', null, precios), 22000, '1 categoría');
  assert.equal(calcularMontoAPagar(porEdad, 'A', 'B', precios), 35000, '2 categorías con precio combinado');
  assert.equal(calcularMontoAPagar(porEdad, 'B', 'C', precios), 40000, '2 categorías sin combinado: suma');
  assert.equal(calcularMontoAPagar(porEdad, 'Z', null, precios), 10000, 'sin fila de precio: costo');
  assert.equal(calcularMontoAPagar(porEdad, 'B', 'Z', precios), 32000, '2ª sin fila de precio: precio1 + costo');
  assert.equal(calcularMontoAPagar(porEdad, null, null, precios), 10000, 'sin categoría: costo');
  assert.equal(calcularMontoAPagar({ ...porCategoria, costoInscripcion: null }, null, null, []), 0);
});

test('Inscripción: pagado, saldo y estado', () => {
  const base = { categoriaEdad1: null, categoriaEdad2: null, montoAPagar: 0, pagoParcial: null, pagoTotal: false };
  const porCategoria = { tipoInscripcion: 'Por categoría' };
  assert.deepEqual(calcularPagosInscripcion(base, porCategoria, 32000), { pagado: 0, saldo: 32000, estado: 'Pendiente' });
  assert.deepEqual(calcularPagosInscripcion({ ...base, pagoParcial: 10000 }, porCategoria, 32000), {
    pagado: 10000,
    saldo: 22000,
    estado: 'Parcial',
  });
  assert.deepEqual(calcularPagosInscripcion({ ...base, pagoParcial: 32000 }, porCategoria, 32000), {
    pagado: 32000,
    saldo: 0,
    estado: 'Pagado',
  });
  assert.deepEqual(calcularPagosInscripcion({ ...base, pagoTotal: true, pagoParcial: 5 }, porCategoria, 32000), {
    pagado: 32000,
    saldo: 0,
    estado: 'Pagado',
  });
  assert.equal(calcularPagosInscripcion(base, { tipoInscripcion: 'Por edad' }, 10000).estado, 'Falta categoría');
  assert.equal(calcularPagosInscripcion({ ...base, categoriaEdad1: 'A' }, { tipoInscripcion: 'Por edad' }, 10000).estado, 'Pendiente');
});

test('Torneo: totales y estado Activo / Listo para cerrar / Cerrado', () => {
  const pasado = new Date(`${ANIO - 1}-06-01`);
  const futuro = new Date(`${ANIO + 1}-06-01`);
  const pagada = { pagado: 100, saldo: 0, estado: 'Pagado' as const };
  const debe = { pagado: 0, saldo: 50, estado: 'Pendiente' as const };
  assert.deepEqual(calcularResumenTorneo({ fecha: futuro, cerrado: false }, [pagada, debe]), {
    anotados: 2,
    pagaron: 1,
    recaudado: 100,
    porCobrar: 50,
    estado: 'Activo',
  });
  assert.equal(calcularResumenTorneo({ fecha: pasado, cerrado: false }, [pagada]).estado, 'Listo para cerrar');
  assert.equal(calcularResumenTorneo({ fecha: pasado, cerrado: false }, [pagada, debe]).estado, 'Activo', 'alguien debe');
  assert.equal(calcularResumenTorneo({ fecha: pasado, cerrado: false }, []).estado, 'Activo', 'sin anotados');
  assert.equal(calcularResumenTorneo({ fecha: futuro, cerrado: true }, [debe]).estado, 'Cerrado');
});

test('Importador: fechas de Excel', () => {
  assert.equal(fechaExcelAIso('46302'), '2026-10-07');
  assert.equal(fechaExcelAIso('45658'), '2025-01-01');
  assert.equal(fechaExcelAIso(null), null);
  assert.equal(fechaExcelAIso('abc'), null);
});
