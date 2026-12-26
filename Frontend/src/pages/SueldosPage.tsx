import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useFieldArray, useForm } from 'react-hook-form'
import { TarjetaIndicador } from '../components/cards/TarjetaIndicador'
import { SelectorMes } from '../components/elements/SelectorMes'
import { EfectivoRecibido } from '../components/cards/EfectivoRecibido'
import { EtiquetaEstado } from '../components/elements/EtiquetaEstado'
import { PageHeader } from '../components/elements/PageHeader'
import { Tabla } from '../components/elements/Tabla'
import type { ColumnaTabla } from '../components/elements/Tabla'
import { VALORES_MEDIO_DE_PAGO } from '../constants/medioDePago.constants'
import { VALORES_MES, type Mes } from '../constants/mes.constants'
import { ErrorApi } from '../hooks/apiCliente'
import { useSueldos } from '../hooks/useSueldos'
import type { SueldoConDerivados } from '../types/sueldo'
import { sueldoActualizarSchema, type SueldoActualizarInput } from '../types/schemas/sueldo.schema'
import { FORMATO_PESOS } from '../constants/formato.constants'
import { Cargando, EstadoVacio, MensajeError } from '../components/elements/EstadoCarga'

interface FilaSueldoProps {
  sueldo: SueldoConDerivados
  alGuardar: (id: string, datos: SueldoActualizarInput) => Promise<void>
  modo: 'fila' | 'tarjeta'
}

function FilaSueldo({ sueldo, alGuardar, modo }: FilaSueldoProps) {
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null)
  const {
    register,
    control,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<SueldoActualizarInput>({
    resolver: zodResolver(sueldoActualizarSchema),
    defaultValues: {
      horasTrabajadas: sueldo.horasTrabajadas,
      extras: sueldo.extras,
      pagado: sueldo.pagado,
      medioDePago: sueldo.medioDePago,
    },
  })

  const pagado = watch('pagado')
  const { fields: camposExtras, append, remove } = useFieldArray({ control, name: 'extras' })
  const horasTrabajadas = watch('horasTrabajadas') || 0
  const extrasCargados = watch('extras') ?? []
  const pagoPorHoras = horasTrabajadas * sueldo.valorHora
  const totalExtras = extrasCargados.reduce((suma, extra) => suma + (Number(extra?.monto) || 0), 0)
  const totalAPagar = pagoPorHoras + totalExtras

  async function alEnviar(datos: SueldoActualizarInput) {
    setErrorEnvio(null)
    try {
      await alGuardar(sueldo.id, datos)
    } catch (error) {
      setErrorEnvio(error instanceof ErrorApi ? error.message : 'No se pudo guardar')
    }
  }

  const campoHoras = (
    <input
      type="number"
      step="0.01"
      aria-label="Horas trabajadas"
      className="w-20 rounded-lg border border-gray-300 bg-white shadow-xs px-2 py-1 text-sm"
      {...register('horasTrabajadas', { valueAsNumber: true })}
    />
  )
  // Extras del mes (tareas ajenas a las horas, ej. ayudar con algo): descripción + monto, se suman al total.
  const campoExtras = (
    <div className="flex flex-col gap-1.5">
      {camposExtras.map((campo, indice) => (
        <div key={campo.id} className="flex items-center gap-1">
          <input
            type="text"
            aria-label="Descripción del extra"
            placeholder="Qué hizo"
            className="w-32 rounded-lg border border-gray-300 bg-white shadow-xs px-2 py-1 text-sm"
            {...register(`extras.${indice}.descripcion`)}
          />
          <input
            type="number"
            step="0.01"
            aria-label="Monto del extra"
            placeholder="$"
            className="w-24 rounded-lg border border-gray-300 bg-white shadow-xs px-2 py-1 text-sm"
            {...register(`extras.${indice}.monto`, { valueAsNumber: true })}
          />
          <button type="button" aria-label="Quitar extra" onClick={() => remove(indice)} className="text-gray-400 hover:text-red-600">
            <span aria-hidden className="material-symbols-outlined text-base">close</span>
          </button>
        </div>
      ))}
      {(errors.extras?.length ?? 0) > 0 && <p className="text-xs text-red-600">Completá la descripción y el monto de cada extra</p>}
      <button
        type="button"
        onClick={() => append({ descripcion: '', monto: 0 })}
        className="self-start text-xs font-medium text-brand hover:underline"
      >
        + Agregar extra
      </button>
    </div>
  )
  const campoPago = (
    <div className="flex flex-col items-start gap-1 xl:flex-row xl:items-center xl:gap-2">
      <label className="flex items-center gap-2 text-gray-700">
        <input type="checkbox" className="h-4 w-4 rounded border-gray-300" {...register('pagado')} /> Pagado
      </label>
      {pagado && (
        <select
          aria-label="Medio de pago"
          className="rounded-lg border border-gray-300 bg-white shadow-xs px-2 py-1 text-sm"
          {...register('medioDePago')}
        >
          <option value="">Elegir…</option>
          {VALORES_MEDIO_DE_PAGO.map((medio) => (
            <option key={medio} value={medio}>
              {medio}
            </option>
          ))}
        </select>
      )}
      {errors.medioDePago && <p className="text-xs text-red-600">{errors.medioDePago.message}</p>}
    </div>
  )
  const botonGuardar = (
    <>
      <button
        type="button"
        onClick={handleSubmit(alEnviar)}
        disabled={isSubmitting}
        className="text-sm font-medium text-brand hover:underline disabled:opacity-60"
      >
        {isSubmitting ? 'Guardando…' : 'Guardar'}
      </button>
      {errorEnvio && <p className="mt-1 text-xs text-red-600">{errorEnvio}</p>}
    </>
  )
  const total = (
    <>
      <p className="font-medium text-gray-900">{FORMATO_PESOS.format(totalAPagar)}</p>
      <p className="text-xs text-gray-500">
        Horas {FORMATO_PESOS.format(pagoPorHoras)} + extras {FORMATO_PESOS.format(totalExtras)}
      </p>
    </>
  )

  // En celular la misma fila (mismo formulario) se dibuja como tarjeta.
  if (modo === 'tarjeta') {
    return (
      <div className="rounded-2xl bg-white p-4 text-sm shadow-tarjeta ring-1 ring-gray-200">
        <div className="mb-2 flex items-start justify-between gap-2">
          <div>
            <p className="font-medium text-gray-900">{sueldo.empleado.nombre}</p>
            {sueldo.pagado && (
              <div className="mt-0.5">
                <EtiquetaEstado estado={sueldo.estado} />
              </div>
            )}
          </div>
          <div className="text-right">{total}</div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-gray-700">
            Horas {campoHoras} × {FORMATO_PESOS.format(sueldo.valorHora)}{sueldo.pagado && ' (fijado al pagar)'}
          </label>
          {campoPago}
        </div>
        <div className="mt-3">
          <p className="mb-1 text-xs font-medium text-gray-500">Extras</p>
          {campoExtras}
        </div>
        <div className="mt-3 flex justify-end border-t border-gray-100 pt-2">
          <div className="text-right">{botonGuardar}</div>
        </div>
      </div>
    )
  }

  // Vista compacta: horas, extras, total y pago en una sola fila.
  return (
    <tr>
      <td className="px-3 py-2">
        <p className="font-medium text-gray-900">{sueldo.empleado.nombre}</p>
        {sueldo.pagado && (
              <div className="mt-0.5">
                <EtiquetaEstado estado={sueldo.estado} />
              </div>
            )}
      </td>
      <td className="px-3 py-2">
        {campoHoras}
        <p className="mt-1 text-xs text-gray-500">× {FORMATO_PESOS.format(sueldo.valorHora)} por hora{sueldo.pagado && ' (fijado al pagar)'}</p>
      </td>
      <td className="px-3 py-2">{campoExtras}</td>
      <td className="px-3 py-2 text-right">{total}</td>
      <td className="px-3 py-2">{campoPago}</td>
      <td className="px-3 py-2 text-right">{botonGuardar}</td>
    </tr>
  )
}

