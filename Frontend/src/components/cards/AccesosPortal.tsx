import { useState } from 'react'
import { formatearFecha } from '../../constants/formato.constants'
import { TIPOS_VINCULO_PORTAL, type TipoVinculoPortal } from '../../constants/tipoVinculoPortal.constants'
import { linkInvitacionWhatsApp } from '../../constants/whatsapp.constants'
import { ErrorApi } from '../../hooks/apiCliente'
import { useAccesosPortal } from '../../hooks/useAccesosPortal'
import { useAvisos } from '../../hooks/useAvisos'
import type { InvitacionCreada } from '../../types/portal'
import { Boton } from '../elements/Boton'
import { BotonCopiar } from '../elements/BotonCopiar'
import { BotonIcono } from '../elements/BotonIcono'
import { EnlaceWhatsApp } from '../elements/EnlaceWhatsApp'
import { MensajeError } from '../elements/EstadoCarga'
import { ModalBase } from '../modals/ModalBase'

const NOMBRE_TIPO: Record<TipoVinculoPortal, string> = { Alumno: 'Alumno', Tutor: 'Madre, padre o tutor' }

interface AccesosPortalProps {
  alumno: { id: string; nombreCompleto: string; telefono: string | null }
  soloLectura?: boolean // la demo: se ve quién entra, pero no se invita ni se quita
}

