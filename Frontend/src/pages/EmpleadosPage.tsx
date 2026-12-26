import { useState } from 'react'
import { Boton } from '../components/elements/Boton'
import { BotonIcono } from '../components/elements/BotonIcono'
import { PageHeader } from '../components/elements/PageHeader'
import { Tabla, type ColumnaTabla } from '../components/elements/Tabla'
import { EmpleadoModal } from '../components/modals/EmpleadoModal'
import { useEmpleados } from '../hooks/useEmpleados'
import { useAvisos } from '../hooks/useAvisos'
import type { Empleado } from '../types/empleado'
import type { EmpleadoFormInput } from '../types/schemas/empleado.schema'
import { FORMATO_PESOS } from '../constants/formato.constants'
import { Cargando, MensajeError } from '../components/elements/EstadoCarga'

export function EmpleadosPage() {
  const { empleados, cargando, error, crearEmpleado, actualizarEmpleado, eliminarEmpleado } = useEmpleados()
  const { avisar, confirmar } = useAvisos()
  const [modalAbierto, setModalAbierto] = useState(false)
  const [empleadoEnEdicion, setEmpleadoEnEdicion] = useState<Empleado | null>(null)
  const [errorAccion, setErrorAccion] = useState<string | null>(null)

  function abrirNuevo() {
    setEmpleadoEnEdicion(null)
    setModalAbierto(true)
  }

  function abrirEdicion(empleado: Empleado) {
    setEmpleadoEnEdicion(empleado)
    setModalAbierto(true)
  }

  async function guardar(datos: EmpleadoFormInput) {
    if (empleadoEnEdicion) {
      await actualizarEmpleado(empleadoEnEdicion.id, datos)
    } else {
      await crearEmpleado(datos)
    }
    avisar('Empleado guardado')
  }

  async function confirmarEliminar(empleado: Empleado) {
    if (!(await confirmar({ titulo: 'Eliminar empleado', mensaje: `Se borra a ${empleado.nombre}.`, textoConfirmar: 'Eliminar' }))) return
    setErrorAccion(null)
    try {
      await eliminarEmpleado(empleado.id)
      avisar('Empleado eliminado')
    } catch {
      setErrorAccion('No se pudo eliminar el empleado')
    }
  }

  const columnas: ColumnaTabla<Empleado>[] = [
    {
      id: 'nombre',
      encabezado: 'Nombre',
      celda: (empleado) => (
        <div>
          <p className="font-medium text-gray-900">{empleado.nombre}</p>
          {!empleado.activo && <p className="text-xs text-gray-500">Inactivo</p>}
        </div>
      ),
      valorOrden: (empleado) => empleado.nombre,
      buscable: (empleado) => empleado.nombre,
      principalEnTarjeta: true,
    },
    {
      id: 'hora',
      encabezado: 'Valor de la hora',
      celda: (empleado) => <span className="text-gray-700">{FORMATO_PESOS.format(empleado.valorHora)}</span>,
      valorOrden: (empleado) => empleado.valorHora,
      alineacion: 'derecha',
    },
    {
      id: 'acciones',
      encabezado: '',
      pieDeTarjeta: true,
      alineacion: 'derecha',
      celda: (empleado) => (
        <div className="flex justify-end gap-1">
          <BotonIcono icono="edit" etiqueta="Editar" onClick={() => abrirEdicion(empleado)} />
          <BotonIcono icono="delete" etiqueta="Eliminar" variante="peligro" onClick={() => confirmarEliminar(empleado)} />
        </div>
      ),
    },
  ]

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-x-4">
        <PageHeader titulo="Empleados" descripcion="Ayudantes del entrenador y sus condiciones de sueldo." />
        <Boton icono="add" onClick={abrirNuevo}>Nuevo empleado</Boton>
      </div>

      {cargando && <Cargando />}
      {error && <MensajeError mensaje={error} />}
      {errorAccion && <MensajeError mensaje={errorAccion} />}

      {!cargando && !error && empleados.length === 0 && (
        <p className="text-sm text-gray-500">Todavía no hay empleados cargados.</p>
      )}

      {!cargando && !error && empleados.length > 0 && (
        <Tabla
          filas={empleados}
          columnas={columnas}
          claveFila={(empleado) => empleado.id}
          claseFila={(empleado) => (empleado.activo ? undefined : 'bg-gray-50 text-gray-400')}
          textoVacio="Todavía no hay empleados cargados."
          placeholderBusqueda="Buscar empleado…"
        />
      )}

      <EmpleadoModal
        abierto={modalAbierto}
        empleado={empleadoEnEdicion}
        alCerrar={() => setModalAbierto(false)}
        alGuardar={guardar}
      />
    </>
  )
}
