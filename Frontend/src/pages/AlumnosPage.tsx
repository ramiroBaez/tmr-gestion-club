import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlumnoModal } from '../components/modals/AlumnoModal'
import { PageHeader } from '../components/elements/PageHeader'
import { Avatar } from '../components/elements/Avatar'
import { Boton } from '../components/elements/Boton'
import { BotonIcono } from '../components/elements/BotonIcono'
import { EtiquetaEstado } from '../components/elements/EtiquetaEstado'
import { FiltroSegmentado } from '../components/elements/FiltroSegmentado'
import { Tabla } from '../components/elements/Tabla'
import type { ColumnaTabla } from '../components/elements/Tabla'
import { VALORES_CATEGORIA_DIVISION_ALUMNO } from '../constants/categoriaDivisionAlumno.constants'
import { FORMATO_PESOS } from '../constants/formato.constants'
import { esRolDeGestion } from '../constants/rolUsuario.constants'
import { ErrorApi } from '../hooks/apiCliente'
import { useAlumnos } from '../hooks/useAlumnos'
import { useAuth } from '../hooks/useAuth'
import { useAvisos } from '../hooks/useAvisos'
import type { Alumno } from '../types/alumno'
import type { AlumnoFormInput } from '../types/schemas/alumno.schema'
import { Cargando, MensajeError } from '../components/elements/EstadoCarga'

type FiltroActivo = 'ACTIVOS' | 'INACTIVOS' | 'TODOS'

const TEXTO_VACIO: Record<FiltroActivo, string> = {
  ACTIVOS: 'No hay alumnos activos.',
  INACTIVOS: 'No hay alumnos inactivos.',
  TODOS: 'Todavía no hay alumnos cargados.',
}