// Encabezados, orden y búsqueda de la tabla; cada fila la dibuja FilaSueldo (tiene su propio formulario).
const COLUMNAS_SUELDOS: ColumnaTabla<SueldoConDerivados>[] = [
  {
    id: 'empleado',
    encabezado: 'Empleado',
    celda: (s) => s.empleado.nombre,
    valorOrden: (s) => s.empleado.nombre,
    buscable: (s) => s.empleado.nombre,
  },
  { id: 'horas', encabezado: 'Horas trabajadas', celda: (s) => s.horasTrabajadas, valorOrden: (s) => s.horasTrabajadas },
  { id: 'extras', encabezado: 'Extras', celda: (s) => s.totalExtras, valorOrden: (s) => s.totalExtras },
  { id: 'total', encabezado: 'Total a pagar', celda: (s) => s.totalAPagar, valorOrden: (s) => s.totalAPagar, alineacion: 'derecha' },
  { id: 'pagado', encabezado: 'Pago', celda: (s) => (s.pagado ? 'Sí' : 'No'), valorOrden: (s) => s.pagado },
  { id: 'guardar', encabezado: '', celda: () => null },
]

const MES_ACTUAL = VALORES_MES[new Date().getMonth()]

// Una fila por empleado con sus 12 meses: verde = pagado; se toca un mes para ir a cargarlo.
function AnioPorEmpleado({
  sueldos,
  mesElegido,
  alElegirMes,
}: {
  sueldos: SueldoConDerivados[]
  mesElegido: Mes
  alElegirMes: (mes: Mes) => void
}) {
  const porEmpleado = new Map<string, { nombre: string; meses: Map<Mes, SueldoConDerivados> }>()
  for (const sueldo of sueldos) {
    const fila = porEmpleado.get(sueldo.empleadoId) ?? { nombre: sueldo.empleado.nombre, meses: new Map() }
    fila.meses.set(sueldo.mes, sueldo)
    porEmpleado.set(sueldo.empleadoId, fila)
  }
  const empleados = [...porEmpleado.entries()].sort(([, a], [, b]) => a.nombre.localeCompare(b.nombre, 'es'))

  return (
    <section className="rounded-2xl bg-white p-5 shadow-tarjeta ring-1 ring-gray-200 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl font-bold tracking-wide text-marino-900 uppercase">Año completo</h2>
        <div className="flex items-center gap-4 text-xs text-gray-500">
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Pagado
          </span>
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="h-2.5 w-2.5 rounded-sm bg-gray-200" /> Pendiente
          </span>
        </div>
      </div>
      <ul className="divide-y divide-gray-100">
        {empleados.map(([empleadoId, { nombre, meses }]) => {
          const pagados = [...meses.values()].filter((s) => s.pagado).length
          return (
            <li key={empleadoId} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 lg:flex-row lg:items-center lg:gap-4">
              <div className="lg:w-44 lg:shrink-0">
                <p className="font-medium text-gray-900">{nombre}</p>
                <p className="text-xs text-gray-500">
                  {pagados} de {meses.size} meses pagados
                </p>
              </div>
              <div className="grid flex-1 grid-cols-6 gap-1.5 sm:grid-cols-12">
                {VALORES_MES.map((mes) => {
                  const sueldo = meses.get(mes)
                  const elegido = mes === mesElegido
                  return (
                    <button
                      key={mes}
                      type="button"
                      disabled={!sueldo}
                      onClick={() => alElegirMes(mes)}
                      title={
                        sueldo
                          ? `${mes}: ${FORMATO_PESOS.format(sueldo.totalAPagar)} · ${sueldo.pagado ? 'Pagado' : 'Pendiente'}`
                          : `${mes}: sin sueldo`
                      }
                      className={`rounded-md py-1.5 text-center text-xs font-medium transition-colors disabled:opacity-40 ${
                        sueldo?.pagado
                          ? 'bg-emerald-500 text-white hover:bg-emerald-600'
                          : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      } ${elegido ? 'ring-2 ring-brand ring-offset-1' : ''}`}
                    >
                      {mes.slice(0, 3)}
                    </button>
                  )
                })}
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export function SueldosPage() {
  const { sueldos, cargando, error, actualizarSueldo } = useSueldos()
  const [mes, setMes] = useState<Mes>(MES_ACTUAL)

  const sueldosDelMes = sueldos
    .filter((s) => s.mes === mes)
    .sort((a, b) => a.empleado.nombre.localeCompare(b.empleado.nombre, 'es'))
  const totalMes = sueldosDelMes.reduce((total, s) => total + s.totalAPagar, 0)
  const pagadoMes = sueldosDelMes.filter((s) => s.pagado).reduce((total, s) => total + s.totalAPagar, 0)
  const anio = sueldos[0]?.anio

  function irAlMes(nuevo: Mes) {
    setMes(nuevo)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <>
      <PageHeader
        titulo="Sueldos"
        descripcion="Elegí el mes, cargá las horas trabajadas y los extras (por ejemplo cuando ayuda con algo ajeno) y marcá el pago de cada empleado. Los 12 meses se generan solos al dar de alta un empleado."
      />

      <SelectorMes mes={mes} alCambiar={setMes} anio={anio} />

      {cargando && sueldos.length === 0 && <Cargando />}
      {error && <MensajeError mensaje={error} />}

      {!cargando && !error && sueldos.length === 0 && (
        <div className="flex flex-col gap-6">
          <EstadoVacio icono="badge" mensaje="No hay sueldos para mostrar. Se generan automáticamente al dar de alta un empleado." />
          <EfectivoRecibido mes={mes} />
        </div>
      )}

      {sueldos.length > 0 && (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
            <TarjetaIndicador className="col-span-2 sm:col-span-1" titulo={`A pagar en ${mes}`} valor={FORMATO_PESOS.format(totalMes)} icono="payments" />
            <TarjetaIndicador
              titulo="Pagado"
              valor={FORMATO_PESOS.format(pagadoMes)}
              icono="task_alt"
              detalle={`${sueldosDelMes.filter((s) => s.pagado).length} de ${sueldosDelMes.length} empleados`}
            />
            <TarjetaIndicador
              titulo="Pendiente"
              valor={FORMATO_PESOS.format(totalMes - pagadoMes)}
              icono="schedule"
              colorValor={totalMes - pagadoMes > 0 ? 'text-amber-600' : undefined}
            />
          </div>

          {/* key: al cambiar de mes se arman de nuevo los formularios de cada fila. */}
          <Tabla
            key={mes}
            simple
            filas={sueldosDelMes}
            columnas={COLUMNAS_SUELDOS}
            claveFila={(sueldo) => sueldo.id}
            textoVacio={`No hay sueldos en ${mes}.`}
            renderFila={(sueldo) => <FilaSueldo sueldo={sueldo} alGuardar={actualizarSueldo} modo="fila" />}
            renderTarjeta={(sueldo) => <FilaSueldo sueldo={sueldo} alGuardar={actualizarSueldo} modo="tarjeta" />}
          />

          <EfectivoRecibido mes={mes} />

          <AnioPorEmpleado sueldos={sueldos} mesElegido={mes} alElegirMes={irAlMes} />
        </div>
      )}
    </>
  )
}
