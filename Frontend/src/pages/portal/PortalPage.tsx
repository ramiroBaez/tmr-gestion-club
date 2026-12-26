import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { AccesoDirecto } from '../../components/cards/AccesoDirecto'
import { AvisosDelPortal } from '../../components/cards/AvisosDelPortal'
import { AvisosPorMail } from '../../components/cards/AvisosPorMail'
import { Comprobantes } from '../../components/cards/Comprobantes'
import { MesaDelAnio } from '../../components/cards/MesaDelAnio'
import { TarjetaResumen } from '../../components/cards/TarjetaResumen'
import { AvisoDemo } from '../../components/elements/AvisoDemo'
import { Boton } from '../../components/elements/Boton'
import { BotonCopiar } from '../../components/elements/BotonCopiar'
import { CargandoPagina } from '../../components/elements/CargandoPagina'
import { Cargando, EstadoVacio, MensajeError } from '../../components/elements/EstadoCarga'
import { EtiquetaEstado } from '../../components/elements/EtiquetaEstado'
import { CLASE_CAMPO_FILTRO } from '../../components/elements/Filtro'
import { Marca } from '../../components/layout/Marca'
import { AvisarTransferenciaModal } from '../../components/modals/AvisarTransferenciaModal'
import { CambiarPasswordModal } from '../../components/modals/CambiarPasswordModal'
import { MODO_DEMO } from '../../constants/demo.constants'
import { FORMATO_PESOS, formatearFecha } from '../../constants/formato.constants'
import { TIPOS_VINCULO_PORTAL } from '../../constants/tipoVinculoPortal.constants'
import { ErrorApi, apiFetch } from '../../hooks/apiCliente'
import { useAvisos } from '../../hooks/useAvisos'
import { useConsulta } from '../../hooks/useConsulta'
import { usePortal } from '../../hooks/usePortal'
import type { AvisoDelPortal } from '../../types/avisoTransferencia'
import type { CuentaPortal, DetallePortal } from '../../types/portal'

const pesos = (valor: number) => FORMATO_PESOS.format(valor)
const nombreDePila = (nombreCompleto: string) => nombreCompleto.split(',')[1]?.trim() || nombreCompleto
const ICONO_CONCEPTO = { Cuota: 'payments', Clase: 'school', Torneo: 'trophy' } as const
const CLASE_TITULO = 'font-display text-2xl font-bold tracking-wide text-marino-900'

export function PortalPage() {
  const { cuenta, cargando } = usePortal()
  if (cargando) return <CargandoPagina />
  if (!cuenta) return <Navigate to="/portal/login" replace />
  return <MiCuenta cuenta={cuenta} />
}

function MiCuenta({ cuenta }: { cuenta: CuentaPortal }) {
  const { cerrarSesion, cambiarPassword } = usePortal()
  const [alumnoId, setAlumnoId] = useState(cuenta.alumnos[0]?.id ?? '')
  const [cambiandoPassword, setCambiandoPassword] = useState(false)
  const alumno = cuenta.alumnos.find((a) => a.id === alumnoId)
  const claseAccion = 'flex h-11 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-marino-200 transition-colors hover:bg-white/10 hover:text-white'

  return (
    <div className="min-h-screen bg-gray-50">
      <AvisoDemo />
      <header className="bg-marino-900">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <Marca claro leyenda="Portal de alumnos" />
          <div className="flex items-center">
            {!MODO_DEMO && (
              <button type="button" className={claseAccion} onClick={() => setCambiandoPassword(true)}>
                <span aria-hidden className="material-symbols-outlined">
                  key
                </span>
                <span className="sr-only sm:not-sr-only">Cambiar contraseña</span>
              </button>
            )}
            <button type="button" className={claseAccion} onClick={() => void cerrarSesion()}>
              <span aria-hidden className="material-symbols-outlined">
                logout
              </span>
              <span className="sr-only sm:not-sr-only">Salir</span>
            </button>
          </div>
        </div>
        <div aria-hidden className="h-0.5 bg-linear-to-r from-acento via-brand to-transparent" />
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
        {cuenta.alumnos.length > 1 && (
          <div role="group" aria-label="Elegir alumno" className="mb-5 flex flex-wrap gap-2">
            {cuenta.alumnos.map((a) => (
              <button
                key={a.id}
                type="button"
                aria-pressed={a.id === alumnoId}
                onClick={() => setAlumnoId(a.id)}
                className={`min-h-11 rounded-full px-4 text-sm font-semibold transition-colors ${
                  a.id === alumnoId ? 'bg-marino-800 text-white' : 'bg-white text-gray-700 ring-1 ring-gray-300 ring-inset hover:bg-gray-100'
                }`}
              >
                {nombreDePila(a.nombreCompleto)}
              </button>
            ))}
          </div>
        )}
        {/* La key reinicia el año elegido al pasar de un hijo a otro. */}
        {alumno && <DatosDelAlumno key={alumno.id} alumno={alumno} />}
        {!MODO_DEMO && <AvisosPorMail cuenta={cuenta} />}
        <AccesoDirecto sitio="portal" lugar="pie" />
      </main>

      <CambiarPasswordModal abierto={cambiandoPassword} alCerrar={() => setCambiandoPassword(false)} identificador={cuenta.email} alCambiar={cambiarPassword} />
    </div>
  )
}

