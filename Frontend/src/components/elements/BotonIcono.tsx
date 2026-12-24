import type { ButtonHTMLAttributes } from 'react'

interface BotonIconoProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icono: string // nombre del ícono de material-symbols
  etiqueta: string // texto para lectores de pantalla y tooltip
  variante?: 'normal' | 'peligro'
}

// Acción de fila compacta (Editar, Eliminar…): solo ícono, con el texto como tooltip.
export function BotonIcono({ icono, etiqueta, variante = 'normal', className = '', ...resto }: BotonIconoProps) {
  const color = variante === 'peligro' ? 'text-red-500 hover:bg-red-50 hover:text-red-700' : 'text-gray-500 hover:bg-brand-50 hover:text-brand'
  return (
    <button
      type="button"
      title={etiqueta}
      aria-label={etiqueta}
      className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${color} disabled:pointer-events-none disabled:opacity-40 ${className}`}
      {...resto}
    >
      <span aria-hidden className="material-symbols-outlined">
        {icono}
      </span>
    </button>
  )
}
