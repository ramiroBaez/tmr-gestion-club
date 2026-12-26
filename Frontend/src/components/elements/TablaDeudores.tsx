import { FORMATO_PESOS } from '../../constants/formato.constants'
import { linkRecordatorioWhatsApp } from '../../constants/whatsapp.constants'
import type { Deudor } from '../../types/panel'
import { Avatar } from './Avatar'
import { EnlaceWhatsApp } from './EnlaceWhatsApp'
import { EstadoVacio } from './EstadoCarga'
import { EtiquetaEstado } from './EtiquetaEstado'
import { Tabla, type ColumnaTabla } from './Tabla'

interface TablaDeudoresProps {
  deudores: Deudor[]
  mes: string
  conContacto?: boolean // teléfono + botón de WhatsApp (hoja Cobrar)
  alRegistrarPago?: (deudor: Deudor) => void // botón para cobrar la cuota (página Cobrar)
}

const pesosODash = (monto: number) => (monto > 0 ? FORMATO_PESOS.format(monto) : '—')

// "¿Quién me debe este mes?" (Panel) / listado de la hoja Cobrar.
export function TablaDeudores({ deudores, mes, conContacto = false, alRegistrarPago }: TablaDeudoresProps) {
  if (deudores.length === 0) {
    return <EstadoVacio tono="exito" icono="task_alt" mensaje={`Nadie te debe en ${mes}. ¡Todo al día!`} />
  }

  const columnas: ColumnaTabla<Deudor>[] = [
    {
      id: 'alumno',
      encabezado: 'Alumno',
      // Con contacto, el teléfono va abajo del nombre.
      celda: (d) => (
        <div className="flex items-center gap-3">
          <Avatar nombre={d.alumno.nombreCompleto} />
          <div className="min-w-0">
            <p className="font-medium text-gray-900">{d.alumno.nombreCompleto}</p>
            {conContacto && <p className="text-xs text-gray-500">{d.alumno.telefono || 'Sin teléfono'}</p>}
          </div>
        </div>
      ),
      valorOrden: (d) => d.alumno.nombreCompleto,
      buscable: (d) => `${d.alumno.nombreCompleto} ${d.alumno.telefono ?? ''}`,
      principalEnTarjeta: true,
    },
    {
      id: 'cuota',
      encabezado: 'Debe cuota',
      celda: (d) => (
        <div className="flex flex-col items-end gap-0.5">
          <span className="text-gray-700">{pesosODash(d.debeCuota)}</span>
          {d.estadoCuota && <EtiquetaEstado estado={d.estadoCuota} />}
          {d.cuotaEnRevision && <span className="text-xs font-medium text-amber-800">Avisó que transfirió</span>}
        </div>
      ),
      valorOrden: (d) => d.debeCuota,
      alineacion: 'derecha',
    },
    {
      id: 'clases',
      encabezado: 'Debe clases',
      celda: (d) => <span className="text-gray-700">{pesosODash(d.debeClases)}</span>,
      valorOrden: (d) => d.debeClases,
      alineacion: 'derecha',
    },
    {
      id: 'total',
      encabezado: 'Total',
      celda: (d) => <span className="font-semibold text-red-700">{FORMATO_PESOS.format(d.total)}</span>,
      valorOrden: (d) => d.total,
      alineacion: 'derecha',
    },
  ]
  if (conContacto || alRegistrarPago) {
    columnas.push({
      id: 'acciones',
      encabezado: '',
      pieDeTarjeta: true,
      alineacion: 'derecha',
      celda: (d) => {
        const link = conContacto ? linkRecordatorioWhatsApp(d, mes) : null
        return (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {alRegistrarPago && d.cuotaId && (
              <button
                type="button"
                onClick={() => alRegistrarPago(d)}
                aria-label={`Registrar el pago de la cuota de ${d.alumno.nombreCompleto}`}
                className="inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-full bg-brand-50 px-3 py-1.5 text-sm font-semibold text-brand-dark ring-1 ring-brand/20 transition-colors ring-inset hover:bg-brand hover:text-white"
              >
                <span aria-hidden className="material-symbols-outlined text-lg!">
                  payments
                </span>
                Registrar pago
              </button>
            )}
            {link && <EnlaceWhatsApp href={link} />}
          </div>
        )
      },
    })
  }

  return (
    <Tabla filas={deudores} columnas={columnas} claveFila={(d) => d.alumno.id} textoVacio="" placeholderBusqueda="Buscar alumno…" />
  )
}
