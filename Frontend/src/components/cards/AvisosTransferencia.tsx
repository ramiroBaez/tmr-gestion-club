import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { FORMATO_PESOS, formatearFecha } from '../../constants/formato.constants'
import { apiFetch, ErrorApi, urlDeApi } from '../../hooks/apiCliente'
import { useAvisos } from '../../hooks/useAvisos'
import { useConsulta } from '../../hooks/useConsulta'
import type { AvisoARevisar } from '../../types/avisoTransferencia'
import { rechazarAvisoSchema, type RechazarAvisoInput } from '../../types/schemas/avisoTransferencia.schema'
import { Boton } from '../elements/Boton'
import { CampoTexto } from '../elements/CampoTexto'
import { MensajeError } from '../elements/EstadoCarga'
import { ModalBase } from '../modals/ModalBase'

// Avisos de "Ya transferí" para revisar (Admin y Jefe). Al confirmar, queda pagado como Transferencia.
export function AvisosTransferencia({ alCambiar }: { alCambiar: () => Promise<void> }) {
  const { avisar, confirmar } = useAvisos()
  const { datos: avisos, error, recargar } = useConsulta<AvisoARevisar[]>('/api/avisos-transferencia', 'No se pudieron cargar los avisos de transferencia')
  const [conFoto, setConFoto] = useState<AvisoARevisar | null>(null)
  const [aRechazar, setARechazar] = useState<AvisoARevisar | null>(null)
  const [enviando, setEnviando] = useState<string | null>(null)
  const [errorAccion, setErrorAccion] = useState<string | null>(null)

  async function confirmarAviso(aviso: AvisoARevisar) {
    const mensaje = `Revisá antes que los ${FORMATO_PESOS.format(aviso.total)} estén en la cuenta del club. Queda pagado: ${aviso.items.map((i) => i.detalle).join(', ')}, de ${aviso.alumno.nombreCompleto}.`
    if (!(await confirmar({ titulo: 'Confirmar transferencia', mensaje, textoConfirmar: 'Confirmar pago', tono: 'positivo' }))) return
    setErrorAccion(null)
    setEnviando(aviso.id)
    try {
      await apiFetch(`/api/avisos-transferencia/${aviso.id}/confirmar`, { method: 'POST', body: '{}' })
      avisar('Transferencia confirmada')
      await alCambiar()
    } catch (e) {
      setErrorAccion(e instanceof ErrorApi ? e.message : 'No se pudo confirmar la transferencia')
    } finally {
      await recargar()
      setEnviando(null)
    }
  }

  if (error) return <MensajeError mensaje={error} />
  if (!avisos || (avisos.length === 0 && !errorAccion)) return null
  return (
    <section aria-labelledby="tituloAvisos" className="rounded-2xl bg-white p-4 shadow-tarjeta ring-1 ring-gray-200 sm:p-5">
      <h2 id="tituloAvisos" className="font-display text-lg font-bold tracking-wide text-marino-900 uppercase">
        Transferencias para confirmar ({avisos.length})
      </h2>
      {errorAccion && <MensajeError mensaje={errorAccion} className="mt-3" />}
      <ul className="mt-1 divide-y divide-gray-100">
        {avisos.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4">
            <div className="min-w-0 flex-1 basis-72">
              <p className="flex flex-wrap items-baseline justify-between gap-x-3">
                <Link to={`/alumnos/${a.alumno.id}`} className="font-semibold text-gray-900 underline decoration-gray-300 underline-offset-3 hover:text-brand">
                  {a.alumno.nombreCompleto}
                </Link>
                <span className="font-semibold text-gray-900 tabular-nums">{FORMATO_PESOS.format(a.total)}</span>
              </p>
              <p className="text-sm text-gray-700">{a.items.map((i) => (a.items.length > 1 ? `${i.detalle} (${FORMATO_PESOS.format(i.monto)})` : i.detalle)).join(', ')}</p>
              <p className="mt-0.5 text-xs break-words text-gray-500">
                Transferido el {formatearFecha(a.fecha)}. Avisó {a.nombreCuenta}.{a.numeroOperacion && ` Operación ${a.numeroOperacion}.`}
              </p>
              {a.mismoNumero.length > 0 && (
                <p className="mt-1 text-xs font-medium text-amber-800">
                  Ese número también está en otro aviso: {a.mismoNumero.map((m) => `${m.alumno} (${m.estado.toLowerCase()})`).join(', ')}.
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {a.tieneFoto && (
                <Boton variante="secundario" icono="image" onClick={() => setConFoto(a)}>
                  Ver foto
                </Boton>
              )}
              <Boton variante="peligro" disabled={enviando === a.id} onClick={() => setARechazar(a)}>
                Rechazar
              </Boton>
              <Boton icono="check" disabled={enviando === a.id} onClick={() => confirmarAviso(a)}>
                {enviando === a.id ? 'Confirmando…' : 'Confirmar'}
              </Boton>
            </div>
          </li>
        ))}
      </ul>

      <ModalBase titulo="Comprobante" abierto={conFoto !== null} alCerrar={() => setConFoto(null)}>
        {conFoto && <img src={urlDeApi(`/api/avisos-transferencia/${conFoto.id}/foto`)} alt={`Comprobante de ${conFoto.alumno.nombreCompleto}`} className="w-full rounded-lg" />}
      </ModalBase>
      {aRechazar && (
        <RechazarModal
          aviso={aRechazar}
          alCerrar={() => setARechazar(null)}
          alRechazar={async () => {
            avisar('Aviso rechazado')
            await Promise.all([recargar(), alCambiar()])
          }}
        />
      )}
    </section>
  )
}

function RechazarModal({ aviso, alCerrar, alRechazar }: { aviso: AvisoARevisar; alCerrar: () => void; alRechazar: () => Promise<void> }) {
  const [error, setError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RechazarAvisoInput>({ resolver: zodResolver(rechazarAvisoSchema), defaultValues: { motivo: '' } })

  async function enviar(datos: RechazarAvisoInput) {
    setError(null)
    try {
      await apiFetch(`/api/avisos-transferencia/${aviso.id}/rechazar`, { method: 'POST', body: JSON.stringify(datos) })
      alCerrar()
      await alRechazar()
    } catch (e) {
      setError(e instanceof ErrorApi ? e.message : 'No se pudo rechazar el aviso')
    }
  }

  return (
    <ModalBase titulo="Rechazar aviso" abierto alCerrar={alCerrar}>
      <form onSubmit={handleSubmit(enviar)} noValidate>
        <p className="mb-4 text-sm text-gray-600">
          {aviso.alumno.nombreCompleto} sigue debiendo {FORMATO_PESOS.format(aviso.total)}. La familia ve el motivo en su portal y puede avisar de nuevo.
        </p>
        <CampoTexto id="motivoRechazo" etiqueta="Motivo" placeholder="Ej.: no aparece en la cuenta" error={errors.motivo?.message} {...register('motivo')} />
        {error && <MensajeError mensaje={error} />}
        <div className="flex justify-end gap-2">
          <Boton variante="secundario" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" variante="destructivo" disabled={isSubmitting}>
            {isSubmitting ? 'Rechazando…' : 'Rechazar'}
          </Boton>
        </div>
      </form>
    </ModalBase>
  )
}
