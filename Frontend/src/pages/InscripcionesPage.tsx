import { useState } from 'react'
import { Boton } from '../components/elements/Boton'
import { BotonIcono } from '../components/elements/BotonIcono'
import { EnlaceWhatsApp } from '../components/elements/EnlaceWhatsApp'
import { EtiquetaEstado } from '../components/elements/EtiquetaEstado'
import { linkRecordatorioTorneoWhatsApp } from '../constants/whatsapp.constants'
import { CLASE_CAMPO_FILTRO, Filtro } from '../components/elements/Filtro'
import { PageHeader } from '../components/elements/PageHeader'
import { Tabla } from '../components/elements/Tabla'
import type { ColumnaTabla } from '../components/elements/Tabla'
import { InscripcionModal } from '../components/modals/InscripcionModal'
import { VALORES_ESTADO_INSCRIPCION, type EstadoInscripcion } from '../constants/estadoInscripcion.constants'
import { FORMATO_PESOS, formatearFecha } from '../constants/formato.constants'
import { ErrorApi } from '../hooks/apiCliente'
import { useAvisos } from '../hooks/useAvisos'
import { useAlumnos } from '../hooks/useAlumnos'
import { useCategoriasEdad } from '../hooks/useCategoriasEdad'
import { useInscripciones } from '../hooks/useInscripciones'
import { useTorneos } from '../hooks/useTorneos'
import type { InscripcionConRelaciones } from '../types/inscripcion'
import type { InscripcionFormInput } from '../types/schemas/inscripcion.schema'
import { Cargando, MensajeError } from '../components/elements/EstadoCarga'
import { ROLES_USUARIO } from '../constants/rolUsuario.constants'
import { useAuth } from '../hooks/useAuth'

const pesos = (valor: number) => FORMATO_PESOS.format(valor)

// Recordatorio de la deuda de la inscripción (torneo y saldo); lo revisa y lo envía la persona.
function WhatsAppDeuda({ inscripcion }: { inscripcion: InscripcionConRelaciones }) {
  const link = linkRecordatorioTorneoWhatsApp(inscripcion.alumno, inscripcion.torneo.nombre, inscripcion.saldo)
  return link ? <EnlaceWhatsApp href={link} /> : null
}

