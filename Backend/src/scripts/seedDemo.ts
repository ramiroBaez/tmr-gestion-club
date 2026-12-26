// Uso (desde Backend/): ALLOW_DEMO_SEED=true npm run seed:demo
// Borra la base de la DEMO y la vuelve a llenar con datos ficticios.
//
// Tres protecciones para que nunca toque una base real:
//  1. Solo corre con ALLOW_DEMO_SEED=true.
//  2. Se niega si la base tiene algún usuario que no sea de la demo, o datos sin ningún usuario de la demo.
//  3. Muestra el servidor de la base y pide confirmación antes de escribir.
import type { Alumno } from '@prisma/client';
import type { TipoVinculoPortal } from '../constants/tipoVinculoPortal.constants.js';
import { createInterface } from 'node:readline/promises';
import bcrypt from 'bcryptjs';
import { fakerES as faker } from '@faker-js/faker';

try {
  process.loadEnvFile();
} catch {
  // variables ya presentes en el entorno
}

function salirConError(mensaje: string): never {
  console.error(mensaje);
  process.exit(1);
}

if (process.env.ALLOW_DEMO_SEED !== 'true') {
  salirConError('El seed de demo borra la base. Solo corre con ALLOW_DEMO_SEED=true (nunca en la base real).');
}
if (!process.env.DATABASE_URL) salirConError('Falta DATABASE_URL.');

const { prisma } = await import('../lib/prisma.js');
const { obtenerConfiguracionGeneral, prepararConfiguracionAnual } = await import('../lib/configuracion.js');
const { generarCuotasDelAnio, calcularCuotaVigente, calcularActivoEseMes } = await import('../lib/pagosCuota.js');
const { generarMesesDelFijo } = await import('../lib/gastosFijos.js');
const { calcularMontoAPagar } = await import('../lib/torneos.js');
const { VALORES_MES } = await import('../constants/mes.constants.js');
const { MEDIOS_DE_PAGO } = await import('../constants/medioDePago.constants.js');
const { VALORES_RECIBIDO_POR } = await import('../constants/recibidoPor.constants.js');
const { CATEGORIAS_DIVISION_ALUMNO, VALORES_CATEGORIA_DIVISION_ALUMNO } = await import(
  '../constants/categoriaDivisionAlumno.constants.js'
);
const { TIPOS_CUOTA } = await import('../constants/tipoCuota.constants.js');
const { TIPOS_INSCRIPCION_TORNEO } = await import('../constants/tipoInscripcionTorneo.constants.js');
const { TIPOS_VINCULO_PORTAL } = await import('../constants/tipoVinculoPortal.constants.js');
const { obtenerDetalleAlumno } = await import('../lib/detalleAlumno.js');
const { emitirRecibo } = await import('../lib/recibos.js');
const { crearAviso } = await import('../lib/avisosTransferencia.js');
const { ESTADOS_SUELDO } = await import('../constants/estadoSueldo.constants.js');

// Públicos a propósito: se muestran en el login de la demo (Frontend/src/constants/demo.constants.ts).
const USUARIOS_DEMO = [
  { nombreUsuario: 'admin-demo', password: 'Demo-TMR-2026', rol: 'ADMIN' },
  { nombreUsuario: 'jefe-demo', password: 'Jefe-TMR-2026', rol: 'JEFE' },
  { nombreUsuario: 'ayudante-demo', password: 'Ayuda-TMR-2026', rol: 'AYUDANTE' },
] as const;
const CUENTAS_PORTAL_DEMO = {
  alumno: { email: 'alumno-demo@example.com', password: 'Alumno-TMR-2026' },
  familia: { email: 'familia-demo@example.com', password: 'Familia-TMR-2026' },
};

// ---------- Protecciones ----------

const nombresDemo: string[] = USUARIOS_DEMO.map((u) => u.nombreUsuario);
const [usuariosAjenos, usuariosDemo, alumnosPrevios] = await Promise.all([
  prisma.usuario.count({ where: { nombreUsuario: { notIn: nombresDemo } } }),
  prisma.usuario.count({ where: { nombreUsuario: { in: nombresDemo } } }),
  prisma.alumno.count(),
]);
if (usuariosAjenos > 0 || (alumnosPrevios > 0 && usuariosDemo === 0)) {
  await prisma.$disconnect();
  salirConError('Esta base tiene usuarios o datos que no son de la demo. No se toca nada.');
}