function DatosDelAlumno({ alumno }: { alumno: CuentaPortal['alumnos'][number] }) {
  const [anioElegido, setAnioElegido] = useState<number | null>(null)
  const { avisar, confirmar } = useAvisos()
  const [avisandoPago, setAvisandoPago] = useState(false)
  const [errorAccion, setErrorAccion] = useState<string | null>(null)
  const { datos, cargando, error, recargar } = useConsulta<DetallePortal>(
    `/api/portal/alumnos/${alumno.id}${anioElegido ? `?anio=${anioElegido}` : ''}`,
    'No se pudieron cargar los datos. Revisá tu conexión y recargá la página.',
  )
  const nombre = nombreDePila(alumno.nombreCompleto)
  const esPropio = alumno.tipo === TIPOS_VINCULO_PORTAL.ALUMNO
  if (!datos) return cargando ? <Cargando /> : <MensajeError mensaje={error ?? 'No se pudieron cargar los datos'} />

  const { anio, pendientes, totalPendiente, transferencia, pagadoEnElAnio } = datos
  const alDia = pendientes.length === 0
  const porAvisar = pendientes.filter((p) => !p.enRevision)

  async function retirarAviso(aviso: AvisoDelPortal) {
    if (!(await confirmar({ titulo: 'Retirar aviso', mensaje: `El club deja de revisar tu transferencia de ${pesos(aviso.total)}. Si te equivocaste, podés avisar de nuevo.`, textoConfirmar: 'Retirar aviso' }))) return
    setErrorAccion(null)
    try {
      await apiFetch(`/api/portal/avisos/${aviso.id}`, { method: 'DELETE' })
      avisar('Aviso retirado')
    } catch (e) {
      setErrorAccion(e instanceof ErrorApi ? e.message : 'No se pudo retirar el aviso')
    }
    await recargar()
  }
  return (
    <>
      <h1 className="font-display text-4xl leading-tight font-bold tracking-wide text-marino-900">{esPropio ? `Hola, ${nombre}` : alumno.nombreCompleto}</h1>
      {error && <MensajeError mensaje={error} className="mt-4" />}
      {errorAccion && <MensajeError mensaje={errorAccion} className="mt-4" />}

      <section
        aria-label="Lo pendiente"
        className="mt-4 mb-10 grid overflow-hidden rounded-2xl bg-white shadow-tarjeta ring-1 ring-gray-200 lg:grid-cols-[20rem_1fr]"
      >
        <div className="flex flex-col justify-center bg-marino-900 px-5 py-6 text-white sm:px-6">
          {alDia ? (
            <>
              <p className="font-display text-4xl leading-none font-bold text-acento">Todo al día</p>
              <p className="mt-2 text-sm text-marino-200">No hay cuotas, clases ni torneos pendientes.</p>
            </>
          ) : (
            <>
              <p className="text-sm text-marino-200">Pendiente de pago</p>
              <p className="mt-1 font-display text-5xl leading-none font-bold tabular-nums">{pesos(totalPendiente)}</p>
            </>
          )}
        </div>
        <div>
          {!alDia && (
            <ul className="divide-y divide-gray-100 px-5 py-1 sm:px-6">
              {pendientes.map((p) => (
                <li key={p.id} className="flex items-center gap-3 py-3 text-sm">
                  <span aria-hidden className="material-symbols-outlined text-gray-400">
                    {ICONO_CONCEPTO[p.concepto]}
                  </span>
                  <span className="min-w-0 flex-1 font-medium text-gray-900">
                    {p.detalle}
                    {p.enRevision && <span className="block text-xs font-medium text-amber-800">En revisión</span>}
                  </span>
                  <span className="font-semibold text-gray-900 tabular-nums">{pesos(p.monto)}</span>
                </li>
              ))}
            </ul>
          )}
          <AvisosDelPortal avisos={datos.avisos} alRetirar={retirarAviso} />
          {transferencia && <DatosParaTransferir datos={transferencia} />}
          {porAvisar.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-gray-200 px-5 py-4 sm:px-6">
              <Boton onClick={() => setAvisandoPago(true)}>Ya transferí</Boton>
              <p className="min-w-0 flex-1 basis-52 text-sm text-gray-600">Avisale al club con el número de operación o una foto. Cuando lo confirme, figura como pagado.</p>
            </div>
          )}
          {alDia && !transferencia && <p className="px-5 py-6 text-sm text-gray-500 sm:px-6">Cuando haya algo para pagar, lo vas a ver acá.</p>}
        </div>
      </section>

      {avisandoPago && (
        <AvisarTransferenciaModal
          alumnoId={alumno.id}
          pendientes={porAvisar}
          alCerrar={() => setAvisandoPago(false)}
          alAvisar={async () => {
            avisar('Aviso enviado al club')
            await recargar()
          }}
        />
      )}

      <AccesoDirecto sitio="portal" />

      <section aria-labelledby="tituloAnio" className="mb-10">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 id="tituloAnio" className={CLASE_TITULO}>
            Cuotas de {anio}
          </h2>
          {datos.aniosDisponibles.length > 1 && (
            <select aria-label="Año" className={CLASE_CAMPO_FILTRO} value={anio} onChange={(e) => setAnioElegido(Number(e.target.value))}>
              {datos.aniosDisponibles.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          )}
        </div>
        {datos.cuotas.length > 0 ? <MesaDelAnio anio={anio} cuotas={datos.cuotas} /> : <EstadoVacio icono="event_busy" mensaje={`No hay cuotas en ${anio}.`} />}
      </section>

      <div className="grid gap-8 lg:grid-cols-3 lg:items-start">
        <TarjetaResumen
          titulo={`Pagado en ${anio}`}
          filas={[
            { etiqueta: 'Cuotas', valor: pesos(pagadoEnElAnio.cuotas) },
            { etiqueta: 'Clases sueltas', valor: pesos(pagadoEnElAnio.clases) },
            { etiqueta: 'Torneos', valor: pesos(pagadoEnElAnio.torneos) },
            { etiqueta: 'Total', valor: pesos(pagadoEnElAnio.total), destacada: true },
          ]}
        />
        <Movimientos
          titulo={`Clases sueltas de ${anio}`}
          vacio={`Sin clases sueltas en ${anio}.`}
          filas={datos.clases.map((c) => ({ id: c.id, principal: formatearFecha(c.fecha), monto: pesos(c.total), estado: c.estado }))}
        />
        <Movimientos
          titulo={`Torneos de ${anio}`}
          vacio={`Sin torneos en ${anio}.`}
          filas={datos.torneos.map((t) => ({
            id: t.id,
            principal: t.nombre,
            detalle: [formatearFecha(t.fecha), ...t.categorias].join(', '),
            monto: t.saldo > 0 && t.pagado > 0 ? `${pesos(t.pagado)} de ${pesos(t.montoAPagar)}` : pesos(t.montoAPagar),
            estado: t.estado,
          }))}
        />
      </div>

      <Comprobantes recibos={datos.recibos} rutaBase="/api/portal/recibos" className="mt-10" />
    </>
  )
}

