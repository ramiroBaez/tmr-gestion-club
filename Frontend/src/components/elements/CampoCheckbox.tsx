import { forwardRef, type InputHTMLAttributes } from 'react'

interface CampoCheckboxProps extends InputHTMLAttributes<HTMLInputElement> {
  etiqueta: string
}

export const CampoCheckbox = forwardRef<HTMLInputElement, CampoCheckboxProps>(
  ({ etiqueta, id, ...resto }, ref) => (
    <label className="mb-4 flex items-center gap-2.5 rounded-lg px-1 py-1 text-sm text-gray-700 select-none hover:text-marino-800" htmlFor={id}>
      <input id={id} ref={ref} type="checkbox" className="h-4.5 w-4.5 rounded border-gray-300" {...resto} />
      {etiqueta}
    </label>
  ),
)
CampoCheckbox.displayName = 'CampoCheckbox'
