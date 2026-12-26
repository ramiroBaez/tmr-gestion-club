import { ESTADOS_AVISO_TRANSFERENCIA } from '../../constants/estadoAvisoTransferencia.constants'
import { FORMATO_PESOS, formatearFecha } from '../../constants/formato.constants'
import type { AvisoDelPortal } from '../../types/avisoTransferencia'

// Avisos de "Ya transferí" de la familia: los que el club está revisando y los que rechazó, con el motivo.
export function AvisosDelPortal({ avisos, alRetirar }: { avisos: AvisoDelPortal[]; alRetirar: (aviso: AvisoDelPortal) => void }) {
  if (avisos.length === 0) return null
  return (
    <ul className="divide-y divide-gray-200 border-t border-gray-200">
      {avisos.map((a) => {
        const rechazado = a.estado === ESTADOS_AVISO_TRANSFERENCIA.RECHAZADO
        return (
          <li key={a.id} className={`flex items-start gap-3 px-5 py-4 text-sm sm:px-6 ${rechazado ? 'bg-red-50' : 'bg-amber-50/70'}`}>
            <span aria-hidden className={`material-symbols-outlined ${rechazado ? 'text-red-600' : 'text-amber-700'}`}>
              {rechazado ? 'error' : 'hourglass_top'}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-gray-900">
                {rechazado ? 'El club no pudo confirmar tu transferencia' : 'El club está revisando tu transferencia'}
              </p>
              <p className="text-gray-700">
                {FORMATO_PESOS.format(a.total)} del {formatearFecha(a.fecha)}: {a.detalle.join(', ')}
              </p>
              {rechazado && <p className="mt-1 break-words text-red-800">Motivo: {a.motivoRechazo}</p>}
            </div>
            {a.puedeRetirar && (
              <button type="button" onClick={() => alRetirar(a)} className="-my-2 min-h-11 shrink-0 px-2 font-medium text-gray-600 underline underline-offset-3 hover:text-red-700">
                Retirar
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )
}
