import { useState } from 'react'
import { FORMATO_PESOS } from '../../constants/formato.constants'
import type { ResumenMensual } from '../../types/resumenAnual'

const pesos = (valor: number) => FORMATO_PESOS.format(valor)
const FORMATO_EJE = new Intl.NumberFormat('es-AR', { notation: 'compact', maximumFractionDigits: 1 })

// Par validado para daltonismo (ΔE 24). El ámbar tiene poco contraste con el blanco: los valores exactos
// están en la tabla de abajo.
const SERIES = [
  { clave: 'ingresos', etiqueta: 'Ingresos', color: 'bg-brand' },
  { clave: 'totalEgresos', etiqueta: 'Egresos', color: 'bg-[#d08a1e]' },
] as const

// Escala con números redondos: 4 divisiones de 1, 2, 2,5 o 5 × 10ⁿ.
function escalaRedonda(maximo: number): number[] {
  const paso = maximo / 4
  const potencia = 10 ** Math.floor(Math.log10(paso))
  const redondo = [1, 2, 2.5, 5, 10].find((m) => m * potencia >= paso)! * potencia
  return [0, 1, 2, 3, 4].map((i) => i * redondo)
}

// Ingresos y egresos de cada mes, lado a lado. Al pasar por un mes (o con Tab) muestra los números.
export function GraficoAnual({ meses }: { meses: ResumenMensual[] }) {
  const [activo, setActivo] = useState<number | null>(null)
  const maximo = Math.max(...meses.flatMap((m) => [m.ingresos, m.totalEgresos]))
  if (maximo <= 0) return null
  const marcas = escalaRedonda(maximo)
  const tope = marcas[marcas.length - 1]
  const mes = activo === null ? null : meses[activo]

  return (
    <figure className="mb-6 rounded-2xl bg-white p-4 shadow-tarjeta ring-1 ring-gray-200 sm:p-5">
      <figcaption className="mb-5 flex min-h-6 flex-wrap items-center justify-between gap-x-6 gap-y-2 text-sm">
        <span className="flex gap-4 text-gray-600">
          {SERIES.map((s) => (
            <span key={s.clave} className="flex items-center gap-2">
              <span aria-hidden className={`h-3 w-3 rounded-sm ${s.color}`} />
              {s.etiqueta}
            </span>
          ))}
        </span>
        <span aria-live="polite" className="text-gray-600 tabular-nums">
          {mes ? (
            <>
              <strong className="text-gray-900">{mes.mes}</strong>: ingresos {pesos(mes.ingresos)}, egresos {pesos(mes.totalEgresos)}, ganancia{' '}
              <strong className={mes.ganancia < 0 ? 'text-red-700' : 'text-gray-900'}>{pesos(mes.ganancia)}</strong>
            </>
          ) : (
            <span className="text-gray-500">Pasá por un mes para ver los números</span>
          )}
        </span>
      </figcaption>
      <div className="relative ml-12 h-56">
        {marcas.map((marca) => (
          <div key={marca} aria-hidden className="absolute inset-x-0 border-t border-gray-100" style={{ bottom: `${(marca / tope) * 100}%` }}>
            <span className="absolute right-full -translate-y-1/2 pr-2 text-xs whitespace-nowrap text-gray-500 tabular-nums">
              {FORMATO_EJE.format(marca)}
            </span>
          </div>
        ))}
        <div className="absolute inset-0 flex" onMouseLeave={() => setActivo(null)}>
          {meses.map((m, indice) => (
            <button
              key={m.mes}
              type="button"
              aria-label={`${m.mes}: ingresos ${pesos(m.ingresos)}, egresos ${pesos(m.totalEgresos)}, ganancia ${pesos(m.ganancia)}`}
              onMouseEnter={() => setActivo(indice)}
              onFocus={() => setActivo(indice)}
              onBlur={() => setActivo(null)}
              onClick={() => setActivo(indice)}
              className={`flex h-full flex-1 cursor-default! items-end justify-center gap-0.5 rounded-t-md px-0.5 ${activo === indice ? 'bg-brand-50' : ''}`}
            >
              {SERIES.map((s) => (
                <span key={s.clave} className={`block w-full max-w-4 rounded-t ${s.color}`} style={{ height: `${(m[s.clave] / tope) * 100}%` }} />
              ))}
            </button>
          ))}
        </div>
      </div>
      <div aria-hidden className="mt-2 ml-12 flex text-xs text-gray-500">
        {meses.map((m) => (
          <span key={m.mes} className="flex-1 text-center">
            {m.mes.slice(0, 1)}
            <span className="hidden sm:inline">{m.mes.slice(1, 3)}</span>
          </span>
        ))}
      </div>
    </figure>
  )
}
