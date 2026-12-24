import { Fragment } from 'react'
import type { ReactNode } from 'react'
import { Boton } from './Boton'
import { EstadoVacio } from './EstadoCarga'
import { CLASE_CAMPO_FILTRO } from './Filtro'
import { TAMANIOS_PAGINA, useEsCelular, useTabla } from '../../hooks/useTabla'
import type { ColumnaTabla } from '../../hooks/useTabla'

export type { ColumnaTabla } from '../../hooks/useTabla'

interface TablaProps<T> {
  filas: T[]
  columnas: ColumnaTabla<T>[]
  claveFila: (fila: T) => string
  claseFila?: (fila: T) => string | undefined
  textoVacio: string
  placeholderBusqueda?: string
  tamanioPaginaInicial?: number
  simple?: boolean // listados cortos (ej. 12 meses): sin buscador, orden ni paginado
  // Filas con estado propio (formulario por fila, como Cuotas): la página dibuja la fila o la tarjeta entera.
  renderFila?: (fila: T) => ReactNode
  renderTarjeta?: (fila: T) => ReactNode
  // Totales sobre las filas que quedan después de la búsqueda (ej. saldo de Inscripciones).
  resumen?: (filasFiltradas: T[]) => ReactNode
}

const CLASE_ALINEACION = { izquierda: 'text-left', derecha: 'text-right', centro: 'text-center' } as const
const CLASE_SOLO_DESDE = { lg: 'hidden lg:table-cell', xl: 'hidden xl:table-cell' } as const

function claseCelda<T>(columna: ColumnaTabla<T>): string {
  const visibilidad = columna.soloDesde ? CLASE_SOLO_DESDE[columna.soloDesde] : ''
  return `px-2 py-3 align-middle lg:px-3 lg:first:pl-4 lg:last:pr-4 ${CLASE_ALINEACION[columna.alineacion ?? 'izquierda']} ${visibilidad}`
}

