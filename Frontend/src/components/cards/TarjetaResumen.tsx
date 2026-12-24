interface FilaResumen {
  etiqueta: string
  valor: string
  destacada?: boolean // fila de total (en negrita, con separador arriba)
  proporcion?: number // 0..1: barra que muestra cuánto pesa esta fila sobre el total
}

// Bloque de la hoja Panel (INGRESOS, EGRESOS, ALUMNOS Y PENDIENTES…): título + filas etiqueta/valor.
export function TarjetaResumen({ titulo, filas, icono }: { titulo: string; filas: FilaResumen[]; icono?: string }) {
  return (
    <section className="rounded-2xl bg-white p-5 shadow-tarjeta ring-1 ring-gray-200">
      <div className="mb-4 flex items-center gap-2.5">
        {icono && (
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand ring-1 ring-brand/15 ring-inset">
            <span aria-hidden className="material-symbols-outlined text-lg!">
              {icono}
            </span>
          </span>
        )}
        <h2 className="font-display text-base font-semibold tracking-wider text-marino-800 uppercase">{titulo}</h2>
      </div>
      <dl className="space-y-3 text-sm">
        {filas.map((fila) => (
          <div
            key={fila.etiqueta}
            className={fila.destacada ? 'border-t border-dashed border-gray-200 pt-3 text-base font-semibold text-marino-900' : 'text-gray-600'}
          >
            <div className="flex items-baseline justify-between gap-4">
              <dt>{fila.etiqueta}</dt>
              <dd className={`tabular-nums ${fila.destacada ? 'font-display text-xl font-bold tracking-wide' : 'font-medium text-gray-800'}`}>
                {fila.valor}
              </dd>
            </div>
            {fila.proporcion !== undefined && (
              <div aria-hidden className="mt-1.5 h-1 overflow-hidden rounded-full bg-gray-100">
                <div
                  className="h-full rounded-full bg-linear-to-r from-brand to-acento transition-[width] duration-700 ease-out"
                  style={{ width: `${Math.min(100, Math.max(0, fila.proporcion * 100))}%` }}
                />
              </div>
            )}
          </div>
        ))}
      </dl>
    </section>
  )
}
