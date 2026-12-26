import { useState } from 'react'
import { Boton } from '../components/elements/Boton'
import { EtiquetaEstado } from '../components/elements/EtiquetaEstado'
import { BotonIcono } from '../components/elements/BotonIcono'
import { PageHeader } from '../components/elements/PageHeader'
import { Tabla } from '../components/elements/Tabla'
import type { ColumnaTabla } from '../components/elements/Tabla'
import { TorneoModal } from '../components/modals/TorneoModal'
import { FORMATO_PESOS, formatearFecha } from '../constants/formato.constants'
import { ROLES_USUARIO } from '../constants/rolUsuario.constants'
import { TIPOS_INSCRIPCION_TORNEO } from '../constants/tipoInscripcionTorneo.constants'
import { ErrorApi } from '../hooks/apiCliente'
import { useAvisos } from '../hooks/useAvisos'
import { useAuth } from '../hooks/useAuth'
import { useTorneos } from '../hooks/useTorneos'
import type { TorneoConResumen } from '../types/torneo'
import type { TorneoFormInput } from '../types/schemas/torneo.schema'
import { Cargando, MensajeError } from '../components/elements/EstadoCarga'

// Hoja "Torneos": cada torneo con sus totales calculados desde las inscripciones.
export function TorneosPage() {
  const { usuario } = useAuth()
  const esAdmin = usuario?.rol === ROLES_USUARIO.ADMIN
  const { torneos, cargando, error, crearTorneo, actualizarTorneo, eliminarTorneo } = useTorneos()
  const { avisar, confirmar } = useAvisos()
  const [modalAbierto, setModalAbierto] = useState(false)
  const [torneoEnEdicion, setTorneoEnEdicion] = useState<TorneoConResumen | null>(null)
  const [errorAccion, setErrorAccion] = useState<string | null>(null)

  function abrir(torneo: TorneoConResumen | null) {
    setTorneoEnEdicion(torneo)
    setModalAbierto(true)
  }

  async function guardar(datos: TorneoFormInput) {
    if (torneoEnEdicion) await actualizarTorneo(torneoEnEdicion.id, datos)
    else await crearTorneo(datos)
    avisar('Torneo guardado')
  }

  async function confirmarEliminar(torneo: TorneoConResumen) {
    if (!(await confirmar({ titulo: 'Eliminar torneo', mensaje: `Se borra el torneo "${torneo.nombre}" y sus inscripciones sin pagos.`, textoConfirmar: 'Eliminar' }))) return
    setErrorAccion(null)
    try {
      await eliminarTorneo(torneo.id)
      avisar('Torneo eliminado')
    } catch (error) {
      setErrorAccion(error instanceof ErrorApi ? error.message : 'No se pudo eliminar el torneo')
    }
  }

  // Vista compacta: los 12 datos de la hoja Torneos agrupados en 6 columnas para que entren sin desplazarse.
  const columnas: ColumnaTabla<TorneoConResumen>[] = [
    {
      id: 'torneo',
      encabezado: 'Torneo',
      celda: (torneo) => (
        <div>
          <p className="font-medium text-gray-900">{torneo.nombre}</p>
          <p className="text-xs text-gray-500">
            {formatearFecha(torneo.fecha)} · {torneo.lugar}
          </p>
        </div>
      ),
      valorOrden: (torneo) => torneo.fecha,
      buscable: (torneo) => `${torneo.nombre} ${torneo.lugar}`,
      principalEnTarjeta: true,
    },
    {
      id: 'inscripcion',
      encabezado: 'Inscripción',
      // Costo (o "Según edad"), el tipo y el vencimiento del pago.
      celda: (torneo) => (
        <div>
          <p className="text-gray-700">
            {torneo.tipoInscripcion === TIPOS_INSCRIPCION_TORNEO.POR_EDAD
              ? 'Según edad'
              : FORMATO_PESOS.format(torneo.costoInscripcion ?? 0)}
          </p>
          <p className="text-xs text-gray-500">
            {torneo.tipoInscripcion}
            {torneo.venceElPago && ` · vence ${formatearFecha(torneo.venceElPago)}`}
          </p>
        </div>
      ),
      valorOrden: (torneo) => torneo.tipoInscripcion,
    },
    {
      id: 'anotados',
      encabezado: 'Anotados',
      celda: (torneo) => (
        <div>
          <p className="text-gray-700">{torneo.anotados}</p>
          <p className="text-xs text-gray-500">{torneo.pagaron} pagaron</p>
        </div>
      ),
      valorOrden: (torneo) => torneo.anotados,
      alineacion: 'derecha',
    },
    {
      id: 'recaudado',
      encabezado: 'Recaudado',
      celda: (torneo) => (
        <div>
          <p className="text-gray-700">{FORMATO_PESOS.format(torneo.recaudado)}</p>
          <p className={`text-xs ${torneo.porCobrar > 0 ? 'text-red-600' : 'text-gray-500'}`}>
            Por cobrar {FORMATO_PESOS.format(torneo.porCobrar)}
          </p>
        </div>
      ),
      valorOrden: (torneo) => torneo.recaudado,
      alineacion: 'derecha',
    },
    {
      id: 'estado',
      encabezado: 'Estado',
      celda: (torneo) => <EtiquetaEstado estado={torneo.estado} />,
      valorOrden: (torneo) => torneo.estado,
    },
    ...(esAdmin
      ? [
          {
            id: 'acciones',
            encabezado: '',
            pieDeTarjeta: true,
            alineacion: 'derecha',
            celda: (torneo) => (
              <div className="flex justify-end gap-1">
                <BotonIcono icono="edit" etiqueta="Editar" onClick={() => abrir(torneo)} />
                <BotonIcono icono="delete" etiqueta="Eliminar" variante="peligro" onClick={() => confirmarEliminar(torneo)} />
              </div>
            ),
          } satisfies ColumnaTabla<TorneoConResumen>,
        ]
      : []),
  ]

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-x-4">
        <PageHeader
          titulo="Torneos"
          descripcion="Cargá los torneos y su costo. Marcá 'Cerrado' cuando el torneo terminó y ya cobraste todo."
        />
        {esAdmin && <Boton icono="add" onClick={() => abrir(null)}>Nuevo torneo</Boton>}
      </div>

      {cargando && torneos.length === 0 && <Cargando />}
      {error && <MensajeError mensaje={error} />}
      {errorAccion && <MensajeError mensaje={errorAccion} />}

      {!cargando && !error && torneos.length === 0 && <p className="text-sm text-gray-500">Todavía no hay torneos cargados.</p>}

      {torneos.length > 0 && (
        <Tabla
          filas={torneos}
          columnas={columnas}
          claveFila={(torneo) => torneo.id}
          // Como el formato condicional del Excel: cerrado con saldo pendiente se resalta.
          claseFila={(torneo) => (torneo.cerrado && torneo.porCobrar > 0 ? 'bg-red-50' : undefined)}
          textoVacio="Todavía no hay torneos cargados."
          placeholderBusqueda="Buscar torneo o lugar…"
        />
      )}

      <TorneoModal abierto={modalAbierto} torneo={torneoEnEdicion} alCerrar={() => setModalAbierto(false)} alGuardar={guardar} />
    </>
  )
}
