import { zodResolver } from '@hookform/resolvers/zod'
import { useState, type ChangeEvent } from 'react'
import { useForm } from 'react-hook-form'
import { MODO_DEMO } from '../../constants/demo.constants'
import { FORMATO_PESOS, fechaDeHoyIso } from '../../constants/formato.constants'
import { achicarFoto, ERROR_FOTO } from '../../hooks/achicarFoto'
import { apiFetch, ErrorApi } from '../../hooks/apiCliente'
import type { PendientePortal } from '../../types/portal'
import { avisoTransferenciaSchema, type AvisoTransferenciaInput } from '../../types/schemas/avisoTransferencia.schema'
import { Boton } from '../elements/Boton'
import { CampoTexto } from '../elements/CampoTexto'
import { MensajeError } from '../elements/EstadoCarga'
import { ModalBase } from './ModalBase'

interface Props {
  alumnoId: string
  pendientes: PendientePortal[] // los que todavía no están en revisión
  alCerrar: () => void
  alAvisar: () => Promise<void>
}

// "Ya transferí": se monta al abrirlo, así arranca siempre con todo lo pendiente marcado.
export function AvisarTransferenciaModal({ alumnoId, pendientes, alCerrar, alAvisar }: Props) {
  const [foto, setFoto] = useState<string | null>(null)
  const [leyendoFoto, setLeyendoFoto] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<AvisoTransferenciaInput>({
    resolver: zodResolver(avisoTransferenciaSchema),
    defaultValues: { movimientos: pendientes.map((p) => p.id), fecha: fechaDeHoyIso(), numeroOperacion: '' },
  })
  const elegidos = watch('movimientos')
  const total = pendientes.filter((p) => elegidos.includes(p.id)).reduce((suma, p) => suma + p.monto, 0)

  async function elegirFoto(evento: ChangeEvent<HTMLInputElement>) {
    const archivo = evento.target.files?.[0]
    setFoto(null)
    setError(null)
    if (!archivo) return
    setLeyendoFoto(true)
    try {
      setFoto(await achicarFoto(archivo))
    } catch {
      evento.target.value = ''
      setError(ERROR_FOTO)
    } finally {
      setLeyendoFoto(false)
    }
  }

  async function enviar(datos: AvisoTransferenciaInput) {
    setError(null)
    if (!datos.numeroOperacion && !foto) {
      setError(MODO_DEMO ? 'Poné el número de operación' : 'Poné el número de operación o subí una foto del comprobante')
      return
    }
    try {
      await apiFetch(`/api/portal/alumnos/${alumnoId}/avisos`, { method: 'POST', body: JSON.stringify({ ...datos, foto }) })
      await alAvisar()
      alCerrar()
    } catch (e) {
      setError(e instanceof ErrorApi ? e.message : 'No se pudo mandar el aviso. Revisá tu conexión y probá de nuevo.')
    }
  }

  return (
    <ModalBase titulo="Ya transferí" abierto alCerrar={alCerrar}>
      <form onSubmit={handleSubmit(enviar)} noValidate>
        <fieldset className="mb-5">
          <legend className="mb-1 text-sm font-medium text-gray-700">¿Qué pagaste?</legend>
          <div className="divide-y divide-gray-100">
            {pendientes.map((p) => (
              <label key={p.id} className="flex min-h-11 cursor-pointer items-center gap-3 py-2 text-sm">
                <input type="checkbox" value={p.id} className="h-5 w-5 shrink-0 rounded border-gray-300" {...register('movimientos')} />
                <span className="min-w-0 flex-1 text-gray-900">{p.detalle}</span>
                <span className="font-semibold text-gray-900 tabular-nums">{FORMATO_PESOS.format(p.monto)}</span>
              </label>
            ))}
          </div>
          <p className="mt-2 flex items-baseline justify-between border-t border-gray-200 pt-3 text-sm text-gray-600">
            Total transferido
            <span className="font-display text-2xl font-bold text-marino-900 tabular-nums">{FORMATO_PESOS.format(total)}</span>
          </p>
          {errors.movimientos && <p className="mt-1 text-xs font-medium text-red-600">{errors.movimientos.message}</p>}
        </fieldset>
        <CampoTexto id="fechaTransferencia" etiqueta="Fecha de la transferencia" type="date" max={fechaDeHoyIso()} error={errors.fecha?.message} {...register('fecha')} />
        <CampoTexto id="numeroOperacion" etiqueta="Número de operación" autoComplete="off" error={errors.numeroOperacion?.message} {...register('numeroOperacion')} />
        {!MODO_DEMO && (
          <div className="mb-4">
            <label htmlFor="fotoComprobante" className="mb-1.5 block text-sm font-medium text-gray-700">
              O una foto del comprobante
            </label>
            <input
              id="fotoComprobante"
              type="file"
              accept="image/*"
              onChange={elegirFoto}
              className="w-full text-sm text-gray-600 file:mr-3 file:min-h-10 file:cursor-pointer file:rounded-lg file:border-0 file:bg-brand-50 file:px-4 file:text-sm file:font-semibold file:text-brand-dark"
            />
            {foto && <img src={`data:image/jpeg;base64,${foto}`} alt="Comprobante elegido" className="mt-3 max-h-40 rounded-lg ring-1 ring-gray-200" />}
          </div>
        )}
        {error && <MensajeError mensaje={error} />}
        <div className="mt-2 flex justify-end gap-2">
          <Boton variante="secundario" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" disabled={isSubmitting || leyendoFoto}>
            {isSubmitting ? 'Enviando…' : leyendoFoto ? 'Leyendo la foto…' : 'Avisar al club'}
          </Boton>
        </div>
      </form>
    </ModalBase>
  )
}
