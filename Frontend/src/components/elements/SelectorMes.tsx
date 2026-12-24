import { VALORES_MES, type Mes } from '../../constants/mes.constants'
import { Boton } from './Boton'

interface SelectorMesProps {
  mes: Mes
  alCambiar: (mes: Mes) => void
  anio?: number
}

const MES_ACTUAL = VALORES_MES[new Date().getMonth()]

// Selector de mes: flechas + desplegable, como un calendario (con atajo para volver al mes actual).
export function SelectorMes({ mes, alCambiar, anio }: SelectorMesProps) {
  const indiceMes = VALORES_MES.indexOf(mes)
  return (
    <div className="mb-6 flex flex-wrap items-center gap-3">
      <div className="flex items-center rounded-lg bg-white shadow-xs ring-1 ring-gray-300">
        <button
          type="button"
          aria-label="Mes anterior"
          disabled={indiceMes === 0}
          onClick={() => alCambiar(VALORES_MES[indiceMes - 1])}
          className="rounded-l-lg p-2 text-gray-600 hover:bg-gray-50 disabled:opacity-30"
        >
          <span aria-hidden className="material-symbols-outlined">chevron_left</span>
        </button>
        <select
          aria-label="Mes"
          value={mes}
          onChange={(evento) => alCambiar(evento.target.value as Mes)}
          className="border-x border-gray-200 bg-white px-3 py-2 text-sm font-semibold text-marino-800"
        >
          {VALORES_MES.map((m) => (
            <option key={m} value={m}>
              {m} {anio ?? ''}
            </option>
          ))}
        </select>
        <button
          type="button"
          aria-label="Mes siguiente"
          disabled={indiceMes === VALORES_MES.length - 1}
          onClick={() => alCambiar(VALORES_MES[indiceMes + 1])}
          className="rounded-r-lg p-2 text-gray-600 hover:bg-gray-50 disabled:opacity-30"
        >
          <span aria-hidden className="material-symbols-outlined">chevron_right</span>
        </button>
      </div>
      {mes !== MES_ACTUAL && (
        <Boton variante="secundario" onClick={() => alCambiar(MES_ACTUAL)}>
          Volver a {MES_ACTUAL}
        </Boton>
      )}
    </div>
  )
}
