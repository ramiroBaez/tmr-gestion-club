import { FORMATO_PESOS, formatearFecha } from '../../constants/formato.constants'
import type { Mes } from '../../constants/mes.constants'
import type { RecibidoPor } from '../../constants/recibidoPor.constants'
import { useConsulta } from '../../hooks/useConsulta'
import { MensajeError } from '../elements/EstadoCarga'

interface RespuestaEfectivoRecibido {
  anio: number
  mes: Mes
  personas: {
    nombre: RecibidoPor | null // null = sin anotar
    total: number
    cobros: { id: string; alumno: string; detalle: string; fecha: string; monto: number }[]
  }[]
}

// Sueldos: cuánto efectivo recibió cada uno en el mes, para calcular cuánto hay que pagarle (Admin y Jefe).
export function EfectivoRecibido({ mes }: { mes: Mes }) {
  const { datos, error } = useConsulta<RespuestaEfectivoRecibido>(`/api/resumenes/efectivo-recibido?mes=${mes}`, 'No se pudo cargar el efectivo recibido')
  if (error) return <MensajeError mensaje={error} />
  if (!datos) return null
  const personas = datos.personas.filter((p) => p.nombre !== null || p.cobros.length > 0)

  return (
    <section aria-labelledby="tituloEfectivo" className="rounded-2xl bg-white p-5 shadow-tarjeta ring-1 ring-gray-200 sm:p-6">
      <h2 id="tituloEfectivo" className="font-display text-xl font-bold tracking-wide text-marino-900 uppercase">
        Efectivo recibido en {datos.mes.toLowerCase()}
      </h2>
      <p className="mt-1 mb-3 text-sm text-gray-600">Cuotas y clases sueltas según el día en que se pagaron, aunque la cuota sea de otro mes. No incluye torneos.</p>
      <ul className="divide-y divide-gray-100">
        {personas.map((p) => (
          <li key={p.nombre ?? 'sin-anotar'}>
            <details className="group">
              <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 py-2 [&::-webkit-details-marker]:hidden">
                <span aria-hidden className="material-symbols-outlined text-gray-400 transition-transform group-open:rotate-90">
                  chevron_right
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`font-medium ${p.nombre ? 'text-gray-900' : 'text-amber-800'}`}>{p.nombre ?? 'Sin anotar'}</span>
                  <span className="block text-xs text-gray-500">
                    {p.cobros.length} {p.cobros.length === 1 ? 'pago' : 'pagos'}
                  </span>
                </span>
                <span className="font-display text-xl font-bold tracking-wide text-marino-900 tabular-nums">{FORMATO_PESOS.format(p.total)}</span>
              </summary>
              {p.cobros.length > 0 && (
                <ul className="mb-3 ml-9 divide-y divide-gray-100 border-t border-gray-100 text-sm">
                  {p.cobros.map((c) => (
                    <li key={c.id} className="flex items-baseline justify-between gap-3 py-2">
                      <span className="min-w-0">
                        <span className="text-gray-900">{c.alumno}</span>
                        <span className="block text-xs text-gray-500">
                          {c.detalle}, {formatearFecha(c.fecha)}
                        </span>
                      </span>
                      <span className="text-gray-700 tabular-nums">{FORMATO_PESOS.format(c.monto)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </details>
          </li>
        ))}
      </ul>
    </section>
  )
}
