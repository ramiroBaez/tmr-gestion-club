interface OpcionSegmento<T extends string> {
  valor: T
  etiqueta: string
  cantidad?: number // se muestra como contador al lado de la etiqueta
}

interface FiltroSegmentadoProps<T extends string> {
  etiqueta: string // para lectores de pantalla
  opciones: OpcionSegmento<T>[]
  valor: T
  alCambiar: (valor: T) => void
}

// Botones pegados para filtros de pocas opciones (Activos / Inactivos / Todos): se cambia con un solo clic.
export function FiltroSegmentado<T extends string>({ etiqueta, opciones, valor, alCambiar }: FiltroSegmentadoProps<T>) {
  return (
    <div role="group" aria-label={etiqueta} className="inline-flex h-10 rounded-lg bg-gray-100 p-1 ring-1 ring-gray-200 ring-inset">
      {opciones.map((opcion) => {
        const elegida = opcion.valor === valor
        return (
          <button
            key={opcion.valor}
            type="button"
            aria-pressed={elegida}
            onClick={() => alCambiar(opcion.valor)}
            className={`flex items-center gap-1.5 rounded-md px-3 text-sm font-medium whitespace-nowrap transition-colors duration-150 ${
              elegida ? 'bg-white text-marino-900 shadow-sm ring-1 ring-gray-200' : 'text-gray-500 hover:text-marino-800'
            }`}
          >
            {opcion.etiqueta}
            {opcion.cantidad !== undefined && (
              <span
                className={`rounded-full px-1.5 py-px text-xs tabular-nums ${elegida ? 'bg-brand-50 text-brand-dark' : 'bg-gray-200/70 text-gray-500'}`}
              >
                {opcion.cantidad}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
