import { useState } from 'react'
import { Boton } from '../components/elements/Boton'
import { EditorEtiquetas } from '../components/elements/EditorEtiquetas'
import { CLASE_CAMPO_FILTRO, Filtro } from '../components/elements/Filtro'
import { BotonIcono } from '../components/elements/BotonIcono'
import { PageHeader } from '../components/elements/PageHeader'
import { Tabla, type ColumnaTabla } from '../components/elements/Tabla'
import { PrecioPorEdadModal } from '../components/modals/PrecioPorEdadModal'
import { FORMATO_PESOS } from '../constants/formato.constants'
import { esRolDeGestion } from '../constants/rolUsuario.constants'
import { TIPOS_INSCRIPCION_TORNEO } from '../constants/tipoInscripcionTorneo.constants'
import { ErrorApi } from '../hooks/apiCliente'
import { useAuth } from '../hooks/useAuth'
import { useAvisos } from '../hooks/useAvisos'
import { useCategoriasEdad } from '../hooks/useCategoriasEdad'
import { usePreciosEdad } from '../hooks/usePreciosEdad'
import { useTorneos } from '../hooks/useTorneos'
import type { PrecioPorEdadConTorneo } from '../types/precioPorEdad'
import type { PrecioPorEdadFormInput } from '../types/schemas/precioPorEdad.schema'
import { Cargando, MensajeError } from '../components/elements/EstadoCarga'

