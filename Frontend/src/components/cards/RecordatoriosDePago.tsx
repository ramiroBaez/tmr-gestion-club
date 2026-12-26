import { useState } from 'react'
import { formatearFecha } from '../../constants/formato.constants'
import { apiFetch, ErrorApi } from '../../hooks/apiCliente'
import { useAvisos } from '../../hooks/useAvisos'
import { useConsulta } from '../../hooks/useConsulta'
import type { EstadoRecordatorios } from '../../types/portal'
import { Boton } from '../elements/Boton'
import { MensajeError } from '../elements/EstadoCarga'

const personas = (n: number) => `${n} ${n === 1 ? 'cuenta' : 'cuentas'}`

// Configuración: prender o apagar los recordatorios de pago por mail (Admin y Jefe).
export function RecordatoriosDePago({ tieneDatosParaTransferir }: { tieneDatosParaTransferir: boolean }) {
  const { datos, error, recargar } = useConsulta<EstadoRecordatorios>('/api/configuracion/recordatorios', 'No se pudo cargar el estado de los recordatorios')
  const { avisar, confirmar } = useAvisos()
  const [ocupado, setOcupado] = useState(false)
  const [errorAccion, setErrorAccion] = useState<string | null>(null)
  if (!datos) return error ? <MensajeError mensaje={error} /> : null
  const { recordatoriosActivos: activos, cuentas, ultimoEnvio, saleAhora } = datos

  async function cambiar() {
    if (!activos) {
      const acepta = await confirmar({
        titulo: 'Prender los recordatorios',
        mensaje: `Van a salir solos el 5 y el 15 de cada mes a quien tenga algo pendiente.${saleAhora ? ' Como estamos en esos días, los primeros salen en los próximos minutos.' : ''}${
          tieneDatosParaTransferir ? '' : ' Todavía no cargaste el alias ni el CBU: los correos van a salir sin esos datos.'
        } Revisá antes que las deudas estén bien cargadas.`,
        textoConfirmar: 'Prender',
      })
      if (!acepta) return
    }
    setErrorAccion(null)
    setOcupado(true)
    try {
      await apiFetch('/api/configuracion/recordatorios', { method: 'PUT', body: JSON.stringify({ recordatoriosActivos: !activos }) })
      await recargar()
      avisar(activos ? 'Recordatorios apagados' : 'Recordatorios prendidos')
    } catch (e) {
      setErrorAccion(e instanceof ErrorApi ? e.message : 'No se pudo guardar. Probá de nuevo.')
    } finally {
      setOcupado(false)
    }
  }

  return (
    <>
      <p className="mb-4 max-w-3xl text-sm text-gray-600">
        El 5 de cada mes le llega un mail a quien tenga algo pendiente (cuotas, clases o torneos), y otro el 15 a quien siga debiendo. Si el alumno tiene madre, padre o tutor con cuenta, le llega solo a esa persona.
      </p>
      {errorAccion && <MensajeError mensaje={errorAccion} />}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="text-sm text-gray-700">
          <p className="flex items-center gap-2 font-semibold text-gray-900">
            <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${activos ? 'bg-emerald-500' : 'bg-gray-300'}`} />
            {activos ? 'Prendidos' : 'Apagados'}
          </p>
          <p className="mt-1">
            {cuentas.total === 0
              ? 'Todavía no hay cuentas en el portal.'
              : [
                  `${personas(cuentas.reciben)} con el email confirmado`,
                  cuentas.sinConfirmar > 0 && `${cuentas.sinConfirmar} sin confirmar (no les llega)`,
                  cuentas.dadosDeBaja > 0 && `${cuentas.dadosDeBaja} no quieren recibirlos`,
                ]
                  .filter(Boolean)
                  .join(', ') + '.'}
          </p>
          {ultimoEnvio && (
            <p className="mt-1 text-gray-500">
              Último envío: {formatearFecha(ultimoEnvio.fecha)}, {ultimoEnvio.cantidad} {ultimoEnvio.cantidad === 1 ? 'correo' : 'correos'}.
            </p>
          )}
        </div>
        <Boton variante={activos ? 'secundario' : 'primario'} icono={activos ? 'notifications_off' : 'notifications_active'} disabled={ocupado} onClick={cambiar}>
          {activos ? 'Apagar' : 'Prender'}
        </Boton>
      </div>
    </>
  )
}
