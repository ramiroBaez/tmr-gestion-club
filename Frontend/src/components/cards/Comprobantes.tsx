import { useState } from 'react'
import { FORMATO_PESOS, formatearFecha } from '../../constants/formato.constants'
import { urlDeApi } from '../../hooks/apiCliente'
import type { ReciboDelAlumno } from '../../types/recibo'

const CANTIDAD_INICIAL = 6

interface ComprobantesProps {
  recibos: ReciboDelAlumno[] // de más nuevo a más viejo
  rutaBase: '/api/recibos' | '/api/portal/recibos'
  className?: string
}

// Comprobantes de pago del alumno, con su PDF. Se usa en el portal y en la ficha del alumno.
export function Comprobantes({ recibos, rutaBase, className = '' }: ComprobantesProps) {
  const [verTodos, setVerTodos] = useState(false)
  const visibles = verTodos ? recibos : recibos.slice(0, CANTIDAD_INICIAL)
  return (
    <section aria-labelledby="tituloComprobantes" className={className}>
      <h2 id="tituloComprobantes" className="mb-3 font-display text-xl font-bold tracking-wide text-marino-900">
        Comprobantes de pago
      </h2>
      <div className="rounded-2xl bg-white px-5 py-2 shadow-tarjeta ring-1 ring-gray-200">
        {recibos.length === 0 ? (
          <p className="py-3 text-sm text-gray-600">Todavía no hay comprobantes. Se arma uno con cada pago que registra el club.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {visibles.map((r) => (
              <li key={r.id} className="flex items-center gap-3 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-gray-900">{r.detalle.join(', ')}</p>
                  <p className="text-xs text-gray-500">
                    Recibo {r.numero}, {formatearFecha(r.fecha)}
                    {r.medioDePago && `, ${r.medioDePago.toLowerCase()}`}
                  </p>
                  {r.anulado && <p className="text-xs font-medium text-red-700">Anulado</p>}
                </div>
                <span className={`font-semibold tabular-nums ${r.anulado ? 'text-gray-400 line-through' : 'text-gray-900'}`}>{FORMATO_PESOS.format(r.total)}</span>
                <a
                  href={urlDeApi(`${rutaBase}/${r.id}/pdf`)}
                  download
                  aria-label={`Descargar el recibo ${r.numero}`}
                  className="flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 font-semibold text-brand hover:bg-brand-50"
                >
                  <span aria-hidden className="material-symbols-outlined">
                    download
                  </span>
                  PDF
                </a>
              </li>
            ))}
          </ul>
        )}
        {recibos.length > visibles.length && (
          <button type="button" onClick={() => setVerTodos(true)} className="min-h-11 w-full border-t border-gray-100 text-sm font-semibold text-brand hover:underline">
            Ver los {recibos.length}
          </button>
        )}
      </div>
      {recibos.length > 0 && <p className="mt-2 text-xs text-gray-500">Son recibos internos del club, no válidos como factura.</p>}
    </section>
  )
}
