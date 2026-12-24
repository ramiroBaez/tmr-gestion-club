import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { fechaDeHoyIso } from '../../constants/formato.constants'
import { VALORES_MES } from '../../constants/mes.constants'
import { ErrorApi } from '../../hooks/apiCliente'
import type { Gasto } from '../../types/gasto'
import { gastoFormSchema, type GastoFormInput } from '../../types/schemas/gasto.schema'
import { Boton } from '../elements/Boton'
import { CampoSelect } from '../elements/CampoSelect'
import { CampoTexto } from '../elements/CampoTexto'
import { ModalBase } from './ModalBase'

interface GastoModalProps {
  abierto: boolean
  gasto: Gasto | null
  categorias: string[] // catálogo vigente (ConfiguracionGeneral.categoriasGasto)
  alCerrar: () => void
  alGuardar: (datos: GastoFormInput) => Promise<void>
}

function valoresPorDefecto(): GastoFormInput {
  return {
    fecha: fechaDeHoyIso(),
    mes: VALORES_MES[new Date().getMonth()],
    categoria: '',
    detalle: '',
    monto: 0,
  }
}

export function GastoModal({ abierto, gasto, categorias, alCerrar, alGuardar }: GastoModalProps) {
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<GastoFormInput>({
    resolver: zodResolver(gastoFormSchema),
    defaultValues: valoresPorDefecto(),
  })

  useEffect(() => {
    if (!abierto) return
    setErrorEnvio(null)
    reset(
      gasto
        ? {
            // El backend devuelve un DateTime completo; el <input type="date"> necesita YYYY-MM-DD.
            fecha: gasto.fecha.slice(0, 10),
            mes: gasto.mes,
            categoria: gasto.categoria,
            detalle: gasto.detalle ?? '',
            monto: gasto.monto,
          }
        : valoresPorDefecto(),
    )
  }, [abierto, gasto, reset])

  async function alEnviar(datos: GastoFormInput) {
    setErrorEnvio(null)
    try {
      await alGuardar(datos)
      alCerrar()
    } catch (error) {
      setErrorEnvio(error instanceof ErrorApi ? error.message : 'No se pudo guardar el gasto')
    }
  }

  return (
    <ModalBase titulo={gasto ? 'Editar gasto' : 'Nuevo gasto'} abierto={abierto} alCerrar={alCerrar}>
      <form onSubmit={handleSubmit(alEnviar)}>
        <CampoTexto id="fecha" etiqueta="Fecha" type="date" error={errors.fecha?.message} {...register('fecha')} />
        <CampoSelect id="mes" etiqueta="Mes" opciones={VALORES_MES} error={errors.mes?.message} {...register('mes')} />
        <CampoTexto
          id="categoria"
          etiqueta="Categoría"
          sugerencias={categorias}
          error={errors.categoria?.message}
          {...register('categoria')}
        />
        <CampoTexto
          id="detalle"
          etiqueta="Detalle (opcional)"
          error={errors.detalle?.message}
          {...register('detalle')}
        />
        <CampoTexto
          id="monto"
          etiqueta="Monto"
          type="number"
          step="0.01"
          error={errors.monto?.message}
          {...register('monto', { valueAsNumber: true })}
        />

        {gasto?.gastoFijoId && (
          <p className="mb-3 text-xs text-gray-500">
            Es un gasto fijo: si cambiás el monto de este mes (o de uno futuro), también cambia en los meses siguientes que no hayas editado.
          </p>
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