// Hoja "Precios por edad": precio por categoría de edad de cada torneo "Por edad" + lista editable.
export function PreciosEdadPage() {
  const { usuario } = useAuth()
  const esGestion = esRolDeGestion(usuario?.rol)
  const { precios, cargando, error, crearPrecio, actualizarPrecio, eliminarPrecio } = usePreciosEdad()
  const { torneos } = useTorneos()
  const { categorias, guardarCategorias } = useCategoriasEdad()
  const [filtroTorneo, setFiltroTorneo] = useState('TODOS')
  const { confirmar } = useAvisos()
  const [modalAbierto, setModalAbierto] = useState(false)
  const [precioEnEdicion, setPrecioEnEdicion] = useState<PrecioPorEdadConTorneo | null>(null)
  const [errorAccion, setErrorAccion] = useState<string | null>(null)

  const torneosPorEdad = torneos.filter((t) => t.tipoInscripcion === TIPOS_INSCRIPCION_TORNEO.POR_EDAD)
  const preciosFiltrados = precios.filter((p) => filtroTorneo === 'TODOS' || p.torneoId === filtroTorneo)

  function abrir(precio: PrecioPorEdadConTorneo | null) {
    setPrecioEnEdicion(precio)
    setModalAbierto(true)
  }

  async function guardar(datos: PrecioPorEdadFormInput) {
    if (precioEnEdicion) await actualizarPrecio(precioEnEdicion.id, datos)
    else await crearPrecio(datos)
  }

  async function ejecutar(accion: () => Promise<void>, mensaje: string) {
    setErrorAccion(null)
    try {
      await accion()
    } catch (error) {
      setErrorAccion(error instanceof ErrorApi ? error.message : mensaje)
    }
  }

  const columnas: ColumnaTabla<(typeof preciosFiltrados)[number]>[] = [
    {
      id: 'categoria',
      encabezado: 'Categoría edad',
      celda: (precio) => (
        <div>
          <p className="font-medium text-gray-900">{precio.categoriaEdad}</p>
          <p className="text-xs text-gray-500">{precio.torneo.nombre}</p>
        </div>
      ),
      valorOrden: (precio) => precio.categoriaEdad,
      buscable: (precio) => `${precio.categoriaEdad} ${precio.torneo.nombre}`,
      principalEnTarjeta: true,
    },
    {
      id: 'precio',
      encabezado: 'Precio',
      celda: (precio) => <span className="text-gray-700">{FORMATO_PESOS.format(precio.precio)}</span>,
      valorOrden: (precio) => precio.precio,
      alineacion: 'derecha',
    },
    {
      id: 'dos',
      encabezado: 'Precio 2 categorías',
      celda: (precio) => (
        <span className="text-gray-700">
          {precio.precioDosCategorias !== null ? FORMATO_PESOS.format(precio.precioDosCategorias) : '—'}
        </span>
      ),
      valorOrden: (precio) => precio.precioDosCategorias,
      alineacion: 'derecha',
    },
  ]
  if (esGestion) {
    columnas.push({
      id: 'acciones',
      encabezado: '',
      pieDeTarjeta: true,
      alineacion: 'derecha',
      celda: (precio) => (
        <div className="flex justify-end gap-1">
          <BotonIcono icono="edit" etiqueta="Editar" onClick={() => abrir(precio)} />
          <BotonIcono
            icono="delete"
            etiqueta="Eliminar"
            variante="peligro"
            onClick={async () => {
              if (await confirmar({ titulo: 'Eliminar precio', mensaje: `Se borra el precio de ${precio.categoriaEdad}.`, textoConfirmar: 'Eliminar' }))
                ejecutar(() => eliminarPrecio(precio.id), 'No se pudo eliminar el precio')
            }}
          />
        </div>
      ),
    })
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-x-4">
        <PageHeader
          titulo="Precios por edad"
          descripcion="Para torneos 'Por edad': el precio de cada categoría y, si corresponde, el total por anotarse en 2."
        />
        {esGestion && <Boton icono="add" onClick={() => abrir(null)}>Nuevo precio</Boton>}
      </div>

      <div className="mb-4">
        <Filtro etiqueta="Torneo" id="filtroTorneo">
          <select
            id="filtroTorneo"
            className={CLASE_CAMPO_FILTRO}
            value={filtroTorneo}
            onChange={(evento) => setFiltroTorneo(evento.target.value)}
          >
            <option value="TODOS">Todos los torneos por edad</option>
            {torneosPorEdad.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nombre} ({t.fecha.slice(0, 4)})
              </option>
            ))}
          </select>
        </Filtro>
      </div>

      {cargando && precios.length === 0 && <Cargando />}
      {error && <MensajeError mensaje={error} />}
      {errorAccion && <MensajeError mensaje={errorAccion} />}
      {!cargando && !error && preciosFiltrados.length === 0 && (
        <p className="mb-6 text-sm text-gray-500">Todavía no hay precios por edad cargados.</p>
      )}

      {preciosFiltrados.length > 0 && (
        <div className="mb-8">
          <Tabla
            filas={preciosFiltrados}
            columnas={columnas}
            claveFila={(precio) => precio.id}
            textoVacio="Todavía no hay precios por edad cargados."
            placeholderBusqueda="Buscar categoría o torneo…"
          />
        </div>
      )}

      <section className="rounded-2xl bg-white p-5 shadow-tarjeta ring-1 ring-gray-200 sm:p-6">
        <h2 className="mb-1 font-display text-xl font-bold tracking-wide text-marino-900 uppercase">Categorías de edad</h2>
        <p className="mb-4 text-xs text-gray-500">
          Lista editable: son las opciones para los precios y las inscripciones. Quitar una no cambia lo ya cargado.
        </p>
        <EditorEtiquetas
          valores={categorias}
          alCambiar={(valores) => ejecutar(() => guardarCategorias(valores), 'No se pudieron guardar las categorías')}
          textoNueva="Nueva categoría de edad"
          soloLectura={!esGestion}
        />
      </section>

      <PrecioPorEdadModal
        abierto={modalAbierto}
        precio={precioEnEdicion}
        torneos={torneosPorEdad}
        categorias={categorias}
        torneoInicial={filtroTorneo === 'TODOS' ? undefined : filtroTorneo}
        alCerrar={() => setModalAbierto(false)}
        alGuardar={guardar}
      />
    </>
  )
}