const host = new URL(process.env.DATABASE_URL).host;
console.log(`Servidor de la base: ${host}`);
console.log('Se van a BORRAR todos los datos de esa base y cargar datos ficticios.');
const consola = createInterface({ input: process.stdin, output: process.stdout });
const respuesta = await consola.question('Escribí "si" para continuar: ');
consola.close();
if (respuesta.trim().toLowerCase() !== 'si') {
  await prisma.$disconnect();
  salirConError('Cancelado: no se escribió nada.');
}

// ---------- Borrado ----------

const tablas = await prisma.$queryRawUnsafe<{ tablename: string }[]>(
  "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'",
);
await prisma.$executeRawUnsafe(`TRUNCATE ${tablas.map((t) => `"${t.tablename}"`).join(', ')} CASCADE`);

// ---------- Carga ----------

faker.seed(2026); // siempre los mismos nombres y montos
const hoy = new Date();
const anio = hoy.getFullYear();
const mesHoy = hoy.getMonth();
const azar = (probabilidad: number) => faker.number.float() < probabilidad;
const medio = () => (azar(0.55) ? MEDIOS_DE_PAGO.TRANSFERENCIA : MEDIOS_DE_PAGO.EFECTIVO);
// Un día del mes que no quede en el futuro.
const diaDe = (indiceMes: number, desde = 1, hasta = 20) => {
  const dia = faker.number.int({ min: desde, max: hasta });
  return new Date(Date.UTC(anio, indiceMes, indiceMes === mesHoy ? Math.min(dia, hoy.getDate()) : dia));
};
let turno = 0;
const quienRecibe = (medioDePago: string | null) => (medioDePago === MEDIOS_DE_PAGO.EFECTIVO ? VALORES_RECIBIDO_POR[turno++ % VALORES_RECIBIDO_POR.length] : null);
const enDias = (dias: number) => new Date(Date.UTC(anio, mesHoy, hoy.getDate() + dias));

for (const { nombreUsuario, password, rol } of USUARIOS_DEMO) {
  await prisma.usuario.create({ data: { nombreUsuario, email: `${nombreUsuario}@example.com`, rol, passwordHash: await bcrypt.hash(password, 12) } });
}

// Configuración: la cuota y la clase suelta suben a mitad de año.
await obtenerConfiguracionGeneral();
const { id: configuracionId } = await prepararConfiguracionAnual(anio);
await prisma.configuracionAnual.update({ where: { id: configuracionId }, data: { descuentoFamiliar: 0.15 } });
for (const [i, mes] of VALORES_MES.entries()) {
  const where = { configuracionAnualId_mes: { configuracionAnualId: configuracionId, mes } };
  await prisma.cuotaMensualConfig.update({ where, data: { cuotaMensual: i < 6 ? 28000 : 33000 } });
  await prisma.precioClaseSueltaConfig.update({ where, data: { precio: i < 6 ? 7000 : 8500 } });
}
const configuracion = await prepararConfiguracionAnual(anio);

// Alumnos: 40, con grupos familiares, becas, un exento y algunos inactivos.
const FAMILIAS: Record<number, number> = { 0: 0, 1: 0, 2: 1, 3: 1, 4: 1, 5: 2, 6: 2 }; // alumno → familia
const apellidosFamilia = ['Ferreyra', 'Quiroga', 'Benítez'];
const nombresUsados = new Set<string>();
const nombreUnico = (apellido?: string) => {
  let nombre: string;
  do nombre = `${apellido ?? faker.person.lastName()}, ${faker.person.firstName()}`;
  while (nombresUsados.has(nombre));
  nombresUsados.add(nombre);
  return nombre;
};

const alumnos: Alumno[] = [];
for (let i = 0; i < 40; i++) {
  const familia = i in FAMILIAS ? apellidosFamilia[FAMILIAS[i]] : undefined;
  const becaPorcentaje = i === 8 ? 0.5 : null;
  const becaMonto = i === 9 ? 15000 : null;
  const tipoCuota = i === 10 ? TIPOS_CUOTA.EXENTA : i === 8 || i === 9 ? TIPOS_CUOTA.BECADA : TIPOS_CUOTA.NORMAL;
  alumnos.push(
    await prisma.alumno.create({
      data: {
        nombreCompleto: nombreUnico(familia),
        // Números que no existen (empiezan con 11 0000): los botones de WhatsApp no le llegan a nadie.
        telefono: i % 6 === 5 ? null : `110000${String(i).padStart(4, '0')}`,
        grupoFamiliar: familia ? `Familia ${familia}` : null,
        esFamiliar: !!familia,
        anioIngreso: anio,
        mesIngreso: VALORES_MES[i >= 34 ? Math.min(mesHoy, 2 + (i % 4)) : 0],
        activo: i !== 37 && i !== 38,
        categoriaDivision: VALORES_CATEGORIA_DIVISION_ALUMNO[i % VALORES_CATEGORIA_DIVISION_ALUMNO.length] ?? CATEGORIAS_DIVISION_ALUMNO.OCTAVA,
        tipoCuota,
        becaMonto,
        becaPorcentaje,
        motivoCuota: tipoCuota === TIPOS_CUOTA.NORMAL ? null : 'Ejemplo de la demo',
      },
    }),
  );
}
await generarCuotasDelAnio(anio);

