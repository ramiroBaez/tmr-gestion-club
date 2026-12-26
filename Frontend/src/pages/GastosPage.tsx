import { useState } from 'react'
import { TarjetaIndicador } from '../components/cards/TarjetaIndicador'
import { Boton } from '../components/elements/Boton'
import { BotonIcono } from '../components/elements/BotonIcono'
import { PageHeader } from '../components/elements/PageHeader'
import { SelectorMes } from '../components/elements/SelectorMes'
import { Tabla } from '../components/elements/Tabla'
import type { ColumnaTabla } from '../components/elements/Tabla'
import { GastoFijoModal } from '../components/modals/GastoFijoModal'
import { GastoModal } from '../components/modals/GastoModal'
import { VALORES_MES, type Mes } from '../constants/mes.constants'
import { useConfiguracion } from '../hooks/useConfiguracion'
import { useAvisos } from '../hooks/useAvisos'
import { useGastos } from '../hooks/useGastos'
import { useGastosFijos } from '../hooks/useGastosFijos'
import { ErrorApi } from '../hooks/apiCliente'
import type { Gasto } from '../types/gasto'
import type { GastoFijo } from '../types/gastoFijo'
import type { GastoFormInput } from '../types/schemas/gasto.schema'
import type { GastoFijoFormInput } from '../types/schemas/gastoFijo.schema'
import { FORMATO_PESOS, formatearFecha } from '../constants/formato.constants'
import { Cargando, MensajeError } from '../components/elements/EstadoCarga'

const MES_ACTUAL = VALORES_MES[new Date().getMonth()]