// Hoja "Inscripciones": marcá "Pagó todo" o cargá el pago parcial; lo demás se calcula solo.
export function InscripcionesPage() {
  const { inscripciones, cargando, error, crearInscripcion, actualizarInscripcion, eliminarInscripcion } = useInscripciones()
  const { usuario } = useAuth()
  // Decisión del usuario (2026-10-15): solo el Admin borra.
  const esAdmin = usuario?.rol === ROLES_USUARIO.ADMIN
  const { torneos } = useTorneos()
  const { alumnos } = useAlumnos()
  const { categorias } = useCategoriasEdad()
  const [filtroTorneo, setFiltroTorneo] = useState('ACTIVOS')
  const [filtroEstado, setFiltroEstado] = useState<EstadoInscripcion | 'TODOS'>('TODOS')
  const { avisar, confirmar } = useAvisos()
  const [modalAbierto, setModalAbierto] = useState(false)
  const [inscripcionEnEdicion, setInscripcionEnEdicion] = useState<InscripcionConRelaciones | null>(null)
  const [errorAccion, setErrorAccion] = useState<string | null>(null)

  // El alumno se busca desde el buscador de la tabla; el saldo total se calcula sobre lo que queda.
  const filtradas = inscripciones.filter(
    (i) =>
      (filtroTorneo === 'TODOS' || (filtroTorneo === 'ACTIVOS' ? i.torneoActivo : i.torneoId === filtroTorneo)) &&
      (filtroEstado === 'TODOS' || i.estado === filtroEstado),
  )

  function abrir(inscripcion: InscripcionConRelaciones | null) {
    setInscripcionEnEdicion(inscripcion)
    setModalAbierto(true)
  }

  async function guardar(datos: InscripcionFormInput) {
    if (inscripcionEnEdicion) await actualizarInscripcion(inscripcionEnEdicion.id, datos)
    else await crearInscripcion(datos)
    avisar('Inscripción guardada')
  }

  async function confirmarEliminar(inscripcion: InscripcionConRelaciones) {
    if (!(await confirmar({ titulo: 'Eliminar inscripción', mensaje: `Se borra la inscripción de ${inscripcion.alumno.nombreCompleto} en ${inscripcion.torneo.nombre}.`, textoConfirmar: 'Eliminar' }))) return
    setErrorAccion(null)
    try {
      await eliminarInscripcion(inscripcion.id)
      avisar('Inscripción eliminada')
    } catch (error) {
      setErrorAccion(error instanceof ErrorApi ? error.message : 'No se pudo eliminar la inscripción')
    }
  }

  // Vista compacta: los 13 datos de la hoja Inscripciones agrupados en 6 columnas para que entren sin desplazarse.
  const columnas: ColumnaTabla<InscripcionConRelaciones>[] = [
    {
      id: 'alumno',
      encabezado: 'Alumno',
      // Nombre y, abajo, las categorías en las que se anotó.
      celda: (i) => (
        <div>
          <p className="font-medium text-gray-900">{i.alumno.nombreCompleto}</p>
          {i.categoriaEdad1 && (
            <p className="text-xs text-gray-500">
              {i.categoriaEdad1}
              {i.categoriaEdad2 && ` + ${i.categoriaEdad2}`}
            </p>
          )}
        </div>
      ),
      valorOrden: (i) => i.alumno.nombreCompleto,
      buscable: (i) => `${i.alumno.nombreCompleto} ${i.categoriaEdad1 ?? ''} ${i.categoriaEdad2 ?? ''}`,
      principalEnTarjeta: true,
    },
    {
      id: 'torneo',
      encabezado: 'Torneo',
      celda: (i) => (
        <div>
          <p className="text-gray-700">{i.torneo.nombre}</p>
          {!i.torneoActivo && <p className="text-xs text-gray-500">Torneo cerrado</p>}
        </div>
      ),
      valorOrden: (i) => i.torneo.nombre,
      buscable: (i) => i.torneo.nombre,
    },
    {
      id: 'monto',
      encabezado: 'Monto',
      // Monto a pagar y, abajo, lo pagado (aclarando si es un pago parcial).
      celda: (i) => (
        <div>
          <p className="text-gray-700">{pesos(i.montoAPagar)}</p>
          {i.pagado > 0 && (
            <p className="text-xs text-gray-500">
              Pagó {pesos(i.pagado)}
              {!i.pagoTotal && i.pagoParcial !== null && ' (parcial)'}
            </p>
          )}
        </div>
      ),
      valorOrden: (i) => i.montoAPagar,
      alineacion: 'derecha',
    },
    {
      id: 'saldo',
      encabezado: 'Saldo',
      celda: (i) => <span className={`font-medium ${i.saldo > 0 ? 'text-red-600' : 'text-gray-900'}`}>{pesos(i.saldo)}</span>,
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
    {
      id: 'acciones',
      encabezado: '',
      pieDeTarjeta: true,
      alineacion: 'derecha',
      celda: (i) => (
        <div className="flex items-center justify-end gap-1">
          {i.saldo > 0 && <WhatsAppDeuda inscripcion={i} />}
          <BotonIcono icono="edit" etiqueta="Editar" onClick={() => abrir(i)} />
          {esAdmin && <BotonIcono icono="delete" etiqueta="Eliminar" variante="peligro" onClick={() => confirmarEliminar(i)} />}
        </div>
      ),
    },
  ]

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-x-4">
        <PageHeader
          titulo="Inscripciones"
          descripcion="Marcá 'Pagó todo' o cargá el pago parcial. El monto, lo pagado, el saldo y el estado se calculan solos."
        />
        <Boton icono="add" onClick={() => abrir(null)}>Nueva inscripción</Boton>
      </div>

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Filtro etiqueta="Torneo" id="filtroTorneo">
          <select id="filtroTorneo" className={CLASE_CAMPO_FILTRO} value={filtroTorneo} onChange={(e) => setFiltroTorneo(e.target.value)}>
            <option value="ACTIVOS">Torneos activos</option>
            <option value="TODOS">Todos los torneos</option>
            {torneos.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nombre} ({formatearFecha(t.fecha)})
              </option>
            ))}
          </select>
        </Filtro>
        <Filtro etiqueta="Estado" id="filtroEstado">
          <select
            id="filtroEstado"
            className={CLASE_CAMPO_FILTRO}
            value={filtroEstado}
            onChange={(e) => setFiltroEstado(e.target.value as EstadoInscripcion | 'TODOS')}
          >
            <option value="TODOS">Todos</option>
            {VALORES_ESTADO_INSCRIPCION.map((estado) => (
              <option key={estado} value={estado}>
                {estado}
              </option>
            ))}
          </select>
        </Filtro>
      </div>

      {cargando && inscripciones.length === 0 && <Cargando />}
      {error && <MensajeError mensaje={error} />}
      {errorAccion && <MensajeError mensaje={errorAccion} />}
      {!cargando && !error && filtradas.length === 0 && <p className="text-sm text-gray-500">No hay inscripciones para mostrar.</p>}

      {filtradas.length > 0 && (
        <Tabla
          filas={filtradas}
          columnas={columnas}
          claveFila={(i) => i.id}
          textoVacio="No hay inscripciones para mostrar."
          placeholderBusqueda="Buscar alumno o torneo…"
          resumen={(visibles) => (
            <>
              {visibles.length} inscripciones · saldo{' '}
              <span className="font-semibold">{pesos(visibles.reduce((total, i) => total + i.saldo, 0))}</span>
            </>
          )}
        />
      )}

      <InscripcionModal
        abierto={modalAbierto}
        inscripcion={inscripcionEnEdicion}
        torneos={torneos}
        alumnos={alumnos}
        categorias={categorias}
        alCerrar={() => setModalAbierto(false)}
        alGuardar={guardar}
      />
    </>
  )
}
