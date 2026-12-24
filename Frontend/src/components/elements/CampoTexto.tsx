import { forwardRef, type InputHTMLAttributes } from 'react'

interface CampoTextoProps extends InputHTMLAttributes<HTMLInputElement> {
  etiqueta: string
  error?: string
  sugerencias?: readonly string[]
}

export const CampoTexto = forwardRef<HTMLInputElement, CampoTextoProps>(
  ({ etiqueta, error, sugerencias, id, ...resto }, ref) => {
    const idSugerencias = sugerencias ? `${id}-sugerencias` : undefined
    return (
      <div className="mb-4">
        <label className="mb-1.5 block text-sm font-medium text-gray-700" htmlFor={id}>
          {etiqueta}
        </label>
        <input
          id={id}
          ref={ref}
          list={idSugerencias}
          aria-invalid={error ? true : undefined}
          className={`w-full rounded-lg border bg-white px-3 py-2 text-sm shadow-xs placeholder:text-gray-400 disabled:bg-gray-50 disabled:text-gray-500 ${error ? 'border-red-400' : 'border-gray-300 hover:border-gray-400'}`}
          {...resto}
        />
        {sugerencias && (
          <datalist id={idSugerencias}>
            {sugerencias.map((sugerencia) => (
              <option key={sugerencia} value={sugerencia} />
            ))}
          </datalist>
        )}
        {error && (
          <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-red-600">
            <span aria-hidden className="material-symbols-outlined text-sm!">error</span>
            {error}
          </p>
        )}
      </div>
    )
  },
)
CampoTexto.displayName = 'CampoTexto'
