// Uso (desde Backend/): npm run importar-excel
//   Opcional: -- --balance "../Excels/Balance anual.xlsx" --torneos "../Excels/Inscripciones torneos.xlsx"
//   Opcional: -- --simular   (lee y muestra qué importaría, sin escribir en la base)
//
// Carga en la base los dos Excels de referencia para arrancar con el mismo estado. Solo corre sobre
// una base sin datos de negocio (no duplica). Decisiones aplicadas
// (acordadas con el club): teléfono opcional, cuotas pagadas sin medio → Efectivo, meses
// anteriores al primer mes con pagos sin pagar → "No vino" y división por defecto "Octava División".
try {
  process.loadEnvFile();
} catch {
  // variables ya presentes en el entorno
}

const { prisma } = await import('../lib/prisma.js');
const { obtenerConfiguracionGeneral, prepararConfiguracionAnual } = await import('../lib/configuracion.js');
const { leerLibro, fechaExcelAIso } = await import('./lectorXlsx.js');
const { VALORES_MES } = await import('../constants/mes.constants.js');
const { MEDIOS_DE_PAGO, VALORES_MEDIO_DE_PAGO } = await import('../constants/medioDePago.constants.js');
const { ESTADOS_SUELDO } = await import('../constants/estadoSueldo.constants.js');
const { CATEGORIAS_DIVISION_ALUMNO, VALORES_CATEGORIA_DIVISION_ALUMNO } = await import(
  '../constants/categoriaDivisionAlumno.constants.js'
);
const { VALORES_TIPO_INSCRIPCION_TORNEO } = await import('../constants/tipoInscripcionTorneo.constants.js');

type Mes = (typeof VALORES_MES)[number];

function argumento(nombre: string, porDefecto: string) {
  const indice = process.argv.indexOf(`--${nombre}`);
  return indice === -1 ? porDefecto : process.argv[indice + 1];
}

const simular = process.argv.includes('--simular');
const balance = leerLibro(argumento('balance', '../Excels/Balance anual.xlsx'));
const torneosLibro = leerLibro(argumento('torneos', '../Excels/Inscripciones torneos.xlsx'));

// Casillas del Excel: 1/0 o TRUE/FALSE. Listas Sí/No.
const casilla = (v: string | null) => v === '1' || v?.toUpperCase() === 'TRUE';
const siNo = (v: string | null) => v?.trim() === 'Sí';
const numero = (v: string | null) => (v === null || v.trim() === '' || Number.isNaN(Number(v)) ? null : Number(v));
const textoONull = (v: string | null) => (v && v.trim() ? v.trim() : null);
const esMes = (v: string | null): v is Mes => !!v && (VALORES_MES as readonly string[]).includes(v);
const indiceMes = (m: string) => (VALORES_MES as readonly string[]).indexOf(m);
const avisos: string[] = [];

// ---------- Lectura ----------

const anio = numero(balance.celda('Config', 'B5')) ?? new Date().getFullYear();
const descuentoFamiliar = numero(balance.celda('Config', 'B6')) ?? 0;
const cuotasMensuales = balance.tabla('tblCuotas').filter((f) => esMes(f['Mes']));
const preciosClases = balance.tabla('tblPreciosClases');
const categoriasGasto = ['H11', 'H12', 'H13', 'H14', 'H15', 'H16', 'H17', 'H18', 'H19', 'H20']
  .map((ref) => textoONull(balance.celda('Config', ref)))
  .filter((c): c is string => !!c);
const categoriasEdad = torneosLibro
  .tabla('tblCategoriasEdad')
  .map((f) => textoONull(f['Categorías de edad']))
  .filter((c): c is string => !!c);

