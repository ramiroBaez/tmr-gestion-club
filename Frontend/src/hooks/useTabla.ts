import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'

export type ValorOrden = string | number | boolean | null | undefined

export interface ColumnaTabla<T> {
  id: string
  encabezado: string
  celda: (fila: T) => ReactNode
  valorOrden?: (fila: T) => ValorOrden // sin esto la columna no se puede ordenar
  buscable?: (fila: T) => string // texto que entra en la búsqueda
  alineacion?: 'izquierda' | 'derecha' | 'centro'
  principalEnTarjeta?: boolean // título de la tarjeta en celular
  ocultarEnTarjeta?: boolean
  pieDeTarjeta?: boolean // acciones: van al pie de la tarjeta, sin etiqueta
  soloDesde?: 'lg' | 'xl' // en tablets se oculta para que la tabla entre sin desplazarse
}

export type DireccionOrden = 'asc' | 'desc'
export interface OrdenTabla {
  columnaId: string
  direccion: DireccionOrden
}

export const TAMANIOS_PAGINA = [25, 50, 100, 0] as const // 0 = todas

const COLLATOR = new Intl.Collator('es', { numeric: true, sensitivity: 'base' })

// Minúsculas y sin tildes: "Hernández" encuentra "Hernandez".
export function normalizarTexto(texto: string): string {
  return texto.toLocaleLowerCase('es').normalize('NFD').replace(/\p{Diacritic}/gu, '')
}

function compararValores(a: ValorOrden, b: ValorOrden): number {
  // Los vacíos van siempre al final.
  const aVacio = a === null || a === undefined || a === ''
  const bVacio = b === null || b === undefined || b === ''
  if (aVacio || bVacio) return aVacio === bVacio ? 0 : aVacio ? 1 : -1
  if (typeof a === 'string' && typeof b === 'string') return COLLATOR.compare(a, b)
  return Number(a) - Number(b)
}

// Búsqueda, orden y paginado del lado del cliente (el backend devuelve todo en un solo fetch).
export function useTabla<T>(filas: T[], columnas: ColumnaTabla<T>[], tamanioPaginaInicial = 50) {
  const [busqueda, setBusqueda] = useState('')
  const [orden, setOrden] = useState<OrdenTabla | null>(null)
  const [tamanioPagina, setTamanioPagina] = useState<number>(tamanioPaginaInicial)
  const [pagina, setPagina] = useState(1)

  // Al cambiar los filtros de la página (cambia la cantidad de filas), la búsqueda, el orden o el tamaño
  // se vuelve a la página 1. Se compara una clave primitiva: las páginas pueden pasar un array nuevo en
  // cada render, y recargar la lista tras guardar una fila no debe sacar al usuario de su página.
  const claveReinicio = `${filas.length}|${busqueda}|${orden?.columnaId ?? ''}:${orden?.direccion ?? ''}|${tamanioPagina}`
  const [claveAnterior, setClaveAnterior] = useState(claveReinicio)
  if (claveAnterior !== claveReinicio) {
    setClaveAnterior(claveReinicio)
    setPagina(1)
  }

  const filasFiltradas = useMemo(() => {
    const termino = normalizarTexto(busqueda.trim())
    if (!termino) return filas
    const buscables = columnas.filter((c) => c.buscable)
    return filas.filter((fila) => buscables.some((c) => normalizarTexto(c.buscable!(fila)).includes(termino)))
  }, [filas, columnas, busqueda])

  const filasOrdenadas = useMemo(() => {
    const columna = orden && columnas.find((c) => c.id === orden.columnaId)
    if (!orden || !columna?.valorOrden) return filasFiltradas
    const signo = orden.direccion === 'asc' ? 1 : -1
    // Array.prototype.sort es estable: a igual valor se respeta el orden del backend.
    return [...filasFiltradas].sort((a, b) => {
      const va = columna.valorOrden!(a)
      const vb = columna.valorOrden!(b)
      const vacioA = va === null || va === undefined || va === ''
      const vacioB = vb === null || vb === undefined || vb === ''
      if (vacioA || vacioB) return compararValores(va, vb)
      return signo * compararValores(va, vb)
    })
  }, [filasFiltradas, columnas, orden])

  const totalFiltradas = filasOrdenadas.length
  const totalPaginas = tamanioPagina === 0 ? 1 : Math.max(1, Math.ceil(totalFiltradas / tamanioPagina))
  const paginaActual = Math.min(pagina, totalPaginas)
  const desde = tamanioPagina === 0 ? 0 : (paginaActual - 1) * tamanioPagina
  const hasta = tamanioPagina === 0 ? totalFiltradas : Math.min(desde + tamanioPagina, totalFiltradas)
  const filasVisibles = filasOrdenadas.slice(desde, hasta)

  // Ciclo de un encabezado: ascendente → descendente → sin orden (vuelve al del backend).
  function alternarOrden(columnaId: string) {
    setOrden((actual) => {
      if (!actual || actual.columnaId !== columnaId) return { columnaId, direccion: 'asc' }
      if (actual.direccion === 'asc') return { columnaId, direccion: 'desc' }
      return null
    })
  }

  return {
    busqueda,
    setBusqueda,
    orden,
    setOrden,
    alternarOrden,
    tamanioPagina,
    setTamanioPagina,
    pagina: paginaActual,
    setPagina,
    totalPaginas,
    totalFiltradas,
    filasOrdenadas,
    desde,
    hasta,
    filasVisibles,
  }
}

const CONSULTA_CELULAR = '(max-width: 767px)' // por debajo del breakpoint md de Tailwind

// Una sola vista montada a la vez: las filas con formulario propio (Cuotas) no se duplican.
export function useEsCelular(): boolean {
  const [esCelular, setEsCelular] = useState(() => window.matchMedia(CONSULTA_CELULAR).matches)
  useEffect(() => {
    const consulta = window.matchMedia(CONSULTA_CELULAR)
    const alCambiar = (evento: MediaQueryListEvent) => setEsCelular(evento.matches)
    consulta.addEventListener('change', alCambiar)
    return () => consulta.removeEventListener('change', alCambiar)
  }, [])
  return esCelular
}
