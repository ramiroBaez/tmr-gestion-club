import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { CampoRecibidoPor } from '../components/elements/CampoRecibidoPor'
import { EtiquetaEstado } from '../components/elements/EtiquetaEstado'
import { CLASE_CAMPO_FILTRO, Filtro } from '../components/elements/Filtro'
import { FiltroSegmentado } from '../components/elements/FiltroSegmentado'
import { PageHeader } from '../components/elements/PageHeader'
import { Tabla } from '../components/elements/Tabla'
import type { ColumnaTabla } from '../components/elements/Tabla'
import { VALORES_ESTADO_PAGO_CUOTA, type EstadoPagoCuota } from '../constants/estadoPagoCuota.constants'
import { FORMAS_PAGO_CUOTA } from '../constants/formaPagoCuota.constants'
import { ElegirFormaPago } from '../components/elements/ElegirFormaPago'
import { FORMATO_PESOS, fechaDeHoyIso, vacioAIndefinido } from '../constants/formato.constants'
import { VALORES_MEDIO_DE_PAGO } from '../constants/medioDePago.constants'
import { VALORES_MES, type Mes } from '../constants/mes.constants'
import { ErrorApi } from '../hooks/apiCliente'
import { usePagosCuota } from '../hooks/usePagosCuota'
import type { PagoCuotaConAlumno } from '../types/pagoCuota'
import { aPayloadPagoCuota, pagoCuotaActualizarSchema, type PagoCuotaActualizarInput } from '../types/schemas/pagoCuota.schema'
import { Cargando, MensajeError } from '../components/elements/EstadoCarga'

function valoresDeFila(cuota: PagoCuotaConAlumno): PagoCuotaActualizarInput {
  return {
    pago: cuota.pago,
    fechaPago: cuota.fechaPago ?? '',
    medioDePago: cuota.medioDePago ?? undefined,
    recibidoPor: cuota.recibidoPor ?? undefined,
    formaPago: cuota.clasesPagadas ? FORMAS_PAGO_CUOTA.CLASES : FORMAS_PAGO_CUOTA.MES,
    clasesPagadas: cuota.clasesPagadas,
    noVino: cuota.noVino,
  }
}

interface FilaCuotaProps {
  cuota: PagoCuotaConAlumno
  alGuardar: (id: string, datos: PagoCuotaActualizarInput) => Promise<PagoCuotaConAlumno>
  modo: 'fila' | 'tarjeta'
}