const empleadosExcel = balance.tabla('tblEmpleados').filter((f) => textoONull(f['Empleado']));
const alumnosBalance = balance.tabla('tblAlumnos').filter((f) => textoONull(f['Alumno']));
const alumnosTorneos = new Map(
  torneosLibro
    .tabla('tblAlumnos')
    .filter((f) => textoONull(f['Alumno']))
    .map((f) => [f['Alumno']!.trim(), f]),
);
const pagosExcel = balance.tabla('tblPagos').filter((f) => textoONull(f['Alumno']) && esMes(f['Mes']));
const sueldosExcel = balance.tabla('tblSueldos').filter((f) => textoONull(f['Empleado']) && esMes(f['Mes']));
const gastosExcel = balance.tabla('tblGastos').filter((f) => numero(f['Monto']) !== null);
const clasesExcel = balance.tabla('tblClases').filter((f) => fechaExcelAIso(f['Fecha de la clase']));
const torneosExcel = torneosLibro.tabla('tblTorneos').filter((f) => textoONull(f['Torneo']));
const preciosEdadExcel = torneosLibro.tabla('tblPreciosEdad').filter((f) => textoONull(f['Torneo']));
const inscripcionesExcel = torneosLibro.tabla('tblInscripciones').filter((f) => textoONull(f['Torneo']));

// Alumnos: se unen los dos Excels por nombre (el de Balance manda; el de torneos aporta la división).
const nombresAlumnos = [
  ...new Set([...alumnosBalance.map((a) => a['Alumno']!.trim()), ...alumnosTorneos.keys()]),
];
const alumnos = nombresAlumnos.map((nombre) => {
  const deBalance = alumnosBalance.find((a) => a['Alumno']!.trim() === nombre);
  const deTorneos = alumnosTorneos.get(nombre);
  const division = textoONull(deTorneos?.['Categoría'] ?? null);
  const divisionValida = (VALORES_CATEGORIA_DIVISION_ALUMNO as readonly string[]).includes(division ?? '');
  if (!divisionValida) avisos.push(`Alumno "${nombre}": sin división en el Excel → Octava División`);
  if (!deBalance) avisos.push(`Alumno "${nombre}": solo está en el Excel de torneos → se carga inactivo`);
  const mesIngreso = deBalance?.['Empezó'];
  return {
    nombreCompleto: nombre,
    telefono: textoONull(deBalance?.['Teléfono'] ?? null) ?? textoONull(deTorneos?.['Teléfono'] ?? null),
    grupoFamiliar: textoONull(deBalance?.['Grupo familiar'] ?? null),
    esFamiliar: siNo(deBalance?.['Familiar'] ?? null),
    anioIngreso: anio,
    mesIngreso: esMes(mesIngreso ?? null) ? (mesIngreso as Mes) : VALORES_MES[0],
    activo: deBalance ? siNo(deBalance['Activo']) : false,
    categoriaDivision: divisionValida ? division! : CATEGORIAS_DIVISION_ALUMNO.OCTAVA,
  };
});

// Cuotas: "saldados sin plata" = meses anteriores al primer mes con algún pago, sin pagar → No vino.
const mesesConPagos = pagosExcel.filter((p) => casilla(p['Pagó'])).map((p) => indiceMes(p['Mes']!));
const primerMesConPagos = mesesConPagos.length ? Math.min(...mesesConPagos) : 0;
let cuotasSaldadas = 0;
const cuotas = pagosExcel.map((p) => {
  const pago = casilla(p['Pagó']);
  let medioDePago = pago ? textoONull(p['Medio de pago']) : null;
  if (pago && !(VALORES_MEDIO_DE_PAGO as readonly string[]).includes(medioDePago ?? '')) {
    avisos.push(`Cuota ${p['Mes']} de "${p['Alumno']!.trim()}": pagada sin medio de pago → Efectivo`);
    medioDePago = MEDIOS_DE_PAGO.EFECTIVO;
  }
  const saldada = !pago && indiceMes(p['Mes']!) < primerMesConPagos;
  if (saldada) cuotasSaldadas++;
  const montoCuota = pago ? (numero(p['Cuota']) ?? 0) : 0;
  return {
    alumno: p['Alumno']!.trim(),
    mes: p['Mes'] as Mes,
    pago,
    fechaPago: pago ? (fechaExcelAIso(p['Fecha de pago']) ?? `${anio}-${String(indiceMes(p['Mes']!) + 1).padStart(2, '0')}-01`) : null,
    medioDePago,
    cuota: montoCuota,
    cobrado: montoCuota,
    noVino: casilla(p['No vino']) || saldada,
    activoEseMes: saldada ? false : siNo(p['Activo ese mes']),
  };
});

