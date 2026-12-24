import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { ErrorApi } from '../../hooks/apiCliente'
import type { Empleado } from '../../types/empleado'
import { empleadoFormSchema, type EmpleadoFormInput } from '../../types/schemas/empleado.schema'
import { Boton } from '../elements/Boton'
import { CampoCheckbox } from '../elements/CampoCheckbox'
import { CampoTexto } from '../elements/CampoTexto'
import { ModalBase } from './ModalBase'

interface EmpleadoModalProps {
  abierto: boolean
  empleado: Empleado | null
  alCerrar: () => void
  alGuardar: (datos: EmpleadoFormInput) => Promise<void>
}

const VALORES_POR_DEFECTO: EmpleadoFormInput = {
  nombre: '',
  valorHora: 0,
  activo: true,
}

export function EmpleadoModal({ abierto, empleado, alCerrar, alGuardar }: EmpleadoModalProps) {
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<EmpleadoFormInput>({
    resolver: zodResolver(empleadoFormSchema),
    defaultValues: VALORES_POR_DEFECTO,
  })

  useEffect(() => {
    if (!abierto) return
    setErrorEnvio(null)
    reset(
      empleado
        ? {
            nombre: empleado.nombre,
            valorHora: empleado.valorHora,
            activo: empleado.activo,
          }
        : VALORES_POR_DEFECTO,
    )
  }, [abierto, empleado, reset])

  async function alEnviar(datos: EmpleadoFormInput) {
    setErrorEnvio(null)
    try {
      await alGuardar(datos)
      alCerrar()
    } catch (error) {
      setErrorEnvio(error instanceof ErrorApi ? error.message : 'No se pudo guardar el empleado')
    }
  }

  return (
    <ModalBase titulo={empleado ? 'Editar empleado' : 'Nuevo empleado'} abierto={abierto} alCerrar={alCerrar}>
      <form onSubmit={handleSubmit(alEnviar)}>
        <CampoTexto id="nombre" etiqueta="Nombre" error={errors.nombre?.message} {...register('nombre')} />
        <CampoTexto
          id="valorHora"
          etiqueta="Valor de la hora de trabajo"
          type="number"
          step="0.01"
          error={errors.valorHora?.message}
          {...register('valorHora', { valueAsNumber: true })}
        />
        <CampoCheckbox id="activo" etiqueta="Activo" {...register('activo')} />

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
    </ModalBase>
  )
}