function FilaCuota({ cuota, alGuardar, modo }: FilaCuotaProps) {
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    getValues,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<PagoCuotaActualizarInput>({
    resolver: zodResolver(pagoCuotaActualizarSchema),
    defaultValues: valoresDeFila(cuota),
  })

  const pago = watch('pago')
  const formaPago = watch('formaPago')
  const clasesPagadas = watch('clasesPagadas')
  const registroPago = register('pago')

  async function alEnviar(datos: PagoCuotaActualizarInput) {
    setErrorEnvio(null)
    try {
      const actualizada = await alGuardar(cuota.id, aPayloadPagoCuota(datos) as PagoCuotaActualizarInput)
      reset(valoresDeFila(actualizada))
    } catch (error) {
      setErrorEnvio(error instanceof ErrorApi ? error.message : 'No se pudo guardar')
    }
  }

  // Alumno exento: no hay cuota para cobrar, no se puede marcar "Pagó".
  const exento = cuota.estado === 'Exento'
  const etiquetaTarifa = cuota.tipoCuota === 'Becada' ? 'Becada' : exento ? 'Exenta' : null
  const checkPago = (
    <input
      type="checkbox"
      aria-label="Pagó"
      disabled={exento && !cuota.pago}
      className="h-4 w-4 rounded border-gray-300 disabled:opacity-40"
      {...registroPago}
      onChange={(evento) => {
        registroPago.onChange(evento)
        // Como en el Excel: al tildar "Pagó" la fecha se completa sola con hoy.
        if (evento.target.checked && !getValues('fechaPago')) setValue('fechaPago', fechaDeHoyIso(), { shouldDirty: true })
      }}
    />
  )
  const campoFecha = pago ? (
    <input
      type="date"
      aria-label="Fecha de pago"
      className="rounded-lg border border-gray-300 bg-white shadow-xs px-2 py-1 text-sm"
      {...register('fechaPago')}
    />
  ) : (
    <span className="text-gray-400">—</span>
  )
  // ¿Pagó el mes entero o por clases? Se pregunta al tildar "Pagó".
  const campoForma = (
    <ElegirFormaPago
      compacto
      registroForma={register('formaPago')}
      registroClases={register('clasesPagadas', { setValueAs: (valor) => (valor === '' || valor == null ? undefined : Number(valor)) })}
      forma={formaPago}
      clases={clasesPagadas}
      precioClase={cuota.precioClase}
      montoMes={cuota.clasesPagadas ? undefined : cuota.cuota}
      error={errors.clasesPagadas?.message}
    />
  )
  const campoMedio = (
    <>
      {pago ? (
        <select
          aria-label="Medio de pago"
          className="rounded-lg border border-gray-300 bg-white shadow-xs px-2 py-1 text-sm"
          {...register('medioDePago', { setValueAs: vacioAIndefinido })}
        >
          <option value="">Elegir…</option>
          {VALORES_MEDIO_DE_PAGO.map((medio) => (
            <option key={medio} value={medio}>
              {medio}
            </option>
          ))}
        </select>
      ) : (
        <span className="text-gray-400">—</span>
      )}
      {pago && <CampoRecibidoPor compacto medio={watch('medioDePago')} registro={register('recibidoPor', { setValueAs: vacioAIndefinido })} />}
      {errors.medioDePago && <p className="mt-1 text-xs text-red-600">{errors.medioDePago.message}</p>}
    </>
  )
  const checkNoVino = (
    <input type="checkbox" aria-label="No vino" className="h-4 w-4 rounded border-gray-300" {...register('noVino')} />
  )
  const botonGuardar = (
    <>
      <button
        type="button"
        onClick={handleSubmit(alEnviar)}
        disabled={isSubmitting || !isDirty}
        className="text-sm font-medium text-brand hover:underline disabled:text-gray-300 disabled:no-underline"
      >
        {isSubmitting ? 'Guardando…' : 'Guardar'}
      </button>
      {errorEnvio && <p className="mt-1 text-xs text-red-600">{errorEnvio}</p>}
    </>
  )
  const claseInactivo = cuota.estado === 'Inactivo' ? 'bg-gray-50 text-gray-400' : undefined

  // En celular la misma fila (mismo formulario) se dibuja como tarjeta.
  if (modo === 'tarjeta') {
    return (
      <div className={`rounded-2xl bg-white p-4 text-sm shadow-tarjeta ring-1 ring-gray-200 ${claseInactivo ?? ''}`}>
        <div className="mb-2 flex items-start justify-between gap-2">
          <div>
            <p className="font-medium text-gray-900">{cuota.alumno.nombreCompleto}</p>
            <p className="text-xs text-gray-500">
              {cuota.mes} · {FORMATO_PESOS.format(cuota.cuota)}
              {cuota.clasesPagadas ? ` · ${cuota.clasesPagadas} clases` : ''}
              {etiquetaTarifa && ` · ${etiquetaTarifa}`}
            </p>
          </div>
          <EtiquetaEstado estado={cuota.estado} />
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <label className="flex items-center gap-2 text-gray-700">
            {checkPago} Pagó
          </label>
          <label className="flex items-center gap-2 text-gray-700">
            {checkNoVino} No vino
          </label>
        </div>
        {pago && (
          <div className="mt-2 flex flex-wrap items-start gap-2">
            {campoForma}
            {campoFecha}
            <div>{campoMedio}</div>
          </div>
        )}
        <div className="mt-3 flex items-center justify-between border-t border-gray-100 pt-2">
          <span className="text-xs text-gray-500">
            Cobrado {FORMATO_PESOS.format(cuota.cobrado)} · Activo ese mes: {cuota.activoEseMes ? 'Sí' : 'No'}
          </span>
          <div className="text-right">{botonGuardar}</div>
        </div>
      </div>
    )
  }

  // Vista compacta: los 11 datos de la hoja Pagos agrupados en 6 columnas para que entren sin desplazarse.
  return (
    <tr className={claseInactivo}>
      <td className="px-3 py-2">
        <p className="font-medium text-gray-900">{cuota.alumno.nombreCompleto}</p>
        {etiquetaTarifa && <p className="text-xs text-gray-500">{etiquetaTarifa}</p>}
      </td>
      <td className="px-3 py-2">
        <p className="text-gray-700">{cuota.mes}</p>
        <p className="text-xs text-gray-500">
          {FORMATO_PESOS.format(cuota.cuota)}
          {cuota.clasesPagadas ? ` · ${cuota.clasesPagadas} clases` : ''}
        </p>
      </td>
      <td className="pl-3 pr-1 py-2">
        <div className="flex flex-col items-start gap-1 xl:flex-row xl:items-center xl:gap-2">
          <label className="flex items-center gap-2 text-gray-700">
            {checkPago} Pagó
          </label>
          {pago && campoForma}
          {pago && campoFecha}
          {pago && <div>{campoMedio}</div>}
        </div>
      </td>
      <td className="pl-3 pr-1 py-2">
        <EtiquetaEstado estado={cuota.estado} />
        <p className="mt-0.5 text-xs text-gray-500">
          Cobrado {FORMATO_PESOS.format(cuota.cobrado)}
          {!cuota.activoEseMes && cuota.estado !== 'Inactivo' && ' · No activo ese mes'}
        </p>
      </td>
      <td className="px-1 py-2 text-center">{checkNoVino}</td>
      <td className="pl-1 pr-3 py-2 text-right">{botonGuardar}</td>
    </tr>
  )
}

