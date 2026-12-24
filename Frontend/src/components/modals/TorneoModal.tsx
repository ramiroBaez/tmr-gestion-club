import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { TIPOS_INSCRIPCION_TORNEO, VALORES_TIPO_INSCRIPCION_TORNEO } from '../../constants/tipoInscripcionTorneo.constants'
import { ErrorApi } from '../../hooks/apiCliente'
import type { TorneoConResumen } from '../../types/torneo'
import { torneoFormSchema, type TorneoFormInput } from '../../types/schemas/torneo.schema'
import { Boton } from '../elements/Boton'
import { CampoCheckbox } from '../elements/CampoCheckbox'
import { CampoSelect } from '../elements/CampoSelect'
import { CampoTexto } from '../elements/CampoTexto'
import { ModalBase } from './ModalBase'

interface TorneoModalProps {
  abierto: boolean
  torneo: TorneoConResumen | null
  alCerrar: () => void
  alGuardar: (datos: TorneoFormInput) => Promise<void>
}

function valoresIniciales(torneo: TorneoConResumen | null): TorneoFormInput {
  if (!torneo) {
    return { nombre: '', tipoInscripcion: TIPOS_INSCRIPCION_TORNEO.POR_CATEGORIA, fecha: '', lugar: '', cerrado: false }
  }
  return {
    nombre: torneo.nombre,
    tipoInscripcion: torneo.tipoInscripcion,
    fecha: torneo.fecha,
    lugar: torneo.lugar,
    costoInscripcion: torneo.costoInscripcion ?? undefined,
    venceElPago: torneo.venceElPago ?? undefined,
    cerrado: torneo.cerrado,
  }
}

// Campos opcionales: vacío → undefined (en lugar de NaN o '').
const numeroOpcional = (valor: unknown) => (valor === '' || valor === null ? undefined : Number(valor))
const textoOpcional = (valor: unknown) => (valor === '' ? undefined : valor)

function FormularioTorneo({ torneo, alCerrar, alGuardar }: Omit<TorneoModalProps, 'abierto'>) {
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<TorneoFormInput>({ resolver: zodResolver(torneoFormSchema), defaultValues: valoresIniciales(torneo) })

  const porEdad = watch('tipoInscripcion') === TIPOS_INSCRIPCION_TORNEO.POR_EDAD

  async function alEnviar(datos: TorneoFormInput) {
    setErrorEnvio(null)
    try {
      await alGuardar(datos)
      alCerrar()
    } catch (error) {
      setErrorEnvio(error instanceof ErrorApi ? error.message : 'No se pudo guardar el torneo')
    }
  }

  return (
          <form onSubmit={handleSubmit(alEnviar)}>
        <CampoTexto id="nombre" etiqueta="Torneo" error={errors.nombre?.message} {...register('nombre')} />
        <CampoSelect
          id="tipoInscripcion"
          etiqueta="Tipo de inscripción"
          opciones={VALORES_TIPO_INSCRIPCION_TORNEO}
          error={errors.tipoInscripcion?.message}
          {...register('tipoInscripcion')}
        />
        <p className="-mt-2 mb-3 text-xs text-gray-500">
          {porEdad
            ? '"Por edad" cobra según la categoría de edad (pestaña Precios por edad). El costo es el respaldo si falta un precio.'
            : '"Por categoría" cobra el mismo costo de inscripción a todos.'}
        </p>
        <div className="grid grid-cols-2 gap-x-3">
          <CampoTexto id="fecha" etiqueta="Fecha" type="date" error={errors.fecha?.message} {...register('fecha')} />
          <CampoTexto
            id="venceElPago"
            etiqueta="Vence el pago (opcional)"
            type="date"
            error={errors.venceElPago?.message}
            {...register('venceElPago', { setValueAs: textoOpcional })}
          />
        </div>
        <CampoTexto id="lugar" etiqueta="Lugar" error={errors.lugar?.message} {...register('lugar')} />
        <CampoTexto
          id="costoInscripcion"
          etiqueta={porEdad ? 'Costo de inscripción (opcional)' : 'Costo de inscripción'}
          type="number"
          step="0.01"
          error={errors.costoInscripcion?.message}
          {...register('costoInscripcion', { setValueAs: numeroOpcional })}
        />
        {torneo && (
          <CampoCheckbox
            id="cerrado"
            etiqueta="Cerrado (ya no se inscribe gente nueva; se pueden seguir cobrando los pagos pendientes)"
            {...register('cerrado')}
          />
        )}

        {errorEnvio && <p className="mb-3 text-xs text-red-600">{errorEnvio}</p>}

        <div className="mt-4 flex justify-end gap-2">
          <Boton variante="secundario" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Guardando…' : 'Guardar'}
          </Boton>
        </div>
      </form>
  )
}

// El formulario se monta de cero cada vez que se abre el modal (ModalBase no renderiza nada cerrado),
// así los valores por defecto se toman siempre del registro elegido. `reset` de react-hook-form
// ignora los campos en undefined y dejaba valores de la apertura anterior.
export function TorneoModal(props: TorneoModalProps) {
  return (
    <ModalBase titulo={props.torneo ? 'Editar torneo' : 'Nuevo torneo'} abierto={props.abierto} alCerrar={props.alCerrar}>
      <FormularioTorneo {...props} />
    </ModalBase>
  )
}
