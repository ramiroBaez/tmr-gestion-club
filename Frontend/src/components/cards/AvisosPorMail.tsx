import { useState } from 'react'
import { apiFetch, ErrorApi } from '../../hooks/apiCliente'
import { useAvisos } from '../../hooks/useAvisos'
import { usePortal } from '../../hooks/usePortal'
import type { CuentaPortal } from '../../types/portal'
import { Boton } from '../elements/Boton'
import { MensajeError } from '../elements/EstadoCarga'

// Portal: confirmar el email y elegir si se reciben los recordatorios de pago.
export function AvisosPorMail({ cuenta }: { cuenta: CuentaPortal }) {
  const { cambiarRecordatorios } = usePortal()
  const { avisar } = useAvisos()
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function hacer(accion: () => Promise<unknown>, aviso: string) {
    setError(null)
    setOcupado(true)
    try {
      await accion()
      avisar(aviso)
    } catch (e) {
      setError(e instanceof ErrorApi ? e.message : 'No se pudo completar. Probá de nuevo.')
    } finally {
      setOcupado(false)
    }
  }

  return (
    <section aria-labelledby="tituloAvisos" className="mt-8 rounded-2xl bg-white p-5 shadow-tarjeta ring-1 ring-gray-200">
      <h2 id="tituloAvisos" className="mb-2 font-display text-base font-semibold tracking-wider text-marino-800 uppercase">
        Recordatorios por mail
      </h2>
      {error && <MensajeError mensaje={error} />}
      {!cuenta.emailConfirmado ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 flex-1 basis-64 text-sm text-gray-600">
            Para recibirlos, abrí el correo que te mandamos a <strong className="break-all text-gray-900">{cuenta.email}</strong> y confirmá que es tuyo. Si está mal escrito, pedile al club
            una invitación nueva.
          </p>
          <Boton
            variante="secundario"
            icono="forward_to_inbox"
            disabled={ocupado}
            onClick={() => hacer(() => apiFetch('/api/portal/reenviar-confirmacion', { method: 'POST' }), 'Te mandamos el correo de nuevo')}
          >
            Mandar de nuevo
          </Boton>
        </div>
      ) : cuenta.recordatoriosAlTutor ? (
        <p className="text-sm text-gray-600">Los recordatorios y los comprobantes de pago le llegan a tu madre, padre o tutor.</p>
      ) : (
        <label className="flex min-h-11 items-center gap-3 text-sm text-gray-700">
          <input
            type="checkbox"
            className="h-5 w-5 shrink-0 rounded border-gray-300"
            checked={cuenta.recibeRecordatorios}
            disabled={ocupado}
            onChange={(e) => {
              const recibe = e.target.checked
              void hacer(() => cambiarRecordatorios(recibe), recibe ? 'Vas a recibir comprobantes y recordatorios' : 'No vas a recibir más comprobantes ni recordatorios')
            }}
          />
          Recibir por mail los comprobantes y los recordatorios de pago
        </label>
      )}
    </section>
  )
}