// Encabezados, orden y búsqueda de la tabla; cada fila la dibuja FilaCuota (tiene su propio formulario).
const COLUMNAS_CUOTAS: ColumnaTabla<PagoCuotaConAlumno>[] = [
  {
    id: 'alumno',
    encabezado: 'Alumno',
    celda: (c) => c.alumno.nombreCompleto,
    valorOrden: (c) => c.alumno.nombreCompleto,
    buscable: (c) => c.alumno.nombreCompleto,
  },
  { id: 'mes', encabezado: 'Mes y cuota', celda: (c) => c.mes, valorOrden: (c) => VALORES_MES.indexOf(c.mes) },
  { id: 'pago', encabezado: 'Pago', celda: (c) => (c.pago ? 'Sí' : 'No'), valorOrden: (c) => c.pago },
  { id: 'estado', encabezado: 'Estado', celda: (c) => c.estado, valorOrden: (c) => c.estado },
  { id: 'noVino', encabezado: 'No vino', celda: (c) => (c.noVino ? 'Sí' : 'No'), valorOrden: (c) => c.noVino, alineacion: 'centro' },
  { id: 'guardar', encabezado: '', celda: () => null },
]

// "Por vencer" e "Inactivo" no sirven como filtro (decisión del usuario): lo inactivo se filtra con "Activo ese mes".
const ESTADOS_SIN_FILTRO: EstadoPagoCuota[] = ['Por vencer', 'Inactivo']

