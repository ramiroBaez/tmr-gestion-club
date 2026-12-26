import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Boton } from '../../components/elements/Boton'
import { MensajeError } from '../../components/elements/EstadoCarga'
import { PantallaAcceso } from '../../components/layout/PantallaAcceso'
import { apiFetch, ErrorApi } from '../../hooks/apiCliente'
import { usePortal } from '../../hooks/usePortal'

const TEXTOS = {
  'confirmar-email': {
    titulo: 'Confirmá tu email',
    descripcion: 'Así te pueden llegar los comprobantes y los recordatorios de pago del club.',
    boton: 'Confirmar mi email',
    tituloListo: 'Email confirmado',
    listo: 'Te van a llegar los comprobantes de tus pagos y un recordatorio cuando haya algo pendiente. Podés dejar de recibirlos cuando quieras.',
  },
  'baja-recordatorios': {
    titulo: 'Recordatorios de pago',
    descripcion: '¿Querés dejar de recibirlos por mail? Lo pendiente lo seguís viendo en el portal.',
    boton: 'Dejar de recibirlos',
    tituloListo: 'Listo',
    listo: 'No te van a llegar más recordatorios ni comprobantes. Si cambiás de idea, los volvés a prender desde el portal.',
  },
}

// Se llega desde un enlace del correo (#token=…). Se pide un clic porque algunos programas de correo abren los
// enlaces solos para revisarlos.
export function PortalCorreoPage({ accion }: { accion: keyof typeof TEXTOS }) {
  const textos = TEXTOS[accion]
  const { recargarCuenta } = usePortal()
  const navigate = useNavigate()
  const { hash } = useLocation()
  const token = new URLSearchParams(hash.slice(1)).get('token')
  const [estado, setEstado] = useState<'inicial' | 'enviando' | 'listo'>('inicial')
  const [error, setError] = useState<string | null>(token ? null : 'El enlace está incompleto. Abrilo de nuevo desde el correo.')

  async function aceptar() {
    setError(null)
    setEstado('enviando')
    try {
      await apiFetch(`/api/portal/${accion}`, { method: 'POST', body: JSON.stringify({ token }) })
      await recargarCuenta()
      setEstado('listo')
    } catch (e) {
      setEstado('inicial')
      setError(e instanceof ErrorApi ? e.message : 'No se pudo completar. Revisá tu conexión y probá de nuevo.')
    }
  }

  const listo = estado === 'listo'
  return (
    <PantallaAcceso portal titulo={listo ? textos.tituloListo : textos.titulo} descripcion={listo ? textos.listo : textos.descripcion}>
      {error && <MensajeError mensaje={error} />}
      {!listo && token && (
        <Boton className="w-full" disabled={estado === 'enviando'} onClick={aceptar}>
          {estado === 'enviando' ? 'Un momento…' : textos.boton}
        </Boton>
      )}
      <Boton variante={listo ? 'primario' : 'secundario'} className="mt-3 w-full" onClick={() => navigate('/portal')}>
        Ir al portal
      </Boton>
    </PantallaAcceso>
  )
}
