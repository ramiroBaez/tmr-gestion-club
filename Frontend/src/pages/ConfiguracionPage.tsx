import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Boton } from '../components/elements/Boton'
import { CampoTexto } from '../components/elements/CampoTexto'
import { EditorEtiquetas } from '../components/elements/EditorEtiquetas'
import { PageHeader } from '../components/elements/PageHeader'
import { FORMATO_PESOS } from '../constants/formato.constants'
import { ErrorApi } from '../hooks/apiCliente'
import { useConfiguracion } from '../hooks/useConfiguracion'
import type { ConfiguracionAnual } from '../types/configuracionAnual'
import type { ConfiguracionGeneral } from '../types/configuracionGeneral'
import {
  configuracionAnualFormSchema,
  type ConfiguracionAnualFormInput,
} from '../types/schemas/configuracionAnual.schema'
import {
  configuracionGeneralFormSchema,
  transferenciaFormSchema,
  type ConfiguracionGeneralFormInput,
  type TransferenciaFormInput,
} from '../types/schemas/configuracionGeneral.schema'
import { RecordatoriosDePago } from '../components/cards/RecordatoriosDePago'
import { Cargando, MensajeError } from '../components/elements/EstadoCarga'

function mensajeDeError(error: unknown) {
  return error instanceof ErrorApi ? error.message : 'No se pudo guardar'
}

function Tarjeta({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl bg-white p-5 shadow-tarjeta ring-1 ring-gray-200 sm:p-6">
      <h2 className="mb-4 font-display text-xl font-bold tracking-wide text-marino-900 uppercase">{titulo}</h2>
      {children}
    </section>
  )
}

interface FormularioGeneralProps {
  general: ConfiguracionGeneral
  cuotaDelMesActual: number
  alGuardar: (datos: ConfiguracionGeneralFormInput) => Promise<void>
}

function FormularioGeneral({ general, cuotaDelMesActual, alGuardar }: FormularioGeneralProps) {
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ConfiguracionGeneralFormInput>({
    resolver: zodResolver(configuracionGeneralFormSchema),
    defaultValues: { anioActivo: general.anioActivo, categoriasGasto: general.categoriasGasto },
  })

  const categorias = watch('categoriasGasto')
  const anioIngresado = watch('anioActivo')

  async function alEnviar(datos: ConfiguracionGeneralFormInput) {
    setMensaje(null)
    try {
      await alGuardar(datos)
      reset(datos)
      setMensaje({ tipo: 'ok', texto: 'Guardado' })
    } catch (error) {
      setMensaje({ tipo: 'error', texto: mensajeDeError(error) })
    }
  }

  return (
    <Tarjeta titulo="Ajustes generales">
      <form onSubmit={handleSubmit(alEnviar)}>
        <div className="grid gap-x-4 sm:grid-cols-3">
          <CampoTexto
            id="anioActivo"
            etiqueta="Año activo"
            type="number"
            error={errors.anioActivo?.message}
            {...register('anioActivo', { valueAsNumber: true })}
          />
          <div className="mb-3">
            <p className="mb-1 text-sm font-medium text-gray-700">Mes actual</p>
            <p className="rounded-md bg-gray-100 px-3 py-2 text-sm text-gray-700">{general.mesActual}</p>
          </div>
          <div className="mb-3">
            <p className="mb-1 text-sm font-medium text-gray-700">Cuota del mes actual</p>
            <p className="rounded-md bg-gray-100 px-3 py-2 text-sm text-gray-700">
              {FORMATO_PESOS.format(cuotaDelMesActual)}
            </p>
          </div>
        </div>
        {anioIngresado !== general.anioActivo && !Number.isNaN(anioIngresado) && (
          <p className="mb-3 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Al cambiar de año se crea la configuración de {anioIngresado} copiando las cuotas y precios del año
            anterior, y se generan los 12 meses de sueldo de cada empleado activo. Lo cargado en {general.anioActivo}{' '}
            no se modifica.
          </p>
        )}

        <p className="mb-2 text-sm font-medium text-gray-700">Categorías de gasto</p>
        <div className="mb-3">
          <EditorEtiquetas
            valores={categorias}
            alCambiar={(valores) => setValue('categoriasGasto', valores, { shouldDirty: true, shouldValidate: true })}
            textoNueva="Nueva categoría"
          />
        </div>
        {errors.categoriasGasto && <p className="mb-3 text-xs text-red-600">{errors.categoriasGasto.message}</p>}

        <div className="flex items-center justify-end gap-3">
          {mensaje && (
            <span className={`text-xs ${mensaje.tipo === 'ok' ? 'text-emerald-700' : 'text-red-600'}`}>
              {mensaje.texto}
            </span>
          )}
          <Boton type="submit" disabled={isSubmitting || !isDirty}>
            {isSubmitting ? 'Guardando…' : 'Guardar'}
          </Boton>
        </div>
      </form>
    </Tarjeta>
  )
}