export function PagosPage() {
  const [anioElegido, setAnioElegido] = useState<number | null>(null)
  const [textoAnio, setTextoAnio] = useState('')
  const { anio, cuotas, cargando, error, actualizarCuota } = usePagosCuota(anioElegido)
  const [filtroMes, setFiltroMes] = useState<Mes | 'TODOS'>(VALORES_MES[new Date().getMonth()])
  const [filtroEstado, setFiltroEstado] = useState<EstadoPagoCuota | 'TODOS'>('TODOS')
  const [filtroActivo, setFiltroActivo] = useState<'TODOS' | 'SI' | 'NO'>('SI') // los inactivos ese mes, ocultos por defecto

  // El alumno se busca desde el buscador de la tabla.
  const cuotasFiltradas = cuotas.filter(
    (c) =>
      (filtroMes === 'TODOS' || c.mes === filtroMes) &&
      (filtroEstado === 'TODOS' || c.estado === filtroEstado) &&
      (filtroActivo === 'TODOS' || c.activoEseMes === (filtroActivo === 'SI')),
  )

  return (
    <>
      <PageHeader
        titulo="Cuotas"
        descripcion="Las 12 cuotas de cada alumno se generan solas. Tildá 'Pagó' y elegí el medio de pago; la fecha se completa con hoy y la podés corregir."
      />

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Filtro etiqueta="Año" id="filtroAnio">
          <input
            id="filtroAnio"
            type="number"
            className={`${CLASE_CAMPO_FILTRO} w-24`}
            value={textoAnio || (anio ?? '')}
            onChange={(evento) => {
              setTextoAnio(evento.target.value)
              const valor = Number(evento.target.value)
              if (Number.isInteger(valor) && valor >= 2000 && valor <= 2100) setAnioElegido(valor)
            }}
          />
        </Filtro>
        <Filtro etiqueta="Mes" id="filtroMes">
          <select
            id="filtroMes"
            className={CLASE_CAMPO_FILTRO}
            value={filtroMes}
            onChange={(evento) => setFiltroMes(evento.target.value as Mes | 'TODOS')}
          >
            <option value="TODOS">Todos los meses</option>
            {VALORES_MES.map((mes) => (
              <option key={mes} value={mes}>
                {mes}
              </option>
            ))}
          </select>
        </Filtro>
        <Filtro etiqueta="Estado" id="filtroEstado">
          <select
            id="filtroEstado"
            className={CLASE_CAMPO_FILTRO}
            value={filtroEstado}
            onChange={(evento) => setFiltroEstado(evento.target.value as EstadoPagoCuota | 'TODOS')}
          >
            <option value="TODOS">Todos</option>
            {VALORES_ESTADO_PAGO_CUOTA.filter((estado) => !ESTADOS_SIN_FILTRO.includes(estado)).map((estado) => (
              <option key={estado} value={estado}>
                {estado}
              </option>
            ))}
          </select>
        </Filtro>
        <Filtro etiqueta="Activo ese mes" id="filtroActivo">
          <FiltroSegmentado
            etiqueta="Activo ese mes"
            valor={filtroActivo}
            alCambiar={setFiltroActivo}
            opciones={[
              { valor: 'SI', etiqueta: 'Activos' },
              { valor: 'NO', etiqueta: 'Inactivos' },
              { valor: 'TODOS', etiqueta: 'Todos' },
            ]}
          />
        </Filtro>
      </div>

      {cargando && <Cargando />}
      {error && <MensajeError mensaje={error} />}

      {!cargando && !error && cuotas.length === 0 && (
        <p className="text-sm text-gray-500">
          No hay cuotas para {anio}. Se generan solas cuando ese año pasa a ser el año activo, en Configuración.
        </p>
      )}
      {!cargando && !error && cuotas.length > 0 && cuotasFiltradas.length === 0 && (
        <p className="text-sm text-gray-500">Ninguna cuota coincide con los filtros.</p>
      )}

      {!cargando && !error && cuotasFiltradas.length > 0 && (
        <Tabla
          filas={cuotasFiltradas}
          columnas={COLUMNAS_CUOTAS}
          claveFila={(cuota) => cuota.id}
          textoVacio="Ninguna cuota coincide con los filtros."
          placeholderBusqueda="Buscar alumno…"
          renderFila={(cuota) => <FilaCuota cuota={cuota} alGuardar={actualizarCuota} modo="fila" />}
          renderTarjeta={(cuota) => <FilaCuota cuota={cuota} alGuardar={actualizarCuota} modo="tarjeta" />}
        />
      )}
    </>
  )
}
