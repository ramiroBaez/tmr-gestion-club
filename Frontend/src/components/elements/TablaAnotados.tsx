import { FORMATO_PESOS, formatearFecha } from '../../constants/formato.constants'
import type { InscripcionConRelaciones } from '../../types/inscripcion'
import { EtiquetaEstado } from './EtiquetaEstado'
import { Tabla, type ColumnaTabla } from './Tabla'

const COLUMNAS: ColumnaTabla<InscripcionConRelaciones>[] = [
  {
    id: 'alumno',
    encabezado: 'Alumno',
    celda: (i) => <span className="font-medium text-gray-900">{i.alumno.nombreCompleto}</span>,
    valorOrden: (i) => i.alumno.nombreCompleto,
    buscable: (i) => i.alumno.nombreCompleto,
    principalEnTarjeta: true,
  },
  {
    id: 'monto',
    encabezado: 'Monto',
    // Monto a pagar y, abajo, lo pagado.
    celda: (i) => (
      <div>
        <p className="text-gray-700">{FORMATO_PESOS.format(i.montoAPagar)}</p>
        <p className="text-xs text-gray-500">Pagó {FORMATO_PESOS.format(i.pagado)}</p>
      </div>
    ),
    valorOrden: (i) => i.montoAPagar,
    alineacion: 'derecha',
  },
  {
    id: 'saldo',
    encabezado: 'Saldo',
    celda: (i) => <span className="font-medium text-gray-900">{FORMATO_PESOS.format(i.saldo)}</span>,
    valorOrden: (i) => i.saldo,
    alineacion: 'derecha',
  },
  {
    id: 'estado',
    encabezado: 'Estado',
    celda: (i) => (
      <div>
        <EtiquetaEstado estado={i.estado} />
        {i.fechaPago && <p className="mt-0.5 text-xs text-gray-500">{formatearFecha(i.fechaPago)}</p>}
      </div>
    ),
    valorOrden: (i) => i.estado,
  },
]

// "Alumnos anotados" del Panel / "Alumnos que participaron" de Torneos cerrados:
// ordenados por saldo, de mayor a menor (como el SORTBY del Excel).
export function TablaAnotados({ inscripciones, textoVacio }: { inscripciones: InscripcionConRelaciones[]; textoVacio: string }) {
  if (inscripciones.length === 0) return <p className="text-sm text-gray-500">{textoVacio}</p>

  const ordenadas = [...inscripciones].sort((a, b) => b.saldo - a.saldo)
  return (
    <Tabla filas={ordenadas} columnas={COLUMNAS} claveFila={(i) => i.id} textoVacio={textoVacio} placeholderBusqueda="Buscar alumno…" />
  )
}
