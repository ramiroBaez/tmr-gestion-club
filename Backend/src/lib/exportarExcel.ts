import { prisma } from './prisma.js';
import { conDerivados } from './alumnos.js';
import { armarPendientes, cargarMovimientos } from './detalleAlumno.js';
import { crearHoja, escribirLibro } from './escritorXlsx.js';
import { indiceMes } from './pagosCuota.js';
import { calcularResumenAnual, cargarDatosDelAnio } from './resumenes.js';

// Descarga a Excel (para el contador y para no depender del sistema): resumen del año, alumnos, cuotas del
// año y todo lo que se debe, de cualquier año. Los números salen de las mismas funciones que las pantallas.
// El motivo de la beca no se incluye: es una nota interna y el archivo puede salir del club.
export async function armarExcelDelAnio(anio: number): Promise<Buffer> {
  // Primero los datos del año: si es el activo, completa las cuotas que falten antes de leer lo demás.
  const datos = await cargarDatosDelAnio(anio);
  const alumnos = await conDerivados(await prisma.alumno.findMany());
  const porNombre = (a: { nombreCompleto: string }, b: { nombreCompleto: string }) => a.nombreCompleto.localeCompare(b.nombreCompleto, 'es');
  alumnos.sort(porNombre);
  const alumnoPorId = new Map(alumnos.map((a) => [a.id, a]));

  const { meses, totalAnual } = calcularResumenAnual(datos);
  const cuotas = [...datos.cuotas].sort((a, b) => porNombre(a.alumno, b.alumno) || indiceMes(a.mes) - indiceMes(b.mes));

  const movimientos = await cargarMovimientos(alumnos.map((a) => a.id));
  const pendientes = armarPendientes(movimientos)
    .map((p) => ({ ...p, alumno: alumnoPorId.get(p.alumnoId)! }))
    .sort((a, b) => porNombre(a.alumno, b.alumno)); // dentro de cada alumno quedan por fecha

  return escribirLibro([
    crearHoja(
      `Resumen ${anio}`,
      [
        { encabezado: 'Mes', valor: (m) => m.mes },
        { encabezado: 'Ingresos', valor: (m) => m.ingresos, formato: 'pesos' },
        { encabezado: 'Gastos', valor: (m) => m.gastos, formato: 'pesos' },
        { encabezado: 'Sueldos', valor: (m) => m.sueldos, formato: 'pesos' },
        { encabezado: 'Total egresos', valor: (m) => m.totalEgresos, formato: 'pesos', ancho: 16 },
        { encabezado: 'Ganancia', valor: (m) => m.ganancia, formato: 'pesos' },
        { encabezado: 'Por cobrar', valor: (m) => m.porCobrar, formato: 'pesos' },
      ],
      [...meses, { ...totalAnual, mes: 'TOTAL AÑO' }],
      { filaTotal: true },
    ),
    crearHoja(
      'Alumnos',
      [
        { encabezado: 'Alumno', valor: (a) => a.nombreCompleto, ancho: 32 },
        { encabezado: 'Teléfono', valor: (a) => a.telefono, ancho: 16 },
        { encabezado: 'Categoría', valor: (a) => a.categoriaDivision, ancho: 20 },
        { encabezado: 'Activo', valor: (a) => a.activo, ancho: 10 },
        { encabezado: 'Empezó', valor: (a) => `${a.mesIngreso} ${a.anioIngreso}`, ancho: 17 },
        { encabezado: 'Grupo familiar', valor: (a) => a.grupoFamiliar, ancho: 18 },
        { encabezado: 'Familiar', valor: (a) => a.esFamiliar, ancho: 11 },
        { encabezado: 'Tipo de cuota', valor: (a) => a.tipoCuota, ancho: 16 },
        { encabezado: 'Cuota actual', valor: (a) => a.cuotaActual, formato: 'pesos', ancho: 15 },
        { encabezado: 'Torneos anotados', valor: (a) => a.torneosAnotados, formato: 'numero', ancho: 19 },
        { encabezado: 'Torneos pagados', valor: (a) => a.torneosPagados, formato: 'numero', ancho: 19 },
        { encabezado: 'Debe cuotas', valor: (a) => a.debeCuotas, formato: 'pesos', ancho: 15 },
        { encabezado: 'Debe clases', valor: (a) => a.debeClases, formato: 'pesos', ancho: 15 },
        { encabezado: 'Debe torneos', valor: (a) => a.debeTorneos, formato: 'pesos', ancho: 16 },
        { encabezado: 'Deuda total', valor: (a) => a.deudaTotal, formato: 'pesos', ancho: 15 },
      ],
      alumnos,
    ),
    crearHoja(
      `Cuotas ${anio}`,
      [
        { encabezado: 'Alumno', valor: (c) => c.alumno.nombreCompleto, ancho: 32 },
        { encabezado: 'Mes', valor: (c) => c.mes },
        { encabezado: 'Estado', valor: (c) => c.estado },
        { encabezado: 'Cuota', valor: (c) => c.cuota, formato: 'pesos' },
        { encabezado: 'Cobrado', valor: (c) => c.cobrado, formato: 'pesos' },
        { encabezado: 'Fecha de pago', valor: (c) => c.fechaPago?.toISOString().slice(0, 10), formato: 'fecha', ancho: 17 },
        { encabezado: 'Medio de pago', valor: (c) => c.medioDePago, ancho: 17 },
        { encabezado: 'Recibió', valor: (c) => c.recibidoPor },
        { encabezado: 'Clases pagadas', valor: (c) => c.clasesPagadas, formato: 'numero', ancho: 17 },
      ],
      cuotas,
    ),
    crearHoja(
      'Deudas',
      [
        { encabezado: 'Alumno', valor: (p) => p.alumno.nombreCompleto, ancho: 32 },
        { encabezado: 'Teléfono', valor: (p) => p.alumno.telefono, ancho: 16 },
        { encabezado: 'Concepto', valor: (p) => p.concepto },
        { encabezado: 'Detalle', valor: (p) => p.detalle, ancho: 38 },
        { encabezado: 'Fecha', valor: (p) => p.fecha, formato: 'fecha' },
        { encabezado: 'Debe', valor: (p) => p.monto, formato: 'pesos' },
      ],
      pendientes,
    ),
  ]);
}