interface FormularioTransferenciaProps {
  general: ConfiguracionGeneral
  alGuardar: (datos: TransferenciaFormInput) => Promise<void>
}

function FormularioTransferencia({ general, alGuardar }: FormularioTransferenciaProps) {
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<TransferenciaFormInput>({
    resolver: zodResolver(transferenciaFormSchema),
    defaultValues: {
      aliasTransferencia: general.aliasTransferencia ?? '',
      cbuTransferencia: general.cbuTransferencia ?? '',
      titularTransferencia: general.titularTransferencia ?? '',
    },
  })

  async function alEnviar(datos: TransferenciaFormInput) {
    setMensaje(null)
    try {
      await alGuardar(datos)
      reset(datos)
      setMensaje({ tipo: 'ok', texto: 'Guardado' })
    } catch (error) {
      setMensaje({ tipo: 'error', texto: mensajeDeError(error) })
    }
  }

  return (
    <Tarjeta titulo="Datos para transferir">
      <p className="mb-4 text-sm text-gray-600">Los ven los alumnos en su portal, al lado de lo que tienen pendiente. Lo que dejes vacío no aparece.</p>
      <form onSubmit={handleSubmit(alEnviar)} noValidate>
        <div className="grid gap-x-4 sm:grid-cols-3">
          <CampoTexto id="aliasTransferencia" etiqueta="Alias" autoCapitalize="none" spellCheck={false} error={errors.aliasTransferencia?.message} {...register('aliasTransferencia')} />
          <CampoTexto id="cbuTransferencia" etiqueta="CBU o CVU" inputMode="numeric" error={errors.cbuTransferencia?.message} {...register('cbuTransferencia')} />
          <CampoTexto id="titularTransferencia" etiqueta="A nombre de" error={errors.titularTransferencia?.message} {...register('titularTransferencia')} />
        </div>
        <div className="flex items-center justify-end gap-3">
          {mensaje && <span className={`text-xs ${mensaje.tipo === 'ok' ? 'text-emerald-700' : 'text-red-600'}`}>{mensaje.texto}</span>}
          <Boton type="submit" disabled={isSubmitting || !isDirty}>
            {isSubmitting ? 'Guardando…' : 'Guardar'}
          </Boton>
        </div>
      </form>
    </Tarjeta>
  )
}

interface FormularioAnualProps {
  anual: ConfiguracionAnual
  alGuardar: (anio: number, datos: ConfiguracionAnualFormInput) => Promise<void>
}