// Gastos del club mes por mes. Los gastos fijos (luz, alquiler del salón) se generan solos cada mes:
// solo hay que cambiarles el monto cuando haga falta.
export function GastosPage() {
  const { gastos, cargando, error, crearGasto, actualizarGasto, eliminarGasto, recargar: recargarGastos } = useGastos()
  const { gastosFijos, crearGastoFijo, actualizarGastoFijo, eliminarGastoFijo, recargar: recargarFijos } = useGastosFijos()
  const { configuracion, recargar: recargarConfiguracion } = useConfiguracion()
  const [mes, setMes] = useState<Mes>(MES_ACTUAL)
  const { avisar, confirmar } = useAvisos()
  const [modalAbierto, setModalAbierto] = useState(false)
  const [gastoEnEdicion, setGastoEnEdicion] = useState<Gasto | null>(null)
  const [modalFijoAbierto, setModalFijoAbierto] = useState(false)
  const [fijoEnEdicion, setFijoEnEdicion] = useState<GastoFijo | null>(null)
  const [errorAccion, setErrorAccion] = useState<string | null>(null)

  const anio = configuracion?.general.anioActivo
  const categorias = configuracion?.general.categoriasGasto ?? []

  // Solo los del mes y año elegidos (la fecha viene como datetime ISO: los 4 primeros dígitos son el año).
  const gastosDelMes = gastos.filter((g) => g.mes === mes && (anio === undefined || g.fecha.startsWith(String(anio))))
  const totalMes = gastosDelMes.reduce((total, g) => total + g.monto, 0)
  const totalFijos = gastosDelMes.filter((g) => g.gastoFijoId).reduce((total, g) => total + g.monto, 0)
  const totalFijosMensual = gastosFijos.filter((f) => f.activo).reduce((total, f) => total + f.monto, 0)

  function abrirNuevo() {
    setGastoEnEdicion(null)
    setModalAbierto(true)
  }

  function abrirEdicion(gasto: Gasto) {
    setGastoEnEdicion(gasto)
    setModalAbierto(true)
  }

  async function guardar(datos: GastoFormInput) {
    if (gastoEnEdicion) {
      await actualizarGasto(gastoEnEdicion.id, datos)
      // El nuevo monto de un gasto fijo se propaga a los meses siguientes: se recarga el catálogo de fijos.
      if (gastoEnEdicion.gastoFijoId) await recargarFijos()
    } else {
      await crearGasto(datos)
    }
    // Una categoría nueva queda en el catálogo de Configuración: se recarga para sugerirla.
    if (!categorias.includes(datos.categoria)) await recargarConfiguracion()
    avisar('Gasto guardado')
  }

  async function confirmarEliminar(gasto: Gasto) {
    if (!(await confirmar({ titulo: 'Eliminar gasto', mensaje: `Se borra el gasto "${gasto.categoria}" de ${formatearFecha(gasto.fecha)}.`, textoConfirmar: 'Eliminar' }))) return
    setErrorAccion(null)
    try {
      await eliminarGasto(gasto.id)
      avisar('Gasto eliminado')
    } catch {
      setErrorAccion('No se pudo eliminar el gasto')
    }
  }

  function abrirFijo(fijo: GastoFijo | null) {
    setFijoEnEdicion(fijo)
    setModalFijoAbierto(true)
  }

  async function guardarFijo(datos: GastoFijoFormInput) {
    const { desdeMes, ...resto } = datos
    if (fijoEnEdicion) await actualizarGastoFijo(fijoEnEdicion.id, resto)
    else await crearGastoFijo({ ...resto, desdeMes })
    // Los gastos del mes se generaron/cambiaron en el servidor.
    await recargarGastos()
    if (!categorias.includes(datos.categoria)) await recargarConfiguracion()
    avisar('Gasto fijo guardado')
  }

  async function confirmarEliminarFijo(fijo: GastoFijo) {
    if (
      !(await confirmar({
        titulo: 'Borrar gasto fijo',
        mensaje: `Se borra el gasto fijo "${fijo.categoria}". Los meses ya cargados quedan como gastos comunes y se quitan los siguientes que no hayas editado.`,
        textoConfirmar: 'Borrar',
      }))
    )
      return
    setErrorAccion(null)
    try {
      await eliminarGastoFijo(fijo.id)
      await recargarGastos()
      avisar('Gasto fijo borrado')
    } catch (error) {
      setErrorAccion(error instanceof ErrorApi ? error.message : 'No se pudo borrar el gasto fijo')
    }
  }

  // Vista compacta: categoría con su detalle abajo y la fecha.
  const columnas: ColumnaTabla<Gasto>[] = [
    {
      id: 'categoria',
      encabezado: 'Categoría',
      celda: (gasto) => (
        <div>
          <p className="font-medium text-gray-900">
            {gasto.categoria}
            {gasto.gastoFijoId && (
              <span className="ml-2 rounded-full bg-brand-50 px-2 py-0.5 align-middle text-xs font-medium text-brand">Fijo</span>
            )}
          </p>
          {gasto.detalle && <p className="text-xs text-gray-500">{gasto.detalle}</p>}
        </div>
      ),
      valorOrden: (gasto) => gasto.categoria,
      buscable: (gasto) => `${gasto.categoria} ${gasto.detalle ?? ''}`,
      principalEnTarjeta: true,
    },
    {
      id: 'fecha',
      encabezado: 'Fecha',
      celda: (gasto) => <span className="text-gray-700">{formatearFecha(gasto.fecha)}</span>,
      valorOrden: (gasto) => gasto.fecha,
    },
    {
      id: 'monto',
      encabezado: 'Monto',
      celda: (gasto) => <span className="font-medium text-gray-900">{FORMATO_PESOS.format(gasto.monto)}</span>,
      valorOrden: (gasto) => gasto.monto,
      alineacion: 'derecha',
    },
    {
      id: 'acciones',
      encabezado: '',
      pieDeTarjeta: true,
      alineacion: 'derecha',
      celda: (gasto) => (
        <div className="flex justify-end gap-1">
          <BotonIcono icono="edit" etiqueta="Editar" onClick={() => abrirEdicion(gasto)} />
          <BotonIcono icono="delete" etiqueta="Eliminar" variante="peligro" onClick={() => confirmarEliminar(gasto)} />
        </div>
      ),
    },
  ]

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-x-4">
        <PageHeader
          titulo="Gastos"
          descripcion="Elegí el mes para ver sus gastos. Los gastos fijos (luz, alquiler del salón) aparecen solos cada mes: solo cambiales el monto si hace falta."
        />
        <Boton icono="add" onClick={abrirNuevo}>Nuevo gasto</Boton>
      </div>

      <SelectorMes mes={mes} alCambiar={setMes} anio={anio} />

      {cargando && <Cargando />}
      {error && <MensajeError mensaje={error} />}
      {errorAccion && <MensajeError mensaje={errorAccion} />}

      {!cargando && !error && (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
            <TarjetaIndicador className="col-span-2 sm:col-span-1" titulo={`Gastos de ${mes}`} valor={FORMATO_PESOS.format(totalMes)} icono="receipt_long" />
            <TarjetaIndicador titulo="Fijos" valor={FORMATO_PESOS.format(totalFijos)} icono="event_repeat" />
            <TarjetaIndicador titulo="Otros" valor={FORMATO_PESOS.format(totalMes - totalFijos)} icono="shopping_bag" />
          </div>

          {/* key: al cambiar de mes la tabla vuelve a empezar (búsqueda y orden). */}
          <Tabla
            key={mes}
            filas={gastosDelMes}
            columnas={columnas}
            claveFila={(gasto) => gasto.id}
            textoVacio={`No hay gastos en ${mes}.`}
            placeholderBusqueda="Buscar categoría o detalle…"
          />

          <section className="rounded-2xl bg-white p-5 shadow-tarjeta ring-1 ring-gray-200 sm:p-6">
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold tracking-wide text-marino-900 uppercase">Gastos fijos</h2>
              <Boton icono="add" variante="secundario" onClick={() => abrirFijo(null)}>Nuevo gasto fijo</Boton>
            </div>
            <p className="mb-4 text-sm text-gray-500">
              Se repiten todos los meses: al crearlos se generan los meses del año. Total fijo por mes:{' '}
              <span className="font-semibold">{FORMATO_PESOS.format(totalFijosMensual)}</span>
            </p>
            {gastosFijos.length === 0 ? (
              <p className="text-sm text-gray-500">Todavía no hay gastos fijos. Agregá la luz, el alquiler del salón, etc.</p>
            ) : (
              <ul className="divide-y divide-gray-100">
                {gastosFijos.map((fijo) => (
                  <li key={fijo.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div className={fijo.activo ? '' : 'opacity-60'}>
                      <p className="font-medium text-gray-900">
                        {fijo.categoria}
                        {!fijo.activo && <span className="ml-2 text-xs font-normal text-gray-500">(inactivo)</span>}
                      </p>
                      {fijo.detalle && <p className="text-xs text-gray-500">{fijo.detalle}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`font-medium ${fijo.activo ? 'text-gray-900' : 'text-gray-500'}`}>{FORMATO_PESOS.format(fijo.monto)}</span>
                      <BotonIcono icono="edit" etiqueta="Editar" onClick={() => abrirFijo(fijo)} />
                      <BotonIcono icono="delete" etiqueta="Borrar" variante="peligro" onClick={() => confirmarEliminarFijo(fijo)} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      <GastoModal
        abierto={modalAbierto}
        gasto={gastoEnEdicion}
        categorias={categorias}
        alCerrar={() => setModalAbierto(false)}
        alGuardar={guardar}
      />
      <GastoFijoModal
        abierto={modalFijoAbierto}
        gastoFijo={fijoEnEdicion}
        categorias={categorias}
        alCerrar={() => setModalFijoAbierto(false)}
        alGuardar={guardarFijo}
      />
    </>
  )
}
