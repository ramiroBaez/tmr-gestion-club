import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { fechaDeHoyIso, vacioAIndefinido } from '../../constants/formato.constants'
import { VALORES_MEDIO_DE_PAGO } from '../../constants/medioDePago.constants'
import { ErrorApi } from '../../hooks/apiCliente'
import type { Alumno } from '../../types/alumno'
import type { ClaseSueltaConAlumno } from '../../types/claseSuelta'
import { claseSueltaFormSchema, type ClaseSueltaFormInput } from '../../types/schemas/claseSuelta.schema'
import { Boton } from '../elements/Boton'
import { CampoCheckbox } from '../elements/CampoCheckbox'
import { CampoRecibidoPor } from '../elements/CampoRecibidoPor'
import { CampoSelect } from '../elements/CampoSelect'
import { SelectorAlumno } from '../elements/SelectorAlumno'
import { CampoTexto } from '../elements/CampoTexto'
import { ModalBase } from './ModalBase'

interface ClaseSueltaModalProps {
  abierto: boolean
  clase: ClaseSueltaConAlumno | null
  alumnos: Alumno[]
  alCerrar: () => void
  alGuardar: (datos: ClaseSueltaFormInput) => Promise<void>
}

function valoresIniciales(clase: ClaseSueltaConAlumno | null): ClaseSueltaFormInput {
  if (!clase) return { fecha: fechaDeHoyIso(), alumnoId: '', pago: false }
  return { fecha: clase.fecha, alumnoId: clase.alumnoId, pago: clase.pago, medioDePago: clase.medioDePago ?? undefined, recibidoPor: clase.recibidoPor ?? undefined }
}

function FormularioClaseSuelta({ clase, alumnos, alCerrar, alGuardar }: Omit<ClaseSueltaModalProps, 'abierto'>) {
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ClaseSueltaFormInput>({
    resolver: zodResolver(claseSueltaFormSchema),
    defaultValues: valoresIniciales(clase),
  })

  const pago = watch('pago')

  async function alEnviar(datos: ClaseSueltaFormInput) {
    setErrorEnvio(null)
    try {
      // Como en el Excel, el medio de pago solo aplica si pagó.
      await alGuardar(datos.pago ? datos : { ...datos, medioDePago: undefined })
      alCerrar()
    } catch (error) {
      setErrorEnvio(error instanceof ErrorApi ? error.message : 'No se pudo guardar la clase')
    }
  }

  return (
          <form onSubmit={handleSubmit(alEnviar)}>
        <CampoTexto
          id="fecha"
          etiqueta="Fecha de la clase"
          type="date"
          error={errors.fecha?.message}
          {...register('fecha')}
        />
        <SelectorAlumno
          alumnos={alumnos}
          valorActual={watch('alumnoId')}
          error={errors.alumnoId?.message}
          {...register('alumnoId')}
        />
        <CampoCheckbox id="pago" etiqueta="Pagó" {...register('pago')} />
        {pago && (
          <CampoSelect
            id="medioDePago"
            etiqueta="Medio de pago"
            opciones={VALORES_MEDIO_DE_PAGO}
            textoVacio="Elegir…"
            error={errors.medioDePago?.message}
            {...register('medioDePago', { setValueAs: vacioAIndefinido })}
          />
        )}
        {pago && <CampoRecibidoPor medio={watch('medioDePago')} registro={register('recibidoPor', { setValueAs: vacioAIndefinido })} />}
        <p className="mb-3 text-xs text-gray-500">
          El precio sale de Configuración según el mes de la clase y queda fijo cuando se marca como pagada.
        </p>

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
export function ClaseSueltaModal(props: ClaseSueltaModalProps) {
  return (
    <ModalBase titulo={props.clase ? 'Editar clase suelta' : 'Nueva clase suelta'} abierto={props.abierto} alCerrar={props.alCerrar}>
      <FormularioClaseSuelta {...props} />
    </ModalBase>
  )
}