export function AlumnosPage() {
  const { avisar, confirmar } = useAvisos()
  const { usuario } = useAuth()
  const navigate = useNavigate()
  const { alumnos, cargando, error, crearAlumno, actualizarAlumno, eliminarAlumno } = useAlumnos()
  const [modalAbierto, setModalAbierto] = useState(false)
  const [alumnoEnEdicion, setAlumnoEnEdicion] = useState<Alumno | null>(null)
  const [errorAccion, setErrorAccion] = useState<string | null>(null)
  // Por defecto se ven solo los activos; los inactivos están a un clic.
  const [filtroActivo, setFiltroActivo] = useState<FiltroActivo>('ACTIVOS')

  const cantidadActivos = alumnos.filter((alumno) => alumno.activo).length
  const alumnosFiltrados = alumnos.filter(
    (alumno) => filtroActivo === 'TODOS' || alumno.activo === (filtroActivo === 'ACTIVOS'),
  )

  const esGestion = esRolDeGestion(usuario?.rol)

  function abrirNuevo() {
    setAlumnoEnEdicion(null)
    setModalAbierto(true)
  }

  function abrirEdicion(alumno: Alumno) {
    setAlumnoEnEdicion(alumno)
    setModalAbierto(true)
  }

  async function guardar(datos: AlumnoFormInput) {
    if (alumnoEnEdicion) {
      await actualizarAlumno(alumnoEnEdicion.id, datos)
    } else {
      await crearAlumno(datos)
    }
    avisar('Alumno guardado')
  }

  async function confirmarEliminar(alumno: Alumno) {
    if (!(await confirmar({ titulo: 'Eliminar alumno', mensaje: `Se borra a ${alumno.nombreCompleto} con sus cuotas sin pagar. No se puede deshacer.`, textoConfirmar: 'Eliminar' }))) return
    setErrorAccion(null)
    try {
      await eliminarAlumno(alumno.id)
      avisar('Alumno eliminado')
    } catch (error) {
      // Ej. 409: tiene cuotas pagadas, clases o inscripciones (se marca inactivo en vez de borrarlo).
      setErrorAccion(error instanceof ErrorApi ? error.message : 'No se pudo eliminar el alumno')
    }
  }

  // Vista compacta: los 16 datos del Excel agrupados en 7 columnas para que entren sin desplazarse.
  const columnaCuotaActual: ColumnaTabla<Alumno> = {
    id: 'cuotaActual',
    encabezado: 'Cuota actual',
    celda: (alumno) => <span className="text-gray-600">{FORMATO_PESOS.format(alumno.cuotaActual ?? 0)}</span>,
    valorOrden: (alumno) => alumno.cuotaActual ?? 0,
    alineacion: 'derecha',
  }

  // Solo Admin: el Ayudante no recibe la deuda (la API no la manda).
  const columnaDeuda: ColumnaTabla<Alumno> = {
    id: 'deudaTotal',
    encabezado: 'Deuda',
    // Como el formato condicional del Excel: deuda en rojo, sin deuda en verde. Abajo, el detalle por concepto.
    celda: (alumno) => {
      const detalle = [
        ['Cuotas', alumno.debeCuotas],
        ['Clases', alumno.debeClases],
        ['Torneos', alumno.debeTorneos],
      ].filter(([, monto]) => Number(monto) > 0)
      return (
        <div>
          <p className={`font-medium ${(alumno.deudaTotal ?? 0) > 0 ? 'text-red-600' : 'text-emerald-700'}`}>
            {FORMATO_PESOS.format(alumno.deudaTotal ?? 0)}
          </p>
          {detalle.length > 0 && (
            <div className="text-xs whitespace-nowrap text-gray-500">
              {detalle.map(([concepto, monto]) => (
                <p key={concepto}>
                  {concepto} {FORMATO_PESOS.format(Number(monto))}
                </p>
              ))}
            </div>
          )}
        </div>
      )
    },
    valorOrden: (alumno) => alumno.deudaTotal ?? 0,
    alineacion: 'derecha',
  }

  const columnaAcciones: ColumnaTabla<Alumno> = {
    id: 'acciones',
    encabezado: '',
    pieDeTarjeta: true,
    alineacion: 'derecha',
    celda: (alumno) => (
      <div className="flex justify-end gap-1">
        {esGestion && (
          <BotonIcono
            icono="calendar_month"
            etiqueta={`Ver el año y la deuda de ${alumno.nombreCompleto}`}
            onClick={() => navigate(`/alumnos/${alumno.id}`)}
          />
        )}
        <BotonIcono icono="edit" etiqueta={`Editar a ${alumno.nombreCompleto}`} onClick={() => abrirEdicion(alumno)} />
        <BotonIcono
          icono="delete"
          etiqueta={`Eliminar a ${alumno.nombreCompleto}`}
          variante="peligro"
          onClick={() => confirmarEliminar(alumno)}
        />
      </div>
    ),
  }

  const columnas: ColumnaTabla<Alumno>[] = [
    {
      id: 'nombre',
      encabezado: 'Alumno',
      // Nombre arriba; teléfono, grupo familiar y "Familiar" abajo en chico.
      celda: (alumno) => (
        <div className="flex items-center gap-3">
          <Avatar nombre={alumno.nombreCompleto} />
          <div className="min-w-0">
            {/* La ficha muestra cuota y deuda: solo Admin. */}
            {esGestion ? (
              <Link
                to={`/alumnos/${alumno.id}`}
                title="Ver el año y la deuda"
                className="font-medium text-gray-900 underline decoration-gray-300 underline-offset-3 hover:text-brand hover:decoration-brand"
              >
                {alumno.nombreCompleto}
              </Link>
            ) : (
              <p className="font-medium text-gray-900">{alumno.nombreCompleto}</p>
            )}
            <p className="text-xs font-normal text-gray-500">
              {alumno.telefono || 'Sin teléfono'}
              {alumno.grupoFamiliar && ` · Grupo ${alumno.grupoFamiliar}`}
              {alumno.esFamiliar && ' · Familiar'}
              {alumno.tipoCuota === 'Becada' && ' · Becada'}
              {alumno.tipoCuota === 'Exenta' && ' · Exenta'}
            </p>
          </div>
        </div>
      ),
      valorOrden: (alumno) => alumno.nombreCompleto,
      buscable: (alumno) => `${alumno.nombreCompleto} ${alumno.telefono ?? ''} ${alumno.grupoFamiliar ?? ''}`,
      principalEnTarjeta: true,
    },
    {
      id: 'categoria',
      encabezado: 'Categoría',
      celda: (alumno) => <span className="text-gray-600">{alumno.categoriaDivision}</span>,
      valorOrden: (alumno) => VALORES_CATEGORIA_DIVISION_ALUMNO.indexOf(alumno.categoriaDivision),
      buscable: (alumno) => alumno.categoriaDivision,
    },
    {
      id: 'activo',
      encabezado: 'Estado',
      // Activo/Inactivo, "Desde" (si está activo) y "Empezó".
      celda: (alumno) => (
        <div>
          <EtiquetaEstado estado={alumno.activo ? 'Activo' : 'Inactivo'} />
          <div className="mt-0.5 text-xs text-gray-500">
            {alumno.desde && <p>Desde {alumno.desde}</p>}
            <p>
              Empezó {alumno.mesIngreso} {alumno.anioIngreso}
            </p>
          </div>
        </div>
      ),
      valorOrden: (alumno) => alumno.activo,
    },
    ...(esGestion ? [columnaCuotaActual] : []),
    {
      id: 'torneos',
      encabezado: 'Torneos',
      celda: (alumno) => (
        <span className="whitespace-nowrap text-gray-600">
          {alumno.torneosAnotados === 0 ? '—' : `${alumno.torneosPagados} de ${alumno.torneosAnotados} pagados`}
        </span>
      ),
      valorOrden: (alumno) => alumno.torneosAnotados,
      alineacion: 'derecha',
    },
    ...(esGestion ? [columnaDeuda] : []),
    columnaAcciones, // decisión 2026-10-16: el Ayudante también edita y borra alumnos
  ]

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-x-4">
        <PageHeader titulo="Alumnos" descripcion="Listado de alumnos del club y su estado." />
        <Boton icono="add" onClick={abrirNuevo}>Nuevo alumno</Boton>
      </div>

      {cargando && <Cargando />}
      {error && <MensajeError mensaje={error} />}
      {errorAccion && <MensajeError mensaje={errorAccion} />}

      {!cargando && !error && (
        <>
          <div className="mb-3">
            <FiltroSegmentado
              etiqueta="Mostrar alumnos"
              valor={filtroActivo}
              alCambiar={setFiltroActivo}
              opciones={[
                { valor: 'ACTIVOS', etiqueta: 'Activos', cantidad: cantidadActivos },
                { valor: 'INACTIVOS', etiqueta: 'Inactivos', cantidad: alumnos.length - cantidadActivos },
                { valor: 'TODOS', etiqueta: 'Todos', cantidad: alumnos.length },
              ]}
            />
          </div>
          <Tabla
            filas={alumnosFiltrados}
            columnas={columnas}
            claveFila={(alumno) => alumno.id}
            // Como el formato condicional del Excel: los inactivos se ven en gris.
            claseFila={(alumno) => (alumno.activo ? undefined : 'bg-gray-50 text-gray-400')}
            textoVacio={alumnos.length === 0 ? TEXTO_VACIO.TODOS : TEXTO_VACIO[filtroActivo]}
            placeholderBusqueda="Buscar alumno, teléfono o grupo…"
          />
        </>
      )}

      <AlumnoModal
        abierto={modalAbierto}
        alumno={alumnoEnEdicion}
        alCerrar={() => setModalAbierto(false)}
        alGuardar={guardar}
      />
    </>
  )
}