// Cuotas: meses pasados casi todos pagados, el actual a medias, algún adelanto y algún pago por clases.
const porId = new Map(alumnos.map((a, i) => [a.id, { alumno: a, indice: i }]));
const indiceMesDe = (mes: string) => VALORES_MES.indexOf(mes as (typeof VALORES_MES)[number]);
// Orden fijo (por alumno y mes): así el azar reparte siempre igual, aunque los IDs cambien.
const cuotasDelAnio = (await prisma.pagoCuota.findMany({ where: { anio } })).sort(
  (a, b) => porId.get(a.alumnoId)!.indice - porId.get(b.alumnoId)!.indice || indiceMesDe(a.mes) - indiceMesDe(b.mes),
);
for (const cuota of cuotasDelAnio) {
  const { alumno, indice } = porId.get(cuota.alumnoId)!;
  const i = indiceMesDe(cuota.mes);
  // Los inactivos dejaron de venir hace dos meses.
  const seFue = !alumno.activo && i >= Math.max(1, mesHoy - 2);
  const noVino = seFue || (indice % 9 === 4 && i < mesHoy && azar(0.15));
  const activoEseMes = !seFue && calcularActivoEseMes(alumno, anio, cuota.mes, noVino);
  const probabilidad = i < mesHoy ? 0.93 : i === mesHoy ? 0.6 : i === mesHoy + 1 ? 0.08 : 0;
  const paga = activoEseMes && alumno.tipoCuota !== TIPOS_CUOTA.EXENTA && azar(probabilidad);
  const porClases = paga && indice % 11 === 3 ? faker.number.int({ min: 2, max: 3 }) : null;
  const precioClase = configuracion.preciosClaseSuelta.find((p) => p.mes === cuota.mes)!.precio;
  const monto = porClases ? porClases * precioClase : calcularCuotaVigente(configuracion, cuota.mes, alumno.esFamiliar, alumno);
  const fechaPago = paga ? diaDe(Math.min(i, mesHoy)) : null;
  const medioDePago = paga ? medio() : null;
  await prisma.pagoCuota.update({
    where: { id: cuota.id },
    data: {
      noVino,
      activoEseMes,
      pago: paga,
      fechaPago,
      medioDePago,
      recibidoPor: quienRecibe(medioDePago),
      cuota: paga ? monto : 0,
      cobrado: paga ? monto : 0,
      clasesPagadas: porClases,
    },
  });
}

// Clases sueltas: algunas por mes, con un par sin pagar en el mes actual.
for (let i = 0; i <= mesHoy; i++) {
  const precio = configuracion.preciosClaseSuelta.find((p) => p.mes === VALORES_MES[i])!.precio;
  for (let n = 0; n < (i === mesHoy ? 6 : 3); n++) {
    const pago = i < mesHoy || n % 3 !== 0;
    const alumnoId = alumnos[faker.number.int({ min: 0, max: 33 })].id;
    const fecha = diaDe(i, 2, 27);
    const medioDePago = pago ? medio() : null;
    await prisma.claseSuelta.create({
      data: {
        alumnoId,
        fecha,
        mes: VALORES_MES[i],
        pago,
        medioDePago,
        recibidoPor: quienRecibe(medioDePago),
        precioPorClase: pago ? precio : 0,
        cobrado: pago ? precio : 0,
      },
    });
  }
}

