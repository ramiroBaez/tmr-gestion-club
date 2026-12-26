import type { ButtonHTMLAttributes } from 'react'

interface BotonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: 'primario' | 'secundario' | 'peligro' | 'destructivo'
  icono?: string // ícono de material-symbols a la izquierda del texto
}

const CLASES_VARIANTE: Record<NonNullable<BotonProps['variante']>, string> = {
  primario:
    'bg-linear-to-b from-brand to-brand-dark text-white shadow-[0_1px_2px_rgb(16_28_40/0.15),inset_0_1px_0_rgb(255_255_255/0.15)] hover:from-brand-dark hover:to-brand-dark active:scale-[0.98] disabled:opacity-60',
  secundario: 'bg-white text-gray-700 shadow-xs ring-1 ring-gray-300 ring-inset hover:bg-gray-50 hover:text-marino-800 active:scale-[0.98] disabled:opacity-50',
  destructivo: 'bg-red-600 text-white shadow-xs hover:bg-red-700 active:scale-[0.98] disabled:opacity-60',
  peligro: 'text-red-600 ring-1 ring-transparent ring-inset hover:bg-red-50 hover:ring-red-200 disabled:opacity-50',
}

export function Boton({ variante = 'primario', icono, className = '', children, ...resto }: BotonProps) {
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-1.5 min-h-10 rounded-lg px-4 py-2 text-sm font-semibold transition-all duration-150 disabled:cursor-not-allowed disabled:active:scale-100 ${CLASES_VARIANTE[variante]} ${className}`}
      {...resto}
    >
      {icono && (
        <span aria-hidden className="material-symbols-outlined -ml-0.5 text-lg!">
          {icono}
        </span>
      )}
      {children}
    </button>
  )
}