// ---------- Resumen ----------

console.log(`Excel de Balance → año ${anio}, descuento familiar ${descuentoFamiliar * 100}%`);
console.log(`  ${alumnos.length} alumnos (${alumnos.filter((a) => a.activo).length} activos), ${empleadosExcel.length} empleados`);
console.log(`  ${cuotas.length} cuotas (${cuotas.filter((c) => c.pago).length} pagadas, ${cuotasSaldadas} saldadas sin plata antes de ${VALORES_MES[primerMesConPagos]})`);
console.log(`  ${sueldosExcel.length} sueldos, ${gastosExcel.length} gastos, ${clasesExcel.length} clases sueltas`);
console.log(`Excel de Torneos → ${torneosExcel.length} torneos, ${preciosEdadExcel.length} precios por edad, ${inscripcionesExcel.length} inscripciones`);

if (simular) {
  if (avisos.length) console.log(`\nAvisos (${avisos.length}):\n  - ${avisos.join('\n  - ')}`);
  console.log('\nSimulación: no se escribió nada en la base.');
  await prisma.$disconnect();
  process.exit(0);
}

// ---------- Escritura ----------

const yaHayDatos = await Promise.all([
  prisma.alumno.count(),
  prisma.empleado.count(),
  prisma.gasto.count(),
  prisma.claseSuelta.count(),
  prisma.torneo.count(),
]);
if (yaHayDatos.some((n) => n > 0)) {
  console.error('\nLa base ya tiene datos (alumnos, empleados, gastos, clases o torneos). El importador solo corre sobre una base vacía para no duplicar.');
  await prisma.$disconnect();
  process.exit(1);
}

// Configuración (fuera de la transacción: estas funciones crean el registro si no existe).
const general = await obtenerConfiguracionGeneral();
await prisma.configuracionGeneral.update({
  where: { id: general.id },
  data: {
    anioActivo: anio,
    ...(categoriasGasto.length ? { categoriasGasto } : {}),
    ...(categoriasEdad.length ? { categoriasEdadTorneo: categoriasEdad } : {}),
  },
});
const anual = await prepararConfiguracionAnual(anio);