function DatosParaTransferir({ datos }: { datos: NonNullable<DetallePortal['transferencia']> }) {
  const filas = [
    { que: 'Alias', valor: datos.alias },
    { que: 'CBU', valor: datos.cbu },
  ].filter((f): f is { que: string; valor: string } => !!f.valor)
  return (
    <div className="border-t border-gray-200 bg-brand-50/60 px-5 py-4 sm:px-6">
      <h2 className="text-sm font-semibold text-marino-900">Para pagar por transferencia</h2>
      <dl className="mt-1">
        {filas.map(({ que, valor }) => (
          <div key={que} className="flex items-center justify-between gap-3 py-1.5">
            <div className="min-w-0">
              <dt className="text-xs text-gray-600">{que}</dt>
              <dd className="font-semibold break-all text-marino-900 select-all">{valor}</dd>
            </div>
            <BotonCopiar texto={valor} que={que} className="shrink-0" />
          </div>
        ))}
      </dl>
      {datos.titular && <p className="mt-1 text-sm text-gray-600">A nombre de {datos.titular}.</p>}
    </div>
  )
}

interface FilaMovimiento {
  id: string
  principal: string
  detalle?: string
  monto: string
  estado: string
}

function Movimientos({ titulo, filas, vacio }: { titulo: string; filas: FilaMovimiento[]; vacio: string }) {
  return (
    <section className="rounded-2xl bg-white p-5 shadow-tarjeta ring-1 ring-gray-200">
      <h2 className="mb-2 font-display text-base font-semibold tracking-wider text-marino-800 uppercase">{titulo}</h2>
      {filas.length === 0 ? (
        <p className="text-sm text-gray-500">{vacio}</p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {filas.map((f) => (
            <li key={f.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
              <div className="min-w-0">
                <p className="font-medium text-gray-900">{f.principal}</p>
                {f.detalle && <p className="text-xs text-gray-500">{f.detalle}</p>}
              </div>
              <div className="shrink-0 text-right">
                <p className="font-medium text-gray-900 tabular-nums">{f.monto}</p>
                <EtiquetaEstado estado={f.estado} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
