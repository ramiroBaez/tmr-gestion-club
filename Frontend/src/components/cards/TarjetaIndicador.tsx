type Tono = 'marca' | 'verde' | 'rojo' | 'ambar'

interface TarjetaIndicadorProps {
  titulo: string
  valor: string
  icono: string
  detalle?: string
  colorValor?: string // ej. verde/rojo para la ganancia
  destacada?: boolean // fondo azul marino (el número principal del panel)
  tono?: Tono // color del ícono
  progreso?: number // 0..1: barra fina al pie (ej. cuántos ya pagaron)
  className?: string
}

const CLASES_TONO: Record<Tono, { icono: string; barra: string }> = {
  marca: { icono: 'bg-brand-50 text-brand ring-brand/15', barra: 'bg-brand' },
  verde: { icono: 'bg-emerald-50 text-emerald-600 ring-emerald-600/15', barra: 'bg-emerald-500' },
  rojo: { icono: 'bg-red-50 text-red-600 ring-red-600/15', barra: 'bg-red-500' },
  ambar: { icono: 'bg-amber-50 text-amber-600 ring-amber-600/15', barra: 'bg-amber-500' },
}

// Número principal del Panel (ingresos, egresos, ganancia, por cobrar) con su ícono.
export function TarjetaIndicador({
  titulo,
  valor,
  icono,
  detalle,
  colorValor,
  destacada = false,
  tono = 'marca',
  progreso,
  className = '',
}: TarjetaIndicadorProps) {
  const clasesTono = CLASES_TONO[tono]
  return (
    <section
      className={`group relative overflow-hidden rounded-2xl p-4 ring-1 transition-shadow duration-200 sm:p-5 ${
        destacada
          ? 'bg-linear-to-br from-marino-800 via-marino-900 to-marino-950 text-white shadow-elevada ring-marino-900'
          : 'bg-white shadow-tarjeta ring-gray-200 hover:shadow-elevada'
      } ${className}`}
    >
      {destacada && (
        <>
          <div aria-hidden className="absolute inset-x-0 top-0 h-1 bg-linear-to-r from-acento via-acento/70 to-brand" />
          <div aria-hidden className="pointer-events-none absolute -right-10 -bottom-14 h-40 w-40 rounded-full bg-brand/30 blur-2xl" />
        </>
      )}
      <div className="relative flex items-start justify-between gap-3">
        <h2 className={`text-sm font-medium ${destacada ? 'text-marino-200' : 'text-gray-500'}`}>{titulo}</h2>
        <span
          className={`hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset sm:flex ${
            destacada ? 'bg-white/10 text-acento ring-white/10' : clasesTono.icono
          }`}
        >
          <span aria-hidden className="material-symbols-outlined">
            {icono}
          </span>
        </span>
      </div>
      <p
        className={`relative mt-1 font-display text-[1.75rem] leading-tight font-bold tracking-wide tabular-nums sm:text-[2.125rem] ${
          colorValor ?? (destacada ? 'text-white' : 'text-marino-900')
        }`}
      >
        {valor}
      </p>
      {progreso !== undefined && (
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progreso * 100)}
          aria-label={titulo}
          className={`relative mt-3 h-1.5 overflow-hidden rounded-full ${destacada ? 'bg-white/10' : 'bg-gray-100'}`}
        >
          <div
            className={`h-full rounded-full transition-[width] duration-700 ease-out ${destacada ? 'bg-acento' : clasesTono.barra}`}
            style={{ width: `${Math.min(100, Math.max(0, progreso * 100))}%` }}
          />
        </div>
      )}
      {detalle && <p className={`relative mt-2 text-xs ${destacada ? 'text-marino-300' : 'text-gray-500'}`}>{detalle}</p>}
    </section>
  )
}
