import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AccesosPortal } from '../components/cards/AccesosPortal'
import { Comprobantes } from '../components/cards/Comprobantes'
import { MesaDelAnio } from '../components/cards/MesaDelAnio'
import { TarjetaResumen } from '../components/cards/TarjetaResumen'
import { Avatar } from '../components/elements/Avatar'
import { Boton } from '../components/elements/Boton'
import { EnlaceWhatsApp } from '../components/elements/EnlaceWhatsApp'
import { Cargando, EstadoVacio, MensajeError } from '../components/elements/EstadoCarga'
import { EtiquetaEstado } from '../components/elements/EtiquetaEstado'
import { CLASE_CAMPO_FILTRO } from '../components/elements/Filtro'
import { Tabla, type ColumnaTabla } from '../components/elements/Tabla'
import { AlumnoModal } from '../components/modals/AlumnoModal'
import { RegistrarPagoModal } from '../components/modals/RegistrarPagoModal'
import { MODO_DEMO } from '../constants/demo.constants'
import { FORMATO_PESOS, formatearFecha } from '../constants/formato.constants'
import { linkRecordatorioDeudaWhatsApp } from '../constants/whatsapp.constants'
import { useAvisos } from '../hooks/useAvisos'
import { useDetalleAlumno } from '../hooks/useDetalleAlumno'
import type { ClaseDelAlumno, DetalleAlumno, Pendiente, TorneoDelAlumno } from '../types/detalleAlumno'
import type { PagoCuota } from '../types/pagoCuota'

const pesos = (valor: number) => FORMATO_PESOS.format(valor)
const CLASE_TITULO = 'font-display text-xl font-bold tracking-wide text-marino-900'

const COLUMNAS_CLASES: ColumnaTabla<ClaseDelAlumno>[] = [
  { id: 'fecha', encabezado: 'Fecha', celda: (c) => formatearFecha(c.fecha), principalEnTarjeta: true },
  { id: 'estado', encabezado: 'Estado', celda: (c) => <EtiquetaEstado estado={c.estado} /> },
  { id: 'medio', encabezado: 'Medio de pago', celda: (c) => (c.recibidoPor ? `${c.medioDePago} (recibió ${c.recibidoPor})` : (c.medioDePago ?? '—')) },
  { id: 'monto', encabezado: 'Precio', celda: (c) => pesos(c.total), alineacion: 'derecha' },
]

const COLUMNAS_TORNEOS: ColumnaTabla<TorneoDelAlumno>[] = [
  {
    id: 'torneo',
    encabezado: 'Torneo',
    celda: (t) => (
      <div>
        <p className="font-medium text-gray-900">{t.nombre}</p>
        <p className="text-xs font-normal text-gray-500">{[formatearFecha(t.fecha), ...t.categorias].join(', ')}</p>
      </div>
    ),
    principalEnTarjeta: true,
  },
  { id: 'estado', encabezado: 'Estado', celda: (t) => <EtiquetaEstado estado={t.estado} /> },
  { id: 'pagado', encabezado: 'Pagado', celda: (t) => `${pesos(t.pagado)} de ${pesos(t.montoAPagar)}`, alineacion: 'derecha' },
]

// Dónde se cobra lo que no es cuota.
const RUTA_COBRO = { Clase: '/clases', Torneo: '/torneos/inscripciones' } as const
const ICONO_CONCEPTO = { Cuota: 'payments', Clase: 'school', Torneo: 'trophy' } as const

