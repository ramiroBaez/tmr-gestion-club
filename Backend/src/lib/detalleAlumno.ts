import type { Alumno } from '@prisma/client';
import { prisma } from './prisma.js';
import { obtenerConfiguracionAnual, obtenerConfiguracionGeneral, type ConfiguracionAnualConMeses } from './configuracion.js';
import { aRespuestaCuota, generarCuotasDelAnio, indiceMes } from './pagosCuota.js';
import { calcularEstadoClase, calcularPrecioClaseVigente } from './clasesSueltas.js';
import { cargarInscripciones } from './inscripciones.js';
import { ESTADOS_PAGO_CUOTA } from '../constants/estadoPagoCuota.constants.js';
import { ESTADOS_PAGO_CLASE } from '../constants/estadoPagoClase.constants.js';

const sumar = (valores: number[]) => valores.reduce((total, v) => total + v, 0);

// Ficha del alumno: su año completo (12 cuotas, clases y torneos) y todo lo que debe, de cualquier año.
// Los montos y estados salen de las mismas funciones que las pantallas Cuotas, Clases e Inscripciones, y
// `pendientes` usa el mismo criterio que la columna Deuda (lib/deudasAlumno.ts): suma lo mismo.
// Devuelve null si se pide un año en el que el alumno no tiene nada.
export async function obtenerDetalleAlumno(alumno: Alumno, anioPedido?: number) {
  const { anioActivo } = await obtenerConfiguracionGeneral();
  await generarCuotasDelAnio(anioActivo, [alumno.id]);

  const [filasCuotas, filasClases, inscripciones] = await Promise.all([
    prisma.pagoCuota.findMany({ where: { alumnoId: alumno.id }, include: { alumno: true } }),
    prisma.claseSuelta.findMany({ where: { alumnoId: alumno.id }, orderBy: { fecha: 'asc' } }),
    cargarInscripciones({ alumnoId: alumno.id }),
  ]);

  const anioDe = (fechaIso: string) => Number(fechaIso.slice(0, 4));
  const aniosDisponibles = [
    ...new Set([
      anioActivo,
      ...filasCuotas.map((c) => c.anio),
      ...filasClases.map((c) => c.fecha.getUTCFullYear()),
      ...inscripciones.map((i) => anioDe(i.torneo.fecha)),
    ]),
  ].sort((a, b) => b - a);
  const anio = anioPedido ?? anioActivo;
  if (!aniosDisponibles.includes(anio)) return null;

  const configuraciones = new Map<number, ConfiguracionAnualConMeses>();
  for (const a of new Set([...filasCuotas.map((c) => c.anio), ...filasClases.map((c) => c.fecha.getUTCFullYear())])) {
    configuraciones.set(a, await obtenerConfiguracionAnual(a));
  }

  const cuotas = filasCuotas
    .map((fila) => {
      const { alumno: _alumno, ...cuota } = aRespuestaCuota(fila, configuraciones.get(fila.anio)!);
      return cuota;
    })
    .sort((a, b) => a.anio - b.anio || indiceMes(a.mes) - indiceMes(b.mes));

  const clases = filasClases.map((c) => {
    const precio = c.pago ? c.precioPorClase : calcularPrecioClaseVigente(configuraciones.get(c.fecha.getUTCFullYear())!, c.mes);
    return {
      id: c.id,
      fecha: c.fecha.toISOString().slice(0, 10),
      mes: c.mes,
      total: precio,
      cobrado: c.pago ? precio : 0,
      medioDePago: c.medioDePago,
      estado: calcularEstadoClase(c, precio),
    };
  });

  const torneos = inscripciones
    .map((i) => ({
      id: i.id,
      nombre: i.torneo.nombre,
      fecha: i.torneo.fecha,
      categorias: [i.categoriaEdad1, i.categoriaEdad2].filter((c): c is string => !!c),
      montoAPagar: i.montoAPagar,
      pagado: i.pagado,
      saldo: i.saldo,
      estado: i.estado,
    }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha));

  const pendientes = [
    ...cuotas
      .filter((c) => c.estado === ESTADOS_PAGO_CUOTA.DEBE && c.cuota > 0)
      .map((c) => ({
        id: c.id,
        concepto: 'Cuota' as const,
        detalle: `Cuota de ${c.mes} ${c.anio}`,
        fecha: `${c.anio}-${String(indiceMes(c.mes) + 1).padStart(2, '0')}-01`,
        monto: c.cuota,
        precioClase: c.precioClase,
      })),
    ...clases
      .filter((c) => c.estado === ESTADOS_PAGO_CLASE.DEBE)
      .map((c) => ({
        id: c.id,
        concepto: 'Clase' as const,
        detalle: `Clase suelta del ${c.fecha.split('-').reverse().join('/')}`,
        fecha: c.fecha,
        monto: c.total,
      })),
    ...torneos
      .filter((t) => t.saldo > 0)
      .map((t) => ({
        id: t.id,
        concepto: 'Torneo' as const,
        detalle: t.pagado > 0 ? `Saldo de ${t.nombre}` : `Inscripción a ${t.nombre}`,
        fecha: t.fecha,
        monto: t.saldo,
      })),
  ].sort((a, b) => a.fecha.localeCompare(b.fecha));

  const clasesDelAnio = clases.filter((c) => anioDe(c.fecha) === anio);
  const torneosDelAnio = torneos.filter((t) => anioDe(t.fecha) === anio);
  const cuotasDelAnio = cuotas.filter((c) => c.anio === anio);
  const pagado = {
    cuotas: sumar(cuotasDelAnio.map((c) => c.cobrado)),
    clases: sumar(clasesDelAnio.map((c) => c.cobrado)),
    torneos: sumar(torneosDelAnio.map((t) => t.pagado)),
  };

  return {
    anio,
    aniosDisponibles,
    cuotas: cuotasDelAnio,
    clases: clasesDelAnio,
    torneos: torneosDelAnio,
    pagadoEnElAnio: { ...pagado, total: pagado.cuotas + pagado.clases + pagado.torneos },
    pendientes,
  };
}