// Tabla de listado con búsqueda, orden por columna y paginado. En celular muestra cada fila como tarjeta.
export function Tabla<T>({
  filas,
  columnas,
  claveFila,
  claseFila,
  textoVacio,
  placeholderBusqueda = 'Buscar…',
  tamanioPaginaInicial,
  simple = false,
  renderFila,
  renderTarjeta,
  resumen,
}: TablaProps<T>) {
  const tabla = useTabla(filas, columnas, simple ? 0 : tamanioPaginaInicial)
  const esCelular = useEsCelular()
  const hayBusqueda = columnas.some((c) => c.buscable)
  const ordenables = columnas.filter((c) => c.valorOrden)

  return (
    <div className="space-y-3">
      <div className={`flex flex-wrap items-center justify-between gap-3 ${simple ? 'hidden' : ''}`}>
        <div className="flex flex-wrap items-center gap-2">
          {hayBusqueda && (
            <div className="relative w-full sm:w-72">
              <span
                aria-hidden
                className="material-symbols-outlined pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-gray-400"
              >
                search
              </span>
              <input
                type="search"
                aria-label="Buscar"
                placeholder={placeholderBusqueda}
                value={tabla.busqueda}
                onChange={(evento) => tabla.setBusqueda(evento.target.value)}
                className={`${CLASE_CAMPO_FILTRO} w-full pl-9`}
              />
            </div>
          )}
          {esCelular && ordenables.length > 0 && (
            <select
              aria-label="Ordenar por"
              value={tabla.orden ? `${tabla.orden.columnaId}:${tabla.orden.direccion}` : ''}
              onChange={(evento) => {
                const [columnaId, direccion] = evento.target.value.split(':')
                tabla.setOrden(columnaId ? { columnaId, direccion: direccion as 'asc' | 'desc' } : null)
              }}
              className={CLASE_CAMPO_FILTRO}
            >
              <option value="">Orden original</option>
              {ordenables.flatMap((c) => [
                <option key={`${c.id}:asc`} value={`${c.id}:asc`}>
                  {c.encabezado} ↑
                </option>,
                <option key={`${c.id}:desc`} value={`${c.id}:desc`}>
                  {c.encabezado} ↓
                </option>,
              ])}
            </select>
          )}
        </div>
        {resumen && tabla.totalFiltradas > 0 && <div className="text-sm text-gray-600">{resumen(tabla.filasOrdenadas)}</div>}
        <p className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-600 tabular-nums">
          {tabla.totalFiltradas === 0
            ? 'Sin resultados'
            : `${tabla.desde + 1}–${tabla.hasta} de ${tabla.totalFiltradas}`}
        </p>
      </div>

      {tabla.totalFiltradas === 0 ? (
        <EstadoVacio
          icono={filas.length === 0 ? 'inbox' : 'search_off'}
          mensaje={filas.length === 0 ? textoVacio : 'Ninguna fila coincide con la búsqueda.'}
        />
      ) : esCelular ? (
        <ul className="space-y-2">
          {tabla.filasVisibles.map((fila) =>
            renderTarjeta ? (
              <li key={claveFila(fila)}>{renderTarjeta(fila)}</li>
            ) : (
              <li key={claveFila(fila)}>
                <TarjetaFila fila={fila} columnas={columnas} clase={claseFila?.(fila)} />
              </li>
            ),
          )}
        </ul>
      ) : (
        <div className="scroll-fino overflow-x-auto rounded-2xl bg-white shadow-tarjeta ring-1 ring-gray-200">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-200 bg-gray-50 text-[0.6875rem] tracking-wider text-gray-500 uppercase">
              <tr>
                {columnas.map((columna) => {
                  const ordenActual = tabla.orden?.columnaId === columna.id ? tabla.orden.direccion : null
                  return (
                    <th
                      key={columna.id}
                      className={`${claseCelda(columna)} py-2.5 font-semibold lg:whitespace-nowrap`}
                      aria-sort={ordenActual === 'asc' ? 'ascending' : ordenActual === 'desc' ? 'descending' : undefined}
                    >
                      {columna.valorOrden ? (
                        <button
                          type="button"
                          onClick={() => tabla.alternarOrden(columna.id)}
                          className="inline-flex items-center gap-1 font-semibold tracking-wide uppercase hover:text-marino-800"
                        >
                          {columna.encabezado}
                          <span
                            aria-hidden
                            className={`material-symbols-outlined text-base! ${ordenActual ? 'text-brand' : 'text-gray-300'}`}
                          >
                            {ordenActual === 'desc' ? 'arrow_downward' : 'arrow_upward'}
                          </span>
                        </button>
                      ) : (
                        columna.encabezado
                      )}
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 *:transition-colors *:duration-150 *:hover:bg-brand-50/50">
              {tabla.filasVisibles.map((fila) =>
                renderFila ? (
                  <Fragment key={claveFila(fila)}>{renderFila(fila)}</Fragment>
                ) : (
                  <tr key={claveFila(fila)} className={claseFila?.(fila)}>
                    {columnas.map((columna) => (
                      <td key={columna.id} className={claseCelda(columna)}>
                        {columna.celda(fila)}
                      </td>
                    ))}
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      )}

      {!simple && tabla.totalFiltradas > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-xs text-gray-600">
            Mostrar
            <select
              value={tabla.tamanioPagina}
              onChange={(evento) => tabla.setTamanioPagina(Number(evento.target.value))}
              className={CLASE_CAMPO_FILTRO}
            >
              {TAMANIOS_PAGINA.map((tamanio) => (
                <option key={tamanio} value={tamanio}>
                  {tamanio === 0 ? 'Todas' : tamanio}
                </option>
              ))}
            </select>
          </label>
          {tabla.totalPaginas > 1 && (
            <div className="flex items-center gap-2">
              <Boton
                variante="secundario"
                icono="chevron_left"
                aria-label="Página anterior"
                disabled={tabla.pagina === 1}
                onClick={() => tabla.setPagina(tabla.pagina - 1)}
              >
                <span className="hidden sm:inline">Anterior</span>
              </Boton>
              <span className="text-xs font-medium text-gray-600 tabular-nums">
                Página {tabla.pagina} de {tabla.totalPaginas}
              </span>
              <Boton
                variante="secundario"
                aria-label="Página siguiente"
                disabled={tabla.pagina === tabla.totalPaginas}
                onClick={() => tabla.setPagina(tabla.pagina + 1)}
              >
                <span className="hidden sm:inline">Siguiente</span>
                <span aria-hidden className="material-symbols-outlined -mr-0.5 text-lg!">
                  chevron_right
                </span>
              </Boton>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// Tarjeta genérica de celular: título + pares encabezado/valor + acciones al pie.
function TarjetaFila<T>({ fila, columnas, clase }: { fila: T; columnas: ColumnaTabla<T>[]; clase?: string }) {
  const principal = columnas.find((c) => c.principalEnTarjeta)
  const pie = columnas.filter((c) => c.pieDeTarjeta)
  const resto = columnas.filter((c) => c !== principal && !c.pieDeTarjeta && !c.ocultarEnTarjeta)
  return (
    <div className={`rounded-2xl bg-white p-4 text-sm shadow-tarjeta ring-1 ring-gray-200 ${clase ?? ''}`}>
      {principal && <div className="mb-3 border-b border-gray-100 pb-3 font-semibold text-marino-900">{principal.celda(fila)}</div>}
      <dl className="space-y-1.5">
        {resto.map((columna) => (
          <div key={columna.id} className="flex justify-between gap-4">
            <dt className="text-gray-500">{columna.encabezado}</dt>
            <dd className="text-right tabular-nums">{columna.celda(fila)}</dd>
          </div>
        ))}
      </dl>
      {pie.length > 0 && (
        <div className="mt-3 flex justify-end gap-3 border-t border-gray-100 pt-2">
          {pie.map((columna) => (
            <div key={columna.id}>{columna.celda(fila)}</div>
          ))}
        </div>
      )}
    </div>
  )
}