await prisma.$transaction(
  async (tx) => {
    await tx.configuracionAnual.update({ where: { id: anual.id }, data: { descuentoFamiliar } });
    for (const mes of VALORES_MES) {
      const cuotaMensual = numero(cuotasMensuales.find((c) => c['Mes'] === mes)?.['Cuota mensual'] ?? null) ?? 0;
      const precio = numero(preciosClases.find((p) => p['Mes'] === mes)?.['Clase suelta'] ?? null) ?? 0;
      await tx.cuotaMensualConfig.update({ where: { configuracionAnualId_mes: { configuracionAnualId: anual.id, mes } }, data: { cuotaMensual } });
      await tx.precioClaseSueltaConfig.update({ where: { configuracionAnualId_mes: { configuracionAnualId: anual.id, mes } }, data: { precio } });
    }

    // Empleados + sueldos (los 12 meses de cada empleado activo, completando los que falten en el Excel).
    const idEmpleado = new Map<string, string>();
    for (const e of empleadosExcel) {
      const creado = await tx.empleado.create({
        data: {
          nombre: e['Empleado']!.trim(),
          valorHora: numero(e['Valor hora extra']) ?? 0,
          activo: siNo(e['Activo']),
        },
      });
      idEmpleado.set(creado.nombre, creado.id);
    }
    for (const s of sueldosExcel) {
      const empleadoId = idEmpleado.get(s['Empleado']!.trim());
      if (!empleadoId) {
        avisos.push(`Sueldo ${s['Mes']} de "${s['Empleado']}": el empleado no existe → se omite`);
        continue;
      }
      const empleado = empleadosExcel.find((e) => e['Empleado']!.trim() === s['Empleado']!.trim())!;
      const pagado = casilla(s['Pagado']);
      let medioDePago = pagado ? textoONull(s['Medio de pago']) : null;
      if (pagado && !(VALORES_MEDIO_DE_PAGO as readonly string[]).includes(medioDePago ?? '')) {
        avisos.push(`Sueldo ${s['Mes']} de "${s['Empleado']}": pagado sin medio de pago → Efectivo`);
        medioDePago = MEDIOS_DE_PAGO.EFECTIVO;
      }
      await tx.sueldo.upsert({
        where: { empleadoId_anio_mes: { empleadoId, anio, mes: s['Mes']! } },
        update: {},
        create: {
          empleadoId,
          anio,
          mes: s['Mes']!,
          horasTrabajadas: numero(s['Horas extra']) ?? 0,
          pagado,
          fechaPago: pagado ? new Date(fechaExcelAIso(s['Fecha de pago']) ?? `${anio}-01-01`) : null,
          medioDePago,
          valorHora: numero(empleado['Valor hora extra']) ?? 0,
          estado: pagado ? ESTADOS_SUELDO.PAGADO : ESTADOS_SUELDO.PENDIENTE,
        },
      });
    }
    for (const e of empleadosExcel.filter((e) => siNo(e['Activo']))) {
      await tx.sueldo.createMany({
        data: VALORES_MES.map((mes) => ({
          empleadoId: idEmpleado.get(e['Empleado']!.trim())!,
          anio,
          mes,
          valorHora: numero(e['Valor hora extra']) ?? 0,
          estado: ESTADOS_SUELDO.PENDIENTE,
        })),
        skipDuplicates: true,
      });
    }

    // Alumnos + cuotas.
    const idAlumno = new Map<string, string>();
    for (const a of alumnos) {
      const creado = await tx.alumno.create({ data: a });
      idAlumno.set(a.nombreCompleto, creado.id);
    }
    await tx.pagoCuota.createMany({
      data: cuotas
        .filter((c) => idAlumno.has(c.alumno))
        .map(({ alumno, fechaPago, ...c }) => ({
          ...c,
          alumnoId: idAlumno.get(alumno)!,
          anio,
          fechaPago: fechaPago ? new Date(fechaPago) : null,
        })),
      skipDuplicates: true,
    });

    // Gastos.
    for (const g of gastosExcel) {
      const fecha = fechaExcelAIso(g['Fecha']) ?? `${anio}-01-01`;
      const mes = esMes(g['Mes']) ? g['Mes']! : VALORES_MES[Number(fecha.slice(5, 7)) - 1];
      await tx.gasto.create({
        data: {
          fecha: new Date(fecha),
          mes,
          categoria: textoONull(g['Categoría']) ?? 'Otros',
          detalle: textoONull(g['Detalle']),
          monto: numero(g['Monto']) ?? 0,
        },
      });
    }

    // Clases sueltas (precio congelado solo si estaba pagada, como el resto del sistema).
    for (const c of clasesExcel) {
      const alumnoId = idAlumno.get(textoONull(c['Alumno']) ?? '');
      if (!alumnoId) {
        avisos.push(`Clase del ${fechaExcelAIso(c['Fecha de la clase'])}: alumno "${c['Alumno']}" no encontrado → se omite`);
        continue;
      }
      const fecha = fechaExcelAIso(c['Fecha de la clase'])!;
      const pago = casilla(c['Pagó']);
      let medioDePago = pago ? textoONull(c['Medio de pago']) : null;
      if (pago && !(VALORES_MEDIO_DE_PAGO as readonly string[]).includes(medioDePago ?? '')) {
        avisos.push(`Clase del ${fecha} de "${c['Alumno']}": pagada sin medio de pago → Efectivo`);
        medioDePago = MEDIOS_DE_PAGO.EFECTIVO;
      }
      const precio = pago ? (numero(c['Precio por clase']) ?? 0) : 0;
      await tx.claseSuelta.create({
        data: { alumnoId, fecha: new Date(fecha), mes: VALORES_MES[Number(fecha.slice(5, 7)) - 1], pago, medioDePago, precioPorClase: precio, cobrado: precio },
      });
    }

    // Torneos, precios por edad e inscripciones.
    const idTorneo = new Map<string, string>();
    for (const t of torneosExcel) {
      const tipo = textoONull(t['Tipo inscripción']);
      const creado = await tx.torneo.create({
        data: {
          nombre: t['Torneo']!.trim(),
          tipoInscripcion: (VALORES_TIPO_INSCRIPCION_TORNEO as readonly string[]).includes(tipo ?? '') ? tipo! : VALORES_TIPO_INSCRIPCION_TORNEO[0],
          fecha: new Date(fechaExcelAIso(t['Fecha']) ?? `${anio}-01-01`),
          lugar: textoONull(t['Lugar']) ?? '—',
          costoInscripcion: numero(t['Costo inscripción']),
          venceElPago: fechaExcelAIso(t['Vence el pago']) ? new Date(fechaExcelAIso(t['Vence el pago'])!) : null,
          cerrado: casilla(t['Cerrado']),
        },
      });
      idTorneo.set(creado.nombre, creado.id);
    }
    for (const p of preciosEdadExcel) {
      const torneoId = idTorneo.get(p['Torneo']!.trim());
      const categoriaEdad = textoONull(p['Categoría edad']);
      if (!torneoId || !categoriaEdad) {
        avisos.push(`Precio por edad de "${p['Torneo']}": torneo o categoría no encontrados → se omite`);
        continue;
      }
      await tx.precioPorEdad.create({
        data: { torneoId, categoriaEdad, precio: numero(p['Precio']) ?? 0, precioDosCategorias: numero(p['Precio 2 categorías']) },
      });
    }
    const inscriptos = new Set<string>();
    for (const i of inscripcionesExcel) {
      const torneoId = idTorneo.get(i['Torneo']!.trim());
      const alumnoId = idAlumno.get(textoONull(i['Alumno']) ?? '');
      if (!torneoId || !alumnoId) {
        avisos.push(`Inscripción de "${i['Alumno']}" en "${i['Torneo']}": torneo o alumno no encontrados → se omite`);
        continue;
      }
      if (inscriptos.has(`${torneoId}|${alumnoId}`)) {
        avisos.push(`Inscripción repetida de "${i['Alumno']}" en "${i['Torneo']}" → se carga una sola vez`);
        continue;
      }
      inscriptos.add(`${torneoId}|${alumnoId}`);
      const pagoTotal = casilla(i['Pagó todo']);
      await tx.inscripcion.create({
        data: {
          torneoId,
          alumnoId,
          categoriaEdad1: textoONull(i['1ª categoría']),
          categoriaEdad2: textoONull(i['2ª categoría']),
          montoAPagar: numero(i['Monto a pagar']) ?? 0,
          pagoTotal,
          pagoParcial: pagoTotal ? null : numero(i['Pago parcial']),
          fechaPago: pagoTotal ? new Date(fechaExcelAIso(i['Fecha de pago']) ?? `${anio}-01-01`) : null,
        },
      });
    }
  },
  { timeout: 120_000 },
);

if (avisos.length) console.log(`\nAvisos (${avisos.length}):\n  - ${avisos.join('\n  - ')}`);
console.log('\nImportación terminada.');
await prisma.$disconnect();