function ListaPendientes({ detalle, alCobrar }: { detalle: DetalleAlumno; alCobrar: (pendiente: Pendiente) => void }) {
  const { alumno, pendientes } = detalle
  const total = alumno.deudaTotal ?? 0
  if (pendientes.length === 0) {
    return <EstadoVacio tono="exito" icono="task_alt" mensaje="No debe nada: cuotas, clases y torneos al día." />
  }
  return (
    <div className="rounded-2xl bg-white shadow-tarjeta ring-1 ring-gray-200">
      <ul className="divide-y divide-gray-100 px-5">
        {pendientes.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
            <span aria-hidden className="material-symbols-outlined text-gray-400">
              {ICONO_CONCEPTO[p.concepto]}
            </span>
            <span className="min-w-0 flex-1 text-sm font-medium text-gray-900">{p.detalle}</span>
            <span className="text-sm font-semibold text-red-700 tabular-nums">{pesos(p.monto)}</span>
            {p.concepto === 'Cuota' ? (
              <button
                type="button"
                onClick={() => alCobrar(p)}
                aria-label={`Registrar el pago: ${p.detalle}`}
                className="min-h-9 rounded-lg px-2.5 text-sm font-semibold text-brand-dark hover:bg-brand-50"
              >
                Cobrar
              </button>
            ) : (
              <Link
                to={RUTA_COBRO[p.concepto]}
                aria-label={`Ir a cobrar: ${p.detalle}`}
                className="inline-flex min-h-9 items-center rounded-lg px-2.5 text-sm font-semibold text-brand-dark hover:bg-brand-50"
              >
                Ir a cobrar
              </Link>
            )}
          </li>
        ))}
      </ul>
      <p className="flex items-baseline justify-between rounded-b-2xl bg-red-50 px-5 py-3 text-red-800">
        <span className="text-sm font-semibold">Total que adeuda</span>
        <span className="font-display text-2xl font-bold tabular-nums">{pesos(total)}</span>
      </p>
    </div>
  )
}

