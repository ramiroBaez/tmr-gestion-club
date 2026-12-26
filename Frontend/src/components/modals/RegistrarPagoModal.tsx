import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { FORMATO_PESOS, fechaDeHoyIso } from '../../constants/formato.constants'
import { FORMAS_PAGO_CUOTA } from '../../constants/formaPagoCuota.constants'
import { VALORES_MEDIO_DE_PAGO } from '../../constants/medioDePago.constants'
import { ErrorApi } from '../../hooks/apiCliente'
import type { Deudor } from '../../types/panel'
import { registrarPagoSchema, type RegistrarPagoInput } from '../../types/schemas/registrarPago.schema'
import { Boton } from '../elements/Boton'
import { CampoSelect } from '../elements/CampoSelect'
import { CampoTexto } from '../elements/CampoTexto'
import { ElegirFormaPago } from '../elements/ElegirFormaPago'
import { ModalBase } from './ModalBase'

interface RegistrarPagoModalProps {
  deudor: Pick<Deudor, 'alumno' | 'cuotaId' | 'debeCuota' | 'debeClases' | 'precioClase'> | null // null = cerrado
  mes: string
  alCerrar: () => void
  alGuardar: (cuotaId: string, datos: RegistrarPagoInput) => Promise<void>
}

// Cobro de la cuota del mes desde Cobrar (Admin o Ayudante, ej. cuando le pagan directo al Ayudante).
export function RegistrarPagoModal({ deudor, mes, alCerrar, alGuardar }: RegistrarPagoModalProps) {
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RegistrarPagoInput>({
    resolver: zodResolver(registrarPagoSchema),
    defaultValues: { fechaPago: fechaDeHoyIso(), formaPago: FORMAS_PAGO_CUOTA.MES },
  })

  useEffect(() => {
    if (deudor) reset({ fechaPago: fechaDeHoyIso(), formaPago: FORMAS_PAGO_CUOTA.MES, clasesPagadas: undefined })
  }, [deudor, reset])

  function cerrar() {
    setErrorEnvio(null)
    alCerrar()
  }

  async function alEnviar(datos: RegistrarPagoInput) {
    if (!deudor?.cuotaId) return
    setErrorEnvio(null)
    try {
      await alGuardar(deudor.cuotaId, datos)
      cerrar()
    } catch (error) {
      setErrorEnvio(error instanceof ErrorApi ? error.message : 'No se pudo registrar el pago')
    }
  }

  return (
    <ModalBase titulo="Registrar pago" abierto={deudor !== null} alCerrar={cerrar}>
      {deudor && (
        <form onSubmit={handleSubmit(alEnviar)} noValidate>
          <div className="mb-5 rounded-xl bg-brand-50/60 p-4 ring-1 ring-brand/15 ring-inset">
            <p className="text-sm text-gray-600">Cuota de {mes}</p>
            <p className="font-semibold text-marino-900">{deudor.alumno.nombreCompleto}</p>
            <p className="mt-1 font-display text-2xl font-bold tracking-wide text-marino-900 tabular-nums">
              {FORMATO_PESOS.format(deudor.debeCuota)}
            </p>
            {deudor.debeClases > 0 && (
              <p className="mt-1 text-xs text-gray-500">
                Las clases sueltas impagas ({FORMATO_PESOS.format(deudor.debeClases)}) se cobran aparte, desde Clases sueltas.
              </p>
            )}
          </div>
          <ElegirFormaPago
            registroForma={register('formaPago')}
            registroClases={register('clasesPagadas', { setValueAs: (valor) => (valor === '' || valor == null ? undefined : Number(valor)) })}
            forma={watch('formaPago')}
            clases={watch('clasesPagadas')}
            precioClase={deudor.precioClase}
            montoMes={deudor.debeCuota}
            error={errors.clasesPagadas?.message}
          />
          <CampoSelect
            id="medioDePago"
            etiqueta="Medio de pago"
            opciones={VALORES_MEDIO_DE_PAGO}
            textoVacio="Elegir…"
            error={errors.medioDePago?.message}
            {...register('medioDePago')}
          />
          <CampoTexto id="fechaPago" etiqueta="Fecha del pago" type="date" error={errors.fechaPago?.message} {...register('fechaPago')} />
          {errorEnvio && <p className="mb-3 text-sm font-medium text-red-600">{errorEnvio}</p>}
          <div className="mt-2 flex justify-end gap-2">
            <Boton variante="secundario" onClick={cerrar}>
              Cancelar
            </Boton>
            <Boton type="submit" icono="check" disabled={isSubmitting}>
              {isSubmitting ? 'Registrando…' : 'Registrar pago'}
            </Boton>
          </div>
        </form>
      )}
    </ModalBase>
  )
}
