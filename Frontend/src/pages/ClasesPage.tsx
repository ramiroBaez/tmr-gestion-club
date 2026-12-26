import { useState } from 'react'
import { Boton } from '../components/elements/Boton'
import { BotonIcono } from '../components/elements/BotonIcono'
import { EtiquetaEstado } from '../components/elements/EtiquetaEstado'
import { CLASE_CAMPO_FILTRO, Filtro } from '../components/elements/Filtro'
import { PageHeader } from '../components/elements/PageHeader'
import { Tabla } from '../components/elements/Tabla'
import type { ColumnaTabla } from '../components/elements/Tabla'
import { ClaseSueltaModal } from '../components/modals/ClaseSueltaModal'
import { VALORES_ESTADO_PAGO_CLASE, type EstadoPagoClase } from '../constants/estadoPagoClase.constants'
import { FORMATO_PESOS, formatearFecha } from '../constants/formato.constants'
import { VALORES_MES, type Mes } from '../constants/mes.constants'
import { ErrorApi } from '../hooks/apiCliente'
import { useAvisos } from '../hooks/useAvisos'
import { useAlumnos } from '../hooks/useAlumnos'
import { useClasesSueltas } from '../hooks/useClasesSueltas'
import type { ClaseSueltaConAlumno } from '../types/claseSuelta'
import type { ClaseSueltaFormInput } from '../types/schemas/claseSuelta.schema'
import { Cargando, MensajeError } from '../components/elements/EstadoCarga'
import { esRolDeGestion } from '../constants/rolUsuario.constants'
import { useAuth } from '../hooks/useAuth'