// Ficha del alumno (solo Admin): su año completo, lo que pagó y todo lo que adeuda, de cualquier año.
export function DetalleAlumnoPage() {
  const { id = '' } = useParams()
  const [anioElegido, setAnioElegido] = useState<number | null>(null)
  const { datos: detalle, cargando, error, registrarPago, actualizarAlumno } = useDetalleAlumno(id, anioElegido)
  const { avisar } = useAvisos()
  const [editando, setEditando] = useState(false)
  // Lo que necesita la ventana de cobro; un pendiente de otro año no está entre las cuotas en pantalla.
  const [cobro, setCobro] = useState<{ cuotaId: string; mes: string; monto: number; precioClase: number } | null>(null)

  const volver = (
    <Link to="/alumnos" className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-gray-500 hover:text-brand">
      <span aria-hidden className="material-symbols-outlined text-lg!">
        arrow_back
      </span>
      Alumnos
    </Link>
  )
  if (!detalle) {
    return (
      <>
        {volver}
        {cargando ? <Cargando /> : <MensajeError mensaje={error ?? 'No se pudo cargar la ficha del alumno'} />}
      </>
    )
  }

  const { alumno, anio, cuotas, pagadoEnElAnio } = detalle
  const deuda = alumno.deudaTotal ?? 0
  const linkWhatsApp = linkRecordatorioDeudaWhatsApp(alumno, detalle.pendientes)
  const cobrarCuota = (cuota: PagoCuota) =>
    setCobro({ cuotaId: cuota.id, mes: `${cuota.mes} ${cuota.anio}`, monto: cuota.cuota, precioClase: cuota.precioClase })

  function cobrarPendiente(pendiente: Pendiente) {
    setCobro({
      cuotaId: pendiente.id,
      mes: pendiente.detalle.replace('Cuota de ', ''),
      monto: pendiente.monto,
      precioClase: pendiente.precioClase ?? 0,
    })
  }

  return (
    <>
      {volver}
      <header className="mb-8 flex flex-wrap items-center gap-x-5 gap-y-4">
        <Avatar nombre={alumno.nombreCompleto} grande />
        <div className="min-w-0 flex-1 basis-60">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="font-display text-3xl leading-tight font-bold tracking-wide text-marino-900 sm:text-4xl">{alumno.nombreCompleto}</h1>
            <EtiquetaEstado estado={alumno.activo ? 'Activo' : 'Inactivo'} />
          </div>
          <p className="mt-1 text-sm text-gray-600">
            {alumno.categoriaDivision}. Empezó en {alumno.mesIngreso.toLowerCase()} de {alumno.anioIngreso}.{' '}
            {alumno.telefono ? `Tel. ${alumno.telefono}.` : 'Sin teléfono cargado.'}
            {alumno.grupoFamiliar && ` Grupo ${alumno.grupoFamiliar}.`}
          </p>
          <p className="mt-0.5 text-sm text-gray-600">
            Cuota actual: <span className="font-semibold text-gray-900">{pesos(alumno.cuotaActual ?? 0)}</span>
            {alumno.tipoCuota && alumno.tipoCuota !== 'Normal' ? ` (${alumno.tipoCuota.toLowerCase()})` : alumno.esFamiliar ? ' (con descuento familiar)' : ''}
            {alumno.motivoCuota && `. ${alumno.motivoCuota}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {deuda > 0 && linkWhatsApp && <EnlaceWhatsApp href={linkWhatsApp} />}
          <Boton variante="secundario" icono="edit" onClick={() => setEditando(true)}>
            Editar
          </Boton>
        </div>
      </header>

      {error && <MensajeError mensaje={error} />}

      <section aria-labelledby="tituloAnio" className="mb-10">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 id="tituloAnio" className={CLASE_TITULO}>
            Cuotas de {anio}
          </h2>
          {detalle.aniosDisponibles.length > 1 && (
            <select aria-label="Año" className={CLASE_CAMPO_FILTRO} value={anio} onChange={(e) => setAnioElegido(Number(e.target.value))}>
              {detalle.aniosDisponibles.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          )}
        </div>
        {cuotas.length > 0 ? (
          <MesaDelAnio anio={anio} cuotas={cuotas} alCobrar={cobrarCuota} />
        ) : (
          <EstadoVacio icono="event_busy" mensaje={`No tiene cuotas en ${anio}.`} />
        )}
      </section>

      <div className="mb-10 grid gap-8 lg:grid-cols-[1fr_20rem] lg:items-start">
        <section>
          <h2 className={`${CLASE_TITULO} mb-3`}>Qué adeuda</h2>
          <ListaPendientes detalle={detalle} alCobrar={cobrarPendiente} />
        </section>
        <section>
          <h2 className={`${CLASE_TITULO} mb-3`}>Qué pagó</h2>
          <TarjetaResumen
            titulo={`En ${anio}`}
            filas={[
              { etiqueta: 'Cuotas', valor: pesos(pagadoEnElAnio.cuotas) },
              { etiqueta: 'Clases sueltas', valor: pesos(pagadoEnElAnio.clases) },
              { etiqueta: 'Torneos', valor: pesos(pagadoEnElAnio.torneos) },
              { etiqueta: 'Total', valor: pesos(pagadoEnElAnio.total), destacada: true },
            ]}
          />
        </section>
      </div>

      <div className="grid gap-8 lg:grid-cols-2 lg:items-start">
        <section>
          <h2 className={`${CLASE_TITULO} mb-3`}>Clases sueltas de {anio}</h2>
          <Tabla simple filas={detalle.clases} columnas={COLUMNAS_CLASES} claveFila={(c) => c.id} textoVacio={`No tomó clases sueltas en ${anio}.`} />
        </section>
        <section>
          <h2 className={`${CLASE_TITULO} mb-3`}>Torneos de {anio}</h2>
          <Tabla simple filas={detalle.torneos} columnas={COLUMNAS_TORNEOS} claveFila={(t) => t.id} textoVacio={`No se anotó en torneos en ${anio}.`} />
        </section>
      </div>

      <Comprobantes recibos={detalle.recibos} rutaBase="/api/recibos" className="mt-10" />

      <AccesosPortal alumno={alumno} soloLectura={MODO_DEMO} />

      <AlumnoModal
        abierto={editando}
        alumno={alumno}
        alCerrar={() => setEditando(false)}
        alGuardar={async (datos) => {
          await actualizarAlumno(datos)
          avisar('Alumno guardado')
        }}
      />
      <RegistrarPagoModal
        deudor={cobro && { alumno, debeCuota: cobro.monto, cuotaId: cobro.cuotaId, precioClase: cobro.precioClase, debeClases: 0 }}
        mes={cobro?.mes ?? ''}
        alCerrar={() => setCobro(null)}
        alGuardar={async (cuotaId, datos) => {
          await registrarPago(cuotaId, datos)
          avisar('Pago registrado')
        }}
      />
    </>
  )
}
