import { forwardRef, type SelectHTMLAttributes } from 'react'

// Opción simple (valor = texto) u opción con valor distinto del texto (ej. id del alumno + nombre).
type Opcion = string | { valor: string; etiqueta: string }

interface CampoSelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  etiqueta: string
  error?: string
  opciones: readonly Opcion[]
  textoVacio?: string // si se indica, agrega una primera opción vacía (ej. "Elegir…")
}

export const CampoSelect = forwardRef<HTMLSelectElement, CampoSelectProps>(
  ({ etiqueta, error, opciones, textoVacio, id, ...resto }, ref) => (
    <div className="mb-4">
      <label className="mb-1.5 block text-sm font-medium text-gray-700" htmlFor={id}>
        {etiqueta}
      </label>
      <select
        id={id}
        ref={ref}
        aria-invalid={error ? true : undefined}
          className={`w-full rounded-lg border bg-white px-3 py-2 text-sm shadow-xs placeholder:text-gray-400 disabled:bg-gray-50 disabled:text-gray-500 ${error ? 'border-red-400' : 'border-gray-300 hover:border-gray-400'}`}
        {...resto}
      >
        {textoVacio !== undefined && <option value="">{textoVacio}</option>}
        {opciones.map((opcion) => {
          const { valor, etiqueta: texto } = typeof opcion === 'string' ? { valor: opcion, etiqueta: opcion } : opcion
          return (
            <option key={valor} value={valor}>
              {texto}
            </option>
          )
        })}
      </select>
      {error && (
          <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-red-600">
            <span aria-hidden className="material-symbols-outlined text-sm!">error</span>
            {error}
          </p>
        )}
    </div>
  ),
)
CampoSelect.displayName = 'CampoSelect'
