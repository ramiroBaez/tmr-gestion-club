import { useState } from 'react'
import { AvisosTransferencia } from '../components/cards/AvisosTransferencia'
import { TarjetaResumen } from '../components/cards/TarjetaResumen'
import { Avatar } from '../components/elements/Avatar'
import { CLASE_CAMPO_FILTRO, Filtro } from '../components/elements/Filtro'
import { PageHeader } from '../components/elements/PageHeader'
import { TablaDeudores } from '../components/elements/TablaDeudores'
import { RegistrarPagoModal } from '../components/modals/RegistrarPagoModal'
import { FORMATO_PESOS } from '../constants/formato.constants'
import { VALORES_MES, type Mes } from '../constants/mes.constants'
import { esRolDeGestion } from '../constants/rolUsuario.constants'
import { ErrorApi } from '../hooks/apiCliente'
import { useAvisos } from '../hooks/useAvisos'
import { useAuth } from '../hooks/useAuth'
import { useCobros } from '../hooks/useCobros'
import { useConsulta } from '../hooks/useConsulta'
import type { CobroDelDia, Deudor, RespuestaCobrar } from '../types/panel'
import { Cargando, MensajeError } from '../components/elements/EstadoCarga'

const FORMATO_HORA = new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit' })

// Pagos de cuotas registrados hoy desde esta página, con la opción de deshacerlos (decisión del usuario
// 2026-10-15: el Ayudante solo los suyos, el mismo día; el Admin cualquiera).
function PagosDeHoy({
  cobros,
  esGestion,
  alDeshacer,
}: {
  cobros: CobroDelDia[]
  esGestion: boolean
  alDeshacer: (cobro: CobroDelDia) => void
}) {
  if (cobros.length === 0) return null
  const total = cobros.reduce((suma, c) => suma + c.monto, 0)
  return (
    <section className="rounded-2xl bg-white p-4 shadow-tarjeta ring-1 ring-gray-200 sm:p-5">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold tracking-wide text-marino-900 uppercase">
          <span aria-hidden className="material-symbols-outlined text-emerald-600">
            task_alt
          </span>
          {esGestion ? 'Pagos registrados hoy' : 'Pagos que registraste hoy'}
        </h2>
        <p className="text-sm text-gray-500">
          {cobros.length} {cobros.length === 1 ? 'pago' : 'pagos'} ·{' '}
          <span className="font-semibold text-emerald-700 tabular-nums">{FORMATO_PESOS.format(total)}</span>
        </p>
      </div>
      <ul className="divide-y divide-gray-100">
        {cobros.map((cobro) => (
          <li key={cobro.cuotaId} className="flex flex-wrap items-center gap-3 py-2.5">
            <Avatar nombre={cobro.alumno.nombreCompleto} />
            <div className="min-w-0 flex-1">
              <p className="font-medium text-gray-900">{cobro.alumno.nombreCompleto}</p>
              <p className="text-xs text-gray-500">
                Cuota de {cobro.mes} · {cobro.medioDePago}
                {cobro.recibidoPor && ` (recibió ${cobro.recibidoPor})`} · {FORMATO_HORA.format(new Date(cobro.registradoEn))}
                {esGestion && cobro.registradoPor && ` · registró ${cobro.registradoPor}`}
              </p>
            </div>
            <span className="font-semibold text-gray-900 tabular-nums">{FORMATO_PESOS.format(cobro.monto)}</span>
            {cobro.puedeDeshacer && (
              <button
                type="button"
                onClick={() => alDeshacer(cobro)}
                aria-label={`Deshacer el pago de ${cobro.alumno.nombreCompleto}`}
                className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2.5 text-sm font-medium text-gray-500 transition-colors hover:bg-red-50 hover:text-red-700"
              >
                <span aria-hidden className="material-symbols-outlined text-lg!">
                  undo
                </span>
                Deshacer
              </button>
            )}
          </li>
        ))}
      </ul>
      {!esGestion && (
        <p className="mt-2 text-xs text-gray-500">Podés deshacer un pago solo durante el día. Después, pedíselo al Admin.</p>
      )}
    </section>
  )
}

// Hoja "Cobrar": elegí el mes y mirá quién te debe (cuota y, aparte, clases sueltas impagas).
// Desde acá también se registra el pago de la cuota (a veces se le paga directo al Ayudante).
export function CobrarPage() {
  const { avisar, confirmar } = useAvisos()
  const { usuario } = useAuth()
  const esGestion = esRolDeGestion(usuario?.rol)
  const [mes, setMes] = useState<Mes>(VALORES_MES[new Date().getMonth()])
  const { datos, cargando, error, recargar } = useConsulta<RespuestaCobrar>(
    `/api/resumenes/cobrar?mes=${mes}`,
    'No se pudo cargar quién debe',
  )
  const { cobrosDeHoy, registrarPago, deshacerPago } = useCobros()
  const [deudorACobrar, setDeudorACobrar] = useState<Deudor | null>(null)
  const [errorAccion, setErrorAccion] = useState<string | null>(null)

  async function guardarPago(cuotaId: string, datosPago: Parameters<typeof registrarPago>[1]) {
    await registrarPago(cuotaId, datosPago)
    await recargar()
    avisar('Pago registrado')
  }

  async function confirmarDeshacer(cobro: CobroDelDia) {
    if (!(await confirmar({ titulo: 'Deshacer pago', mensaje: `Se deshace el pago de la cuota de ${cobro.mes} de ${cobro.alumno.nombreCompleto}.`, textoConfirmar: 'Deshacer pago' }))) return
    setErrorAccion(null)
    try {
      await deshacerPago(cobro.cuotaId)
      avisar('Pago deshecho')
      await recargar()
    } catch (error) {
      setErrorAccion(error instanceof ErrorApi ? error.message : 'No se pudo deshacer el pago')
    }
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <PageHeader
          titulo="Cobrar"
          descripcion="Elegí el mes y mirá quién te debe. Si te pagan la cuota, tocá 'Registrar pago'. El botón de WhatsApp abre el mensaje armado para que lo revises y lo envíes."
        />
        <Filtro etiqueta="Mes" id="mesCobrar">
          <select
            id="mesCobrar"
            className={CLASE_CAMPO_FILTRO}
            value={mes}
            onChange={(evento) => setMes(evento.target.value as Mes)}
          >
            {VALORES_MES.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </Filtro>
      </div>

      {esGestion && (
        <div className="mb-6 empty:hidden">
          <AvisosTransferencia alCambiar={recargar} />
        </div>
      )}

      {cargando && !datos && <Cargando />}
      {error && <MensajeError mensaje={error} />}
      {errorAccion && <MensajeError mensaje={errorAccion} />}

      {datos && (
        <div className="flex flex-col gap-6">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,24rem)_1fr] lg:items-start">
            <TarjetaResumen
              titulo={`${datos.mes} ${datos.anio}`}
              filas={[
                { etiqueta: 'Alumnos que deben', valor: String(datos.alumnosQueDeben) },
                { etiqueta: 'Total a cobrar', valor: FORMATO_PESOS.format(datos.totalACobrar), destacada: true },
              ]}
            />
            <PagosDeHoy cobros={cobrosDeHoy} esGestion={esGestion} alDeshacer={confirmarDeshacer} />
          </div>
          <TablaDeudores deudores={datos.deudores} mes={datos.mes} conContacto alRegistrarPago={setDeudorACobrar} />
        </div>
      )}

      <RegistrarPagoModal deudor={deudorACobrar} mes={mes} alCerrar={() => setDeudorACobrar(null)} alGuardar={guardarPago} />
    </>
  )
}