// Empleados con horas y extras.
for (const [n, datos] of [{ nombre: faker.person.fullName(), valorHora: 6500 }, { nombre: faker.person.fullName(), valorHora: 5200 }].entries()) {
  const empleado = await prisma.empleado.create({ data: datos });
  for (const [i, mes] of VALORES_MES.entries()) {
    const pagado = i < mesHoy;
    await prisma.sueldo.create({
      data: {
        empleadoId: empleado.id,
        anio,
        mes,
        horasTrabajadas: i <= mesHoy ? faker.number.int({ min: 24, max: 48 }) : 0,
        valorHora: datos.valorHora,
        pagado,
        fechaPago: pagado ? diaDe(i, 25, 28) : null,
        medioDePago: pagado ? medio() : null,
        estado: pagado ? ESTADOS_SUELDO.PAGADO : ESTADOS_SUELDO.PENDIENTE,
        ...(i <= mesHoy && i % 3 === n ? { extras: { create: [{ descripcion: 'Arbitraje de torneo interno', monto: 15000 }] } } : {}),
      },
    });
  }
}

// Gastos fijos (generan sus 12 meses) y variables.
for (const datos of [
  { categoria: 'Alquiler cancha', detalle: 'Alquiler del salón', monto: 250000 },
  { categoria: 'Otros', detalle: 'Luz', monto: 45000 },
]) {
  await generarMesesDelFijo(await prisma.gastoFijo.create({ data: datos }), anio);
}
const VARIABLES = [
  ['Pelotas', 'Caja de pelotas de entrenamiento', 38000],
  ['Materiales', 'Redes y soportes', 27000],
  ['Transporte', 'Viaje a torneo regional', 60000],
  ['Torneos', 'Trofeos y medallas', 42000],
] as const;
for (let i = 0; i <= mesHoy; i++) {
  const [categoria, detalle, monto] = VARIABLES[i % VARIABLES.length];
  await prisma.gasto.create({ data: { fecha: diaDe(i, 3, 26), mes: VALORES_MES[i], categoria, detalle, monto } });
}

// Torneos: uno cerrado (por categoría) y uno activo (por edad).
const cerrado = await prisma.torneo.create({
  data: {
    nombre: 'Abierto Aniversario',
    tipoInscripcion: TIPOS_INSCRIPCION_TORNEO.POR_CATEGORIA,
    fecha: enDias(-60),
    lugar: 'Sede del club',
    costoInscripcion: 12000,
    venceElPago: enDias(-65),
    cerrado: true,
  },
});
const activo = await prisma.torneo.create({
  data: {
    nombre: 'Copa de Verano',
    tipoInscripcion: TIPOS_INSCRIPCION_TORNEO.POR_EDAD,
    fecha: enDias(30),
    lugar: 'Polideportivo municipal',
    costoInscripcion: 10000,
    venceElPago: enDias(20),
  },
});
const categorias = ['Caballeros Sub-15', 'Damas Sub-15', 'Caballeros Maxi-40', 'Damas Maxi-40'];
await prisma.precioPorEdad.createMany({
  data: categorias.map((categoriaEdad, i) => ({ torneoId: activo.id, categoriaEdad, precio: 11000 + i * 500, precioDosCategorias: 18000 })),
});
const precios = await prisma.precioPorEdad.findMany({ where: { torneoId: activo.id } });
for (let i = 0; i < 26; i++) {
  const torneo = i < 14 ? cerrado : activo;
  const categoriaEdad1 = torneo === activo ? categorias[i % categorias.length] : null;
  const categoriaEdad2 = torneo === activo && i % 5 === 0 ? categorias[(i + 2) % categorias.length] : null;
  const montoAPagar = calcularMontoAPagar(torneo, categoriaEdad1, categoriaEdad2, precios);
  // Pagado, parcial o pendiente.
  const pagoTotal = torneo === cerrado ? i % 7 !== 6 : i % 3 === 0;
  const pagoParcial = !pagoTotal && i % 3 === 1 ? 5000 : null;
  await prisma.inscripcion.create({
    data: {
      torneoId: torneo.id,
      alumnoId: alumnos[i < 14 ? i : i - 8].id,
      categoriaEdad1,
      categoriaEdad2,
      montoAPagar,
      pagoTotal,
      pagoParcial,
      fechaPago: pagoTotal ? (torneo === cerrado ? enDias(-70) : enDias(-3)) : null,
    },
  });
}

// Portal de alumnos: un alumno que debe algo y una familia con dos hijos. El alias no existe.
await prisma.configuracionGeneral.updateMany({ data: { aliasTransferencia: 'club.tmr.demo', titularTransferencia: 'Club TMR (demo)' } });
const deudas = await Promise.all(alumnos.map(async (alumno) => ({ alumno, debe: (await obtenerDetalleAlumno(alumno))?.pendientes.length ?? 0 })));
const alumnoDemo = deudas.slice(11, 34).sort((a, b) => b.debe - a.debe)[0].alumno;
const crearCuentaPortal = async (cuenta: { email: string; password: string }, nombre: string, tipo: TipoVinculoPortal, hijos: typeof alumnos) =>
  prisma.cuentaPortal.create({
    data: { nombre, email: cuenta.email, emailVerificadoEn: new Date(), passwordHash: await bcrypt.hash(cuenta.password, 12), vinculos: { create: hijos.map(({ id }) => ({ alumnoId: id, tipo })) } },
  });
