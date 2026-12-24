import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { VALORES_MES } from '../../constants/mes.constants'
import { ErrorApi } from '../../hooks/apiCliente'
import type { GastoFijo } from '../../types/gastoFijo'
import { gastoFijoFormSchema, type GastoFijoFormInput } from '../../types/schemas/gastoFijo.schema'
import { Boton } from '../elements/Boton'
import { CampoCheckbox } from '../elements/CampoCheckbox'
import { CampoSelect } from '../elements/CampoSelect'
import { CampoTexto } from '../elements/CampoTexto'
import { ModalBase } from './ModalBase'

interface GastoFijoModalProps {
  abierto: boolean
  gastoFijo: GastoFijo | null
  categorias: string[] // catálogo vigente (ConfiguracionGeneral.categoriasGasto)
  alCerrar: () => void
  alGuardar: (datos: GastoFijoFormInput) => Promise<void>
}

const MES_ACTUAL = VALORES_MES[new Date().getMonth()]
const VALORES_POR_DEFECTO: GastoFijoFormInput = { categoria: '', detalle: '', monto: 0, activo: true, desdeMes: MES_ACTUAL }

export function GastoFijoModal({ abierto, gastoFijo, categorias, alCerrar, alGuardar }: GastoFijoModalProps) {
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<GastoFijoFormInput>({ resolver: zodResolver(gastoFijoFormSchema), defaultValues: VALORES_POR_DEFECTO })

  useEffect(() => {
    if (!abierto) return
    setErrorEnvio(null)
    reset(
      gastoFijo
        ? { categoria: gastoFijo.categoria, detalle: gastoFijo.detalle ?? '', monto: gastoFijo.monto, activo: gastoFijo.activo }
        : VALORES_POR_DEFECTO,
    )
  }, [abierto, gastoFijo, reset])

  async function alEnviar(datos: GastoFijoFormInput) {
    setErrorEnvio(null)
    try {
      await alGuardar(datos)
      alCerrar()
    } catch (error) {
      setErrorEnvio(error instanceof ErrorApi ? error.message : 'No se pudo guardar el gasto fijo')
    }
  }

  return (
    <ModalBase titulo={gastoFijo ? 'Editar gasto fijo' : 'Nuevo gasto fijo'} abierto={abierto} alCerrar={alCerrar}>
      <form onSubmit={handleSubmit(alEnviar)}>
        <CampoTexto id="categoria" etiqueta="Categoría" sugerencias={categorias} error={errors.categoria?.message} {...register('categoria')} />
        <CampoTexto id="detalle" etiqueta="Detalle (opcional)" error={errors.detalle?.message} {...register('detalle')} />
        <CampoTexto
          id="monto"
          etiqueta="Monto por mes"
          type="number"
          step="0.01"
          error={errors.monto?.message}
          {...register('monto', { valueAsNumber: true })}
        />
        {gastoFijo ? (
          <>
            <CampoCheckbox id="activo" etiqueta="Activo (se sigue generando cada mes)" {...register('activo')} />
            <p className="mb-3 text-xs text-gray-500">
              Los cambios se aplican desde {MES_ACTUAL} en adelante, salvo en los meses que hayas editado a mano.
            </p>
          </>
        ) : (
          <CampoSelect id="desdeMes" etiqueta="Generar desde" opciones={VALORES_MES} error={errors.desdeMes?.message} {...register('desdeMes')} />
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
    </ModalBase>
  )
}
