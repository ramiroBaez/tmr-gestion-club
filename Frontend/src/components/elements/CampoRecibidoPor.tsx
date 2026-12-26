import type { UseFormRegisterReturn } from 'react-hook-form'
import { MEDIOS_DE_PAGO } from '../../constants/medioDePago.constants'
import { VALORES_RECIBIDO_POR } from '../../constants/recibidoPor.constants'
import { CampoSelect } from './CampoSelect'

interface CampoRecibidoPorProps {
  medio: string | undefined
  registro: UseFormRegisterReturn // registrado con `setValueAs: vacioAIndefinido`
  error?: string
  compacto?: boolean // en las filas de Cuotas, sin etiqueta a la vista
}

const ETIQUETA = 'Quién recibió el efectivo'

// Solo aparece si el pago es en efectivo, y ahí es obligatorio (lo controla el servidor).
export function CampoRecibidoPor({ medio, registro, error, compacto = false }: CampoRecibidoPorProps) {
  if (medio !== MEDIOS_DE_PAGO.EFECTIVO) return null
  if (!compacto) return <CampoSelect id="recibidoPor" etiqueta={ETIQUETA} opciones={VALORES_RECIBIDO_POR} textoVacio="Elegir…" error={error} {...registro} />
  return (
    <select aria-label={ETIQUETA} title={ETIQUETA} className="mt-1 block w-0 min-w-full rounded-lg border border-gray-300 bg-white px-2 py-1 text-sm shadow-xs" {...registro}>
      <option value="">¿Quién?</option>
      {VALORES_RECIBIDO_POR.map((nombre) => (
        <option key={nombre} value={nombre}>
          {nombre}
        </option>
      ))}
    </select>
  )
}
