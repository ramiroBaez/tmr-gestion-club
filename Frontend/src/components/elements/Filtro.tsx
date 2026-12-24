import type { ReactNode } from 'react'

export const CLASE_CAMPO_FILTRO =
  'h-10 rounded-lg border border-gray-300 bg-white px-3 text-sm shadow-xs transition-colors hover:border-gray-400'

// Etiqueta + control de un filtro de listado (Año, Mes, Alumno, Estado…).
export function Filtro({ etiqueta, id, children }: { etiqueta: string; id: string; children: ReactNode }) {
  return (
    <div>
      <label className="mb-1.5 block text-xs font-semibold tracking-wide text-gray-500 uppercase" htmlFor={id}>
        {etiqueta}
      </label>
      {children}
    </div>
  )
}