// Ficha del alumno: quién entra al portal por él, e invitaciones (Admin y Jefe).
export function AccesosPortal({ alumno, soloLectura = false }: AccesosPortalProps) {
  const { datos, error, invitar, quitarAcceso, anularInvitacion } = useAccesosPortal(alumno.id)
  const { avisar, confirmar } = useAvisos()
  const [nueva, setNueva] = useState<InvitacionCreada | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [errorAccion, setErrorAccion] = useState<string | null>(null)
  const tieneCuentaPropia = datos?.accesos.some((a) => a.tipo === TIPOS_VINCULO_PORTAL.ALUMNO) ?? false

  async function hacer(accion: () => Promise<void>) {
    setErrorAccion(null)
    setOcupado(true)
    try {
      await accion()
    } catch (e) {
      setErrorAccion(e instanceof ErrorApi ? e.message : 'No se pudo completar. Probá de nuevo.')
    } finally {
      setOcupado(false)
    }
  }

  async function confirmarQuitar(id: string, nombre: string) {
    const acepta = await confirmar({
      titulo: 'Quitar acceso',
      mensaje: `${nombre} deja de ver en el portal los datos de ${alumno.nombreCompleto}. No se borra nada del alumno, y podés invitar de nuevo cuando quieras.`,
      textoConfirmar: 'Quitar acceso',
    })
    if (!acepta) return
    await hacer(async () => {
      await quitarAcceso(id)
      avisar('Acceso quitado')
    })
  }

  return (
    <section aria-labelledby="tituloPortal" className="mt-10">
      <h2 id="tituloPortal" className="mb-3 font-display text-xl font-bold tracking-wide text-marino-900">
        Acceso al portal
      </h2>
      {(error ?? errorAccion) && <MensajeError mensaje={(error ?? errorAccion)!} />}
      <div className="rounded-2xl bg-white p-5 shadow-tarjeta ring-1 ring-gray-200">
        {datos && datos.accesos.length + datos.invitaciones.length === 0 && (
          <p className="mb-4 text-sm text-gray-600">Todavía no entra nadie. Mandale una invitación para que vea sus cuotas, clases y torneos.</p>
        )}
        {datos && datos.accesos.length + datos.invitaciones.length > 0 && (
          <ul className="mb-4 divide-y divide-gray-100">
            {datos.accesos.map((a) => (
              <li key={a.id} className="flex items-center gap-3 py-2.5">
                <span aria-hidden className="material-symbols-outlined text-emerald-600">
                  verified_user
                </span>
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-medium text-gray-900">
                    {a.nombre} <span className="font-normal text-gray-500">({NOMBRE_TIPO[a.tipo].toLowerCase()})</span>
                  </p>
                  <p className="break-all text-gray-500">
                    {a.email}
                    {a.ultimoIngreso && `. Último ingreso: ${new Date(a.ultimoIngreso).toLocaleDateString('es-AR')}`}
                  </p>
                  {!a.emailConfirmado && <p className="text-amber-700">Falta que confirme su email: no le llegan recordatorios ni comprobantes.</p>}
                  {a.emailConfirmado && !a.recibeRecordatorios && <p className="text-gray-500">Eligió no recibir recordatorios ni comprobantes.</p>}
                </div>
                {!soloLectura && (
                  <BotonIcono icono="person_off" etiqueta={`Quitar el acceso a ${a.nombre}`} variante="peligro" onClick={() => confirmarQuitar(a.id, a.nombre)} />
                )}
              </li>
            ))}
            {datos.invitaciones.map((i) => (
              <li key={i.id} className="flex items-center gap-3 py-2.5">
                <span aria-hidden className="material-symbols-outlined text-amber-600">
                  schedule_send
                </span>
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-medium text-gray-900">Invitación pendiente</p>
                  <p className="text-gray-500">
                    {NOMBRE_TIPO[i.tipo]}. Vence el {formatearFecha(i.venceEn)}
                  </p>
                </div>
                <BotonIcono
                  icono="delete"
                  etiqueta="Anular la invitación"
                  variante="peligro"
                  onClick={() =>
                    hacer(async () => {
                      await anularInvitacion(i.id)
                      avisar('Invitación anulada')
                    })
                  }
                />
              </li>
            ))}
          </ul>
        )}
        {soloLectura && <p className="text-sm text-gray-500">En la demo no se pueden crear invitaciones.</p>}
        <div className={`flex flex-wrap gap-2 ${soloLectura ? 'hidden' : ''}`}>
          {!tieneCuentaPropia && (
            <Boton icono="person_add" disabled={ocupado || !datos} onClick={() => hacer(async () => setNueva(await invitar(TIPOS_VINCULO_PORTAL.ALUMNO)))}>
              Invitar al alumno
            </Boton>
          )}
          <Boton
            variante="secundario"
            icono="family_restroom"
            disabled={ocupado || !datos}
            onClick={() => hacer(async () => setNueva(await invitar(TIPOS_VINCULO_PORTAL.TUTOR)))}
          >
            Invitar a madre, padre o tutor
          </Boton>
        </div>
      </div>

      <ModalBase titulo="Invitación lista" abierto={nueva !== null} alCerrar={() => setNueva(null)}>
        {nueva && (
          <>
            <p className="text-sm text-gray-600">
              {nueva.tipo === TIPOS_VINCULO_PORTAL.ALUMNO
                ? `Mandale este enlace a ${alumno.nombreCompleto}.`
                : `Mandale este enlace a la madre, el padre o el tutor de ${alumno.nombreCompleto}.`}{' '}
              Sirve una sola vez y vence el {formatearFecha(nueva.venceEn)}. Quien lo abra va a ver lo que debe el alumno, así que fijate bien a quién se lo mandás.
            </p>
            <p className="my-4 rounded-lg bg-gray-50 p-3 text-xs break-all text-gray-700 ring-1 ring-gray-200 select-all">{nueva.enlace}</p>
            <p className="mb-4 text-xs text-gray-500">Al cerrar esta ventana el enlace no se vuelve a mostrar. Si lo perdés, hacé otra invitación.</p>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <BotonCopiar texto={nueva.enlace} que="Enlace" />
              <EnlaceWhatsApp href={linkInvitacionWhatsApp(alumno, nueva.tipo === TIPOS_VINCULO_PORTAL.TUTOR, nueva.enlace)} />
            </div>
          </>
        )}
      </ModalBase>
    </section>
  )
}
