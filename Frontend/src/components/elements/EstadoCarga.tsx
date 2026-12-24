// Estados de una consulta: esqueleto mientras carga y aviso de error, iguales en todas las páginas.

export function Cargando({ filas = 5 }: { filas?: number }) {
  return (
    <div role="status" aria-live="polite" className="space-y-3">
      <span className="sr-only">Cargando…</span>
      <div aria-hidden className="h-10 w-full max-w-72 animate-brillo rounded-lg bg-gray-200/70" />
      <div aria-hidden className="overflow-hidden rounded-xl bg-white shadow-tarjeta ring-1 ring-gray-200">
        <div className="h-10 border-b border-gray-100 bg-gray-50" />
        {Array.from({ length: filas }, (_, indice) => (
          <div key={indice} className="flex items-center gap-4 border-b border-gray-100 px-4 py-3.5 last:border-0">
            <div className="h-8 w-8 shrink-0 animate-brillo rounded-full bg-gray-200/70" />
            <div className="h-3 flex-1 animate-brillo rounded bg-gray-200/70" style={{ maxWidth: `${55 - indice * 6}%` }} />
            <div className="ml-auto h-3 w-20 animate-brillo rounded bg-gray-200/70" />
          </div>
        ))}
      </div>
    </div>
  )
}

export function MensajeError({ mensaje, className = '' }: { mensaje: string; className?: string }) {
  return (
    <p
      role="alert"
      className={`mb-4 flex items-start gap-2.5 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-800 ring-1 ring-red-600/20 ring-inset ${className}`}
    >
      <span aria-hidden className="material-symbols-outlined text-xl! text-red-500">
        error
      </span>
      <span className="pt-0.5">{mensaje}</span>
    </p>
  )
}

interface EstadoVacioProps {
  mensaje: string
  icono?: string
  tono?: 'neutro' | 'exito'
}

export function EstadoVacio({ mensaje, icono = 'inbox', tono = 'neutro' }: EstadoVacioProps) {
  const exito = tono === 'exito'
  return (
    <div
      className={`flex flex-col items-center gap-3 rounded-xl px-6 py-10 text-center ring-1 ${
        exito ? 'bg-emerald-50/60 ring-emerald-600/15' : 'bg-white shadow-tarjeta ring-gray-200'
      }`}
    >
      <span
        className={`flex h-12 w-12 items-center justify-center rounded-full ${
          exito ? 'bg-emerald-100 text-emerald-600' : 'bg-gray-100 text-gray-400'
        }`}
      >
        <span aria-hidden className="material-symbols-outlined text-2xl!">
          {icono}
        </span>
      </span>
      <p className={`max-w-sm text-sm font-medium ${exito ? 'text-emerald-800' : 'text-gray-500'}`}>{mensaje}</p>
    </div>
  )
}
