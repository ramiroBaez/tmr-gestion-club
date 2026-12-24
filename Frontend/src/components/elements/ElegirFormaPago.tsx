import type { UseFormRegisterReturn } from 'react-hook-form'
import { FORMATO_PESOS } from '../../constants/formato.constants'
import { FORMAS_PAGO_CUOTA, VALORES_FORMA_PAGO_CUOTA, type FormaPagoCuota } from '../../constants/formaPagoCuota.constants'

interface ElegirFormaPagoProps {
  registroForma: UseFormRegisterReturn
  registroClases: UseFormRegisterReturn
  forma: FormaPagoCuota | undefined
  clases: number | null | undefined
  precioClase: number // precio de la clase suelta del mes
  montoMes?: number // cuota del mes entero (si se desconoce, no se muestra el monto)
  error?: string
  compacto?: boolean // dentro de la fila de Cuotas
}

const CLASE_CAMPO = 'rounded-lg border border-gray-300 bg-white shadow-xs px-2 py-1 text-sm'

// Al registrar un pago de cuota: ¿pagó el mes entero o por clases? (alumnos que vienen pocas veces por semana)
export function ElegirFormaPago({ registroForma, registroClases, forma, clases, precioClase, montoMes, error, compacto }: ElegirFormaPagoProps) {
  const porClases = forma === FORMAS_PAGO_CUOTA.CLASES
  const cantidad = Number(clases) > 0 ? Math.floor(Number(clases)) : 0
  return (
    <div className={compacto ? 'flex flex-col items-start gap-1' : 'mb-4'}>
      <label className={compacto ? 'sr-only' : 'mb-1.5 block text-sm font-medium text-gray-700'} htmlFor={registroForma.name}>
        ¿Qué pagó?
      </label>
      <select id={registroForma.name} aria-label="¿Qué pagó?" className={`${CLASE_CAMPO} ${compacto ? '' : 'w-full py-2'}`} {...registroForma}>
        {VALORES_FORMA_PAGO_CUOTA.map((valor) => (
          <option key={valor} value={valor}>
            {valor === FORMAS_PAGO_CUOTA.MES && montoMes !== undefined ? `${valor} (${FORMATO_PESOS.format(montoMes)})` : valor}
          </option>
        ))}
      </select>
      {porClases && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-gray-700">
          <input
            type="number"
            min={1}
            max={31}
            step={1}
            aria-label="Cantidad de clases"
            placeholder="Clases"
            className={`${CLASE_CAMPO} w-20`}
            {...registroClases}
          />
          {precioClase > 0 ? (
            <span className="tabular-nums">
              × {FORMATO_PESOS.format(precioClase)} = <strong>{FORMATO_PESOS.format(cantidad * precioClase)}</strong>
            </span>
          ) : (
            <span className="text-xs font-medium text-red-600">Falta cargar el precio de la clase suelta de este mes en Configuración</span>
          )}
        </div>
      )}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  )
}
