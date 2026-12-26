import { ESTADOS_PAGO_CUOTA, type EstadoPagoCuota } from '../../constants/estadoPagoCuota.constants'
import { FORMATO_PESOS, formatearFecha } from '../../constants/formato.constants'
import { VALORES_MES } from '../../constants/mes.constants'
import type { PagoCuota } from '../../types/pagoCuota'

// Lo mínimo que se dibuja de cada mes (el portal de alumnos no recibe el resto).
export type CuotaDeMesa = Pick<PagoCuota, 'id' | 'mes' | 'pago' | 'fechaPago' | 'medioDePago' | 'clasesPagadas' | 'cuota' | 'estado'> & {
  noVino?: boolean
  recibidoPor?: PagoCuota['recibidoPor']
}

interface MesaDelAnioProps<T extends CuotaDeMesa> {
  anio: number
  cuotas: T[]
  alCobrar?: (cuota: T) => void // sin esto, la mesa es solo para mirar
}

const HOY = new Date()
const ICONO: Record<EstadoPagoCuota, string> = {
  [ESTADOS_PAGO_CUOTA.PAGO]: 'check',
  [ESTADOS_PAGO_CUOTA.DEBE]: 'priority_high',
  [ESTADOS_PAGO_CUOTA.POR_VENCER]: 'schedule',
  [ESTADOS_PAGO_CUOTA.INACTIVO]: 'remove',
  [ESTADOS_PAGO_CUOTA.EXENTO]: 'star',
}
// La "pelotita" de cada mes: lima = pagó, roja = debe, hueca = todavía no hay nada que cobrar.
const PELOTITA: Record<EstadoPagoCuota, string> = {
  [ESTADOS_PAGO_CUOTA.PAGO]: 'bg-acento text-marino-950',
  [ESTADOS_PAGO_CUOTA.DEBE]: 'bg-red-600 text-white',
  [ESTADOS_PAGO_CUOTA.POR_VENCER]: 'text-white ring-2 ring-white/60 ring-inset',
  [ESTADOS_PAGO_CUOTA.INACTIVO]: 'text-white ring-2 ring-white/30 ring-inset',
  [ESTADOS_PAGO_CUOTA.EXENTO]: 'bg-white text-brand',
}

function Mes<T extends CuotaDeMesa>({ cuota, esActual, alCobrar }: { cuota: T; esActual: boolean; alCobrar?: (cuota: T) => void }) {
  const debe = cuota.estado === ESTADOS_PAGO_CUOTA.DEBE
  const sinPagar = debe || cuota.estado === ESTADOS_PAGO_CUOTA.POR_VENCER
  const sePuedeCobrar = sinPagar && alCobrar !== undefined
  const detalle = cuota.pago
    ? [
        cuota.fechaPago && formatearFecha(cuota.fechaPago),
        cuota.clasesPagadas ? `${cuota.clasesPagadas} ${cuota.clasesPagadas === 1 ? 'clase' : 'clases'}` : cuota.medioDePago,
        cuota.recibidoPor && `recibió ${cuota.recibidoPor}`,
      ]
        .filter(Boolean)
        .join(', ')
    : sePuedeCobrar
      ? 'Registrar pago'
      : cuota.noVino
        ? 'No vino'
        : ''
  const contenido = (
    <>
      <span className="flex items-center justify-between gap-1">
        <span className={`font-display text-lg leading-none font-semibold ${debe ? 'text-marino-900' : 'text-white'}`}>
          {cuota.mes}
          {esActual && <span className="sr-only"> (mes actual)</span>}
        </span>
        <span aria-hidden className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${PELOTITA[cuota.estado]}`}>
          <span className="material-symbols-outlined text-base! font-bold!">{ICONO[cuota.estado]}</span>
        </span>
      </span>
      <span className="mt-2 block">
        <span className={`block text-xs ${debe ? 'font-semibold text-red-700' : 'text-white'}`}>{cuota.estado}</span>
        {(cuota.pago || sinPagar) && (
          <span className={`block text-base font-semibold tabular-nums ${debe ? 'text-marino-900' : 'text-white'}`}>
            {FORMATO_PESOS.format(cuota.cuota)}
          </span>
        )}
        {detalle && (
          <span className={`block text-xs ${debe ? 'text-brand-dark' : 'text-white/90'} ${sePuedeCobrar ? 'underline underline-offset-2' : ''}`}>
            {detalle}
          </span>
        )}
      </span>
    </>
  )
  const clase = `flex min-h-30 w-full flex-col rounded-lg p-2.5 text-left ${debe ? 'bg-white' : ''} ${
    esActual ? 'outline-2 outline-offset-1 outline-acento' : ''
  }`
  return sePuedeCobrar ? (
    <button type="button" onClick={() => alCobrar(cuota)} className={`${clase} transition-colors ${debe ? 'hover:bg-brand-50' : 'hover:bg-white/10'}`}>
      {contenido}
    </button>
  ) : (
    <div className={clase}>{contenido}</div>
  )
}

// El año del alumno como una mesa de tenis de mesa vista desde arriba: seis meses de cada lado de la red
// y la línea central entre las dos filas. En celular la mesa se para: la red queda horizontal.
export function MesaDelAnio<T extends CuotaDeMesa>({ anio, cuotas, alCobrar }: MesaDelAnioProps<T>) {
  const mitades = [cuotas.slice(0, 6), cuotas.slice(6)]
  return (
    <div className="flex flex-col rounded-md border-3 border-white bg-brand-dark shadow-elevada ring-1 ring-marino-800/30 lg:flex-row">
      {mitades.map((mitad, indice) => (
        <div key={indice} className="contents">
          {indice === 1 && (
            <div
              aria-hidden
              className="-mx-3 h-2 shrink-0 rounded-full bg-marino-900 bg-[repeating-linear-gradient(45deg,transparent_0_3px,rgb(255_255_255/0.28)_3px_4px),repeating-linear-gradient(-45deg,transparent_0_3px,rgb(255_255_255/0.28)_3px_4px)] lg:mx-0 lg:-my-3 lg:h-auto lg:w-2"
            />
          )}
          <ul
            aria-label={indice === 0 ? `Enero a junio de ${anio}` : `Julio a diciembre de ${anio}`}
            className="relative grid flex-1 grid-cols-2 gap-x-4 gap-y-2 p-2.5 lg:grid-cols-3 lg:gap-x-2 lg:gap-y-4"
          >
            <li aria-hidden className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-white/80 lg:inset-x-0 lg:inset-y-auto lg:top-1/2 lg:left-0 lg:h-0.5 lg:w-full lg:translate-x-0 lg:-translate-y-1/2" />
            {mitad.map((cuota) => (
              <li key={cuota.id} className="flex">
                <Mes
                  cuota={cuota}
                  esActual={anio === HOY.getFullYear() && cuota.mes === VALORES_MES[HOY.getMonth()]}
                  alCobrar={alCobrar}
                />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}