function FormularioAnual({ anual, alGuardar }: FormularioAnualProps) {
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ConfiguracionAnualFormInput>({
    resolver: zodResolver(configuracionAnualFormSchema),
    defaultValues: {
      // Se redondea para evitar 15.000000000000002 al pasar de 0.15 a porcentaje.
      descuentoFamiliarPorcentaje: Math.round(anual.descuentoFamiliar * 10000) / 100,
      cuotasMensuales: anual.cuotasMensuales,
      preciosClaseSuelta: anual.preciosClaseSuelta,
    },
  })

  async function alEnviar(datos: ConfiguracionAnualFormInput) {
    setMensaje(null)
    try {
      await alGuardar(anual.anio, datos)
      reset(datos)
      setMensaje({ tipo: 'ok', texto: 'Guardado' })
    } catch (error) {
      setMensaje({ tipo: 'error', texto: mensajeDeError(error) })
    }
  }

  const claseInput = 'w-full max-w-32 rounded-lg border border-gray-300 bg-white shadow-xs px-2 py-1 text-sm'

  return (
    <Tarjeta titulo={`Cuotas y precios ${anual.anio}`}>
      <form onSubmit={handleSubmit(alEnviar)}>
        <div className="max-w-xs">
          <CampoTexto
            id="descuentoFamiliarPorcentaje"
            etiqueta="Descuento familiar (%)"
            type="number"
            step="0.01"
            error={errors.descuentoFamiliarPorcentaje?.message}
            {...register('descuentoFamiliarPorcentaje', { valueAsNumber: true })}
          />
        </div>

        <p className="mb-2 text-xs text-gray-500">
          Si aumentás la cuota o la clase suelta, cambiala desde ese mes en adelante. Lo ya generado no se modifica.
        </p>
        <div className="mb-4 overflow-x-auto rounded-lg border border-gray-200">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-200 bg-gray-50 text-gray-500">
              <tr>
                <th className="px-4 py-2 font-medium">Mes</th>
                <th className="px-4 py-2 font-medium">Cuota mensual</th>
                <th className="px-4 py-2 font-medium">Clase suelta</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {anual.cuotasMensuales.map(({ mes }, indice) => (
                <tr key={mes}>
                  <td className="px-4 py-2 text-gray-900">{mes}</td>
                  <td className="px-4 py-2">
                    <input
                      type="number"
                      step="0.01"
                      aria-label={`Cuota mensual de ${mes}`}
                      className={claseInput}
                      {...register(`cuotasMensuales.${indice}.cuotaMensual`, { valueAsNumber: true })}
                    />
                    {errors.cuotasMensuales?.[indice]?.cuotaMensual && (
                      <p className="mt-1 text-xs text-red-600">
                        {errors.cuotasMensuales[indice]?.cuotaMensual?.message}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-2">
                    <input
                      type="number"
                      step="0.01"
                      aria-label={`Precio de la clase suelta de ${mes}`}
                      className={claseInput}
                      {...register(`preciosClaseSuelta.${indice}.precio`, { valueAsNumber: true })}
                    />
                    {errors.preciosClaseSuelta?.[indice]?.precio && (
                      <p className="mt-1 text-xs text-red-600">{errors.preciosClaseSuelta[indice]?.precio?.message}</p>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-end gap-3">
          {mensaje && (
            <span className={`text-xs ${mensaje.tipo === 'ok' ? 'text-emerald-700' : 'text-red-600'}`}>
              {mensaje.texto}
            </span>
          )}
          <Boton type="submit" disabled={isSubmitting || !isDirty}>
            {isSubmitting ? 'Guardando…' : 'Guardar'}
          </Boton>
        </div>
      </form>
    </Tarjeta>
  )
}

export function ConfiguracionPage() {
  const { configuracion, cargando, error, guardarGeneral, guardarTransferencia, guardarAnual } = useConfiguracion()

  return (
    <>
      <PageHeader
        titulo="Configuración"
        descripcion="Año activo, descuento familiar, cuota y clase suelta por mes, y categorías de gasto."
      />

      {cargando && !configuracion && <Cargando />}
      {error && <MensajeError mensaje={error} />}

      {configuracion && (
        <div className="flex flex-col gap-6">
          {/* Al cambiar de año, la key reinicia los formularios con los datos de la nueva temporada. */}
          <FormularioGeneral
            key={`general-${configuracion.general.anioActivo}`}
            general={configuracion.general}
            cuotaDelMesActual={configuracion.anual.cuotaDelMesActual}
            alGuardar={guardarGeneral}
          />
          <FormularioTransferencia general={configuracion.general} alGuardar={guardarTransferencia} />
          <Tarjeta titulo="Recordatorios de pago por mail">
            <RecordatoriosDePago tieneDatosParaTransferir={!!(configuracion.general.aliasTransferencia || configuracion.general.cbuTransferencia)} />
          </Tarjeta>
          <FormularioAnual
            key={`anual-${configuracion.anual.anio}`}
            anual={configuracion.anual}
            alGuardar={guardarAnual}
          />
        </div>
      )}
    </>
  )
}