export function ClasesPage() {
  const [anioElegido, setAnioElegido] = useState<number | null>(null)
  const [textoAnio, setTextoAnio] = useState('')
  const { anio, clases, cargando, error, crearClase, actualizarClase, eliminarClase } = useClasesSueltas(anioElegido)
  const { avisar, confirmar } = useAvisos()
  const { usuario } = useAuth()
  // Decisión del usuario (2026-10-15): solo el Admin borra.
  const esGestion = esRolDeGestion(usuario?.rol)
  const { alumnos } = useAlumnos()
  const [filtroMes, setFiltroMes] = useState<Mes | 'TODOS'>('TODOS')
  const [filtroEstado, setFiltroEstado] = useState<EstadoPagoClase | 'TODOS'>('TODOS')
  const [modalAbierto, setModalAbierto] = useState(false)
  const [claseEnEdicion, setClaseEnEdicion] = useState<ClaseSueltaConAlumno | null>(null)
  const [errorAccion, setErrorAccion] = useState<string | null>(null)

  // El nombre del alumno se busca desde el buscador de la tabla.
  const clasesFiltradas = clases.filter(
    (c) => (filtroMes === 'TODOS' || c.mes === filtroMes) && (filtroEstado === 'TODOS' || c.estado === filtroEstado),
  )

  function abrirNueva() {
    setClaseEnEdicion(null)
    setModalAbierto(true)
  }

  function abrirEdicion(clase: ClaseSueltaConAlumno) {
    setClaseEnEdicion(clase)
    setModalAbierto(true)
  }

  async function guardar(datos: ClaseSueltaFormInput) {
    if (claseEnEdicion) {
      await actualizarClase(claseEnEdicion.id, datos)
    } else {
      await crearClase(datos)
    }
    avisar('Clase guardada')
  }

  async function confirmarEliminar(clase: ClaseSueltaConAlumno) {
    if (!(await confirmar({ titulo: 'Eliminar clase', mensaje: `Se borra la clase de ${clase.alumno.nombreCompleto} del ${formatearFecha(clase.fecha)}.`, textoConfirmar: 'Eliminar' }))) return
    setErrorAccion(null)
    try {
      await eliminarClase(clase.id)
      avisar('Clase eliminada')
    } catch (error) {
      setErrorAccion(error instanceof ErrorApi ? error.message : 'No se pudo eliminar la clase')
    }
  }

  // Vista compacta: los 10 datos de la hoja Clases agrupados en 5 columnas para que entren sin desplazarse.
  const columnas: ColumnaTabla<ClaseSueltaConAlumno>[] = [
    {
      id: 'alumno',
      encabezado: 'Alumno',
      celda: (clase) => <span className="font-medium text-gray-900">{clase.alumno.nombreCompleto}</span>,
      valorOrden: (clase) => clase.alumno.nombreCompleto,
      buscable: (clase) => clase.alumno.nombreCompleto,
      principalEnTarjeta: true,
    },
    {
      id: 'fecha',
      encabezado: 'Fecha de la clase',
      celda: (clase) => (
        <div>
          <p className="text-gray-700">{formatearFecha(clase.fecha)}</p>
          <p className="text-xs text-gray-500">{clase.mes}</p>
        </div>
      ),
      valorOrden: (clase) => clase.fecha,
    },
    {
      id: 'total',
      encabezado: 'Total',
      celda: (clase) => <span className="text-gray-700">{FORMATO_PESOS.format(clase.total)}</span>,
      valorOrden: (clase) => clase.total,
      alineacion: 'derecha',
    },
    {
      id: 'estado',
      encabezado: 'Estado',
      // Estado; si pagó, abajo lo cobrado y el medio de pago.
      celda: (clase) => (
        <div>
          <EtiquetaEstado estado={clase.estado} />
          {clase.pago && (
            <p className="mt-0.5 text-xs text-gray-500">
              Cobrado {FORMATO_PESOS.format(clase.cobrado)}
              {clase.medioDePago && ` · ${clase.medioDePago}`}
              {clase.recibidoPor && ` (recibió ${clase.recibidoPor})`}
            </p>
          )}
        </div>
      ),
      valorOrden: (clase) => clase.estado,
    },
    {
      id: 'acciones',
      encabezado: '',
      pieDeTarjeta: true,
      alineacion: 'derecha',
      celda: (clase) => (
        <div className="flex justify-end gap-1">
          <BotonIcono icono="edit" etiqueta="Editar" onClick={() => abrirEdicion(clase)} />
          {esGestion && <BotonIcono icono="delete" etiqueta="Eliminar" variante="peligro" onClick={() => confirmarEliminar(clase)} />}
        </div>
      ),
    },
  ]

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-x-4">
        <PageHeader
          titulo="Clases sueltas"
          descripcion="Una fila por cada vez que un alumno viene a una clase suelta. El precio sale de Configuración según el mes."
        />
        <Boton icono="add" onClick={abrirNueva}>Nueva clase</Boton>
      </div>

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Filtro etiqueta="Año" id="filtroAnio">
          <input
            id="filtroAnio"
            type="number"
            className={`${CLASE_CAMPO_FILTRO} w-24`}
            value={textoAnio || (anio ?? '')}
            onChange={(evento) => {
              setTextoAnio(evento.target.value)
              const valor = Number(evento.target.value)
              if (Number.isInteger(valor) && valor >= 2000 && valor <= 2100) setAnioElegido(valor)
            }}
          />
        </Filtro>
        <Filtro etiqueta="Mes" id="filtroMes">
          <select
            id="filtroMes"
            className={CLASE_CAMPO_FILTRO}
            value={filtroMes}
            onChange={(evento) => setFiltroMes(evento.target.value as Mes | 'TODOS')}
          >
            <option value="TODOS">Todos los meses</option>
            {VALORES_MES.map((mes) => (
              <option key={mes} value={mes}>
                {mes}
              </option>
            ))}
          </select>
        </Filtro>
        <Filtro etiqueta="Estado" id="filtroEstado">
          <select
            id="filtroEstado"
            className={CLASE_CAMPO_FILTRO}
            value={filtroEstado}
            onChange={(evento) => setFiltroEstado(evento.target.value as EstadoPagoClase | 'TODOS')}
          >
            <option value="TODOS">Todos</option>
            {VALORES_ESTADO_PAGO_CLASE.map((estado) => (
              <option key={estado} value={estado}>
                {estado}
              </option>
            ))}
          </select>
        </Filtro>
      </div>

      {cargando && <Cargando />}
      {error && <MensajeError mensaje={error} />}
      {errorAccion && <MensajeError mensaje={errorAccion} />}

      {!cargando && !error && clases.length === 0 && (
        <p className="text-sm text-gray-500">Todavía no hay clases sueltas cargadas en {anio}.</p>
      )}
      {!cargando && !error && clases.length > 0 && clasesFiltradas.length === 0 && (
        <p className="text-sm text-gray-500">Ninguna clase coincide con los filtros.</p>
      )}

      {!cargando && !error && clasesFiltradas.length > 0 && (
        <Tabla
          filas={clasesFiltradas}
          columnas={columnas}
          claveFila={(clase) => clase.id}
          textoVacio="Ninguna clase coincide con los filtros."
          placeholderBusqueda="Buscar alumno…"
        />
      )}

      <ClaseSueltaModal
        abierto={modalAbierto}
        clase={claseEnEdicion}
        alumnos={alumnos}
        alCerrar={() => setModalAbierto(false)}
        alGuardar={guardar}
      />
    </>
  )
}