await crearCuentaPortal(CUENTAS_PORTAL_DEMO.alumno, alumnoDemo.nombreCompleto, TIPOS_VINCULO_PORTAL.ALUMNO, [alumnoDemo]);
const familia = await crearCuentaPortal(CUENTAS_PORTAL_DEMO.familia, 'Familia Benítez', TIPOS_VINCULO_PORTAL.TUTOR, [alumnos[5], alumnos[6]]);

// "Ya transferí": la familia avisó un pago y el club todavía no lo confirmó.
const hijoQueDebe = deudas.slice(5, 7).find((d) => d.debe > 0);
const debe = hijoQueDebe && (await obtenerDetalleAlumno(hijoQueDebe.alumno))?.pendientes[0];
if (debe) {
  await crearAviso(hijoQueDebe.alumno, familia, { movimientos: [debe.id], fecha: new Date(Date.now() - 27 * 60 * 60 * 1000).toISOString().slice(0, 10), numeroOperacion: '48201937' });
}

// Comprobantes de pago de quienes entran al portal, en orden de pago.
const conPortal = [alumnoDemo, alumnos[5], alumnos[6]];
const pagadas = await prisma.pagoCuota.findMany({ where: { alumnoId: { in: conPortal.map((x) => x.id) }, pago: true }, orderBy: [{ fechaPago: 'asc' }, { id: 'asc' }] });
for (const c of pagadas) {
  const items = [{ concepto: 'Cuota', movimientoId: c.id, detalle: `Cuota de ${c.mes} ${c.anio}`, monto: c.cobrado }];
  await prisma.$transaction((tx) => emitirRecibo(tx, { alumnoId: c.alumnoId, fecha: c.fechaPago, medioDePago: c.medioDePago, emitidoPor: 'admin-demo', items }));
}

// Actividad: algunos registros para que la página no aparezca vacía.
const usuarios = await prisma.usuario.findMany();
const de = (nombre: string) => usuarios.find((u) => u.nombreUsuario === nombre)!;
const actividad = [
  ['admin-demo', 'Ingreso', 'Ingresos', 'admin-demo ingresó a la página'],
  ['admin-demo', 'Crear', 'Alumnos', `Alta del alumno ${alumnos[39].nombreCompleto}`],
  ['ayudante-demo', 'Ingreso', 'Ingresos', 'ayudante-demo ingresó a la página'],
  ['ayudante-demo', 'Registrar pago', 'Cuotas', `Registró el pago de la cuota de ${alumnos[12].nombreCompleto}`],
  ['ayudante-demo', 'Crear', 'Clases sueltas', `Cargó una clase suelta de ${alumnos[15].nombreCompleto}`],
  ['admin-demo', 'Editar', 'Configuración', `Editó cuotas, precios de clase y descuento de ${anio}`],
  ['admin-demo', 'Crear', 'Torneos', 'Creó el torneo Copa de Verano'],
];
await prisma.registroAuditoria.createMany({
  data: actividad.map(([usuario, accion, seccion, descripcion], i) => ({
    fecha: new Date(hoy.getTime() - (actividad.length - i) * 5 * 60 * 60 * 1000),
    usuarioId: de(usuario).id,
    nombreUsuario: usuario,
    accion,
    seccion,
    descripcion,
    metodo: 'POST',
    ruta: '/api/demo',
    estado: 200,
  })),
});

const [a, p, t, ins] = await Promise.all([
  prisma.alumno.count(),
  prisma.pagoCuota.count({ where: { pago: true } }),
  prisma.torneo.count(),
  prisma.inscripcion.count(),
]);
console.log(`Listo: ${a} alumnos, ${p} cuotas pagadas, ${t} torneos, ${ins} inscripciones.`);
console.log(`Usuarios de prueba: ${USUARIOS_DEMO.map((u) => `${u.nombreUsuario} / ${u.password}`).join('  ·  ')}`);
console.log(`Portal de alumnos: ${Object.values(CUENTAS_PORTAL_DEMO).map((c) => `${c.email} / ${c.password}`).join('  ·  ')}`);
await prisma.$disconnect();
