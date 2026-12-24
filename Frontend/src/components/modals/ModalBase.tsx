import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

interface ModalBaseProps {
  titulo: string
  abierto: boolean
  alCerrar: () => void
  children: ReactNode
}

export function ModalBase({ titulo, abierto, alCerrar, children }: ModalBaseProps) {
  const refDialogo = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!abierto) return
    function alTecla(evento: KeyboardEvent) {
      if (evento.key === 'Escape') alCerrar()
    }
    document.addEventListener('keydown', alTecla)
    return () => document.removeEventListener('keydown', alTecla)
  }, [abierto, alCerrar])

  // Al abrir: la página de atrás no scrollea y el foco va al primer campo del formulario.
  useEffect(() => {
    if (!abierto) return
    const overflowAnterior = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const primerCampo = refDialogo.current?.querySelector<HTMLElement>('input:not([type="hidden"]):not([hidden]), select, textarea')
    primerCampo?.focus()
    return () => {
      document.body.style.overflow = overflowAnterior
    }
  }, [abierto])

  if (!abierto) return null

  // Portal a <body>: la ventana se dibuja fuera del contenido de la página, así ninguna animación o
  // estilo de los contenedores (transform, overflow) la recorta ni la corre de lugar.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-marino-950/60 p-2 backdrop-blur-sm transition-opacity starting:opacity-0 sm:items-center sm:p-4">
      <div
        ref={refDialogo}
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        className="relative max-h-[calc(100dvh-1rem)] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl bg-white shadow-2xl ring-1 ring-marino-900/10 transition duration-200 ease-out starting:translate-y-6 starting:scale-[0.98] starting:opacity-0 sm:max-h-[calc(100dvh-2rem)]"
      >
        <div className="sticky top-0 z-10 border-b border-gray-100 bg-white/95 backdrop-blur">
          <div aria-hidden className="h-1 bg-linear-to-r from-acento via-brand to-marino-800" />
          <div className="flex items-center justify-between px-5 py-4 sm:px-6">
            <h2 className="font-display text-xl font-bold tracking-wide text-marino-900 uppercase">{titulo}</h2>
            <button
              type="button"
              onClick={alCerrar}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
              aria-label="Cerrar"
            >
              <span className="material-symbols-outlined">close</span>
            </button>
          </div>
        </div>
        <div className="px-5 py-5 sm:px-6">{children}</div>
      </div>
    </div>,
    document.body,
  )
}
