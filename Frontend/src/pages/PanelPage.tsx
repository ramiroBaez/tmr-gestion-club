import { useState } from 'react'
import { AccesoDirecto } from '../components/cards/AccesoDirecto'
import { TarjetaIndicador } from '../components/cards/TarjetaIndicador'
import { TarjetaResumen } from '../components/cards/TarjetaResumen'
import { CLASE_CAMPO_FILTRO, Filtro } from '../components/elements/Filtro'
import { PageHeader } from '../components/elements/PageHeader'
import { TablaDeudores } from '../components/elements/TablaDeudores'
import { FORMATO_PESOS } from '../constants/formato.constants'
import { VALORES_MES, type Mes } from '../constants/mes.constants'
import { esRolDeGestion } from '../constants/rolUsuario.constants'
import { useAuth } from '../hooks/useAuth'
import { useConsulta } from '../hooks/useConsulta'
import type { PanelDelMes, RespuestaCobrar } from '../types/panel'
import { Cargando, MensajeError } from '../components/elements/EstadoCarga'

const pesos = (valor: number) => FORMATO_PESOS.format(valor)

function PanelGestion({ mes }: { mes: Mes }) {
  const { datos: panel, cargando, error } = useConsulta<PanelDelMes>(
    `/api/resumenes/panel?mes=${mes}`,
    'No se pudo cargar el panel',
  )

  if (cargando && !panel) return <Cargando />
  if (error) return <MensajeError mensaje={error} />
  if (!panel) return null

  const proporcion = (parte: number, total: number) => (total > 0 ? parte / total : 0)
  const progresoCobro = proporcion(panel.alumnos.pagaron, panel.alumnos.activos)

  // Como el formato condicional del Excel: ganancia positiva en verde, negativa en rojo.
  const colorGanancia = panel.ganancia > 0 ? 'text-acento' : panel.ganancia < 0 ? 'text-red-300' : 'text-white'

  return (
    <div className="flex flex-col gap-6">
      {/* Números principales del mes; el detalle de cada uno está en las tarjetas de abajo. */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <TarjetaIndicador
          className="col-span-2 sm:col-span-1"
          titulo="Ganancia del mes"
          valor={pesos(panel.ganancia)}
          icono="savings"
          colorValor={colorGanancia}
          detalle="Ingresos − egresos"
          destacada
        />
        <TarjetaIndicador
          titulo="Ingresos"
          valor={pesos(panel.ingresos.total)}
          icono="trending_up"
          tono="verde"
          detalle="Cuotas y clases cobradas"
        />
        <TarjetaIndicador
          titulo="Egresos"
          valor={pesos(panel.egresos.total)}
          icono="trending_down"
          tono="ambar"
          detalle="Gastos y sueldos pagados"
        />
        <TarjetaIndicador
          className="col-span-2 sm:col-span-1"
          titulo="Por cobrar"
          valor={pesos(panel.alumnos.totalPorCobrar)}
          icono="pending_actions"
          tono="rojo"
          colorValor={panel.alumnos.totalPorCobrar > 0 ? 'text-red-600' : undefined}
          progreso={progresoCobro}
          detalle={`${panel.alumnos.pagaron} de ${panel.alumnos.activos} pagaron · ${panel.alumnos.deben} deben la cuota`}
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <TarjetaResumen
          titulo="Ingresos"
          icono="payments"
          filas={[
            { etiqueta: 'Efectivo', valor: pesos(panel.ingresos.efectivo), proporcion: proporcion(panel.ingresos.efectivo, panel.ingresos.total) },
            {
              etiqueta: 'Transferencia',
              valor: pesos(panel.ingresos.transferencia),
              proporcion: proporcion(panel.ingresos.transferencia, panel.ingresos.total),
            },
            { etiqueta: 'Total ingresos', valor: pesos(panel.ingresos.total), destacada: true },
          ]}
        />
        <TarjetaResumen
          titulo="Egresos"
          icono="receipt_long"
          filas={[
            { etiqueta: 'Alquiler cancha', valor: pesos(panel.egresos.alquilerCancha), proporcion: proporcion(panel.egresos.alquilerCancha, panel.egresos.total) },
            { etiqueta: 'Otros gastos', valor: pesos(panel.egresos.otrosGastos), proporcion: proporcion(panel.egresos.otrosGastos, panel.egresos.total) },
            { etiqueta: 'Sueldos pagados', valor: pesos(panel.egresos.sueldosPagados), proporcion: proporcion(panel.egresos.sueldosPagados, panel.egresos.total) },
            { etiqueta: 'Total egresos', valor: pesos(panel.egresos.total), destacada: true },
          ]}
        />
        <TarjetaResumen
          titulo="Alumnos y pendientes"
          icono="groups"
          filas={[
            { etiqueta: 'Alumnos con cuota', valor: String(panel.alumnos.activos) },
            ...(panel.alumnos.exentos > 0 ? [{ etiqueta: 'Alumnos exentos', valor: String(panel.alumnos.exentos) }] : []),
            { etiqueta: 'Pagaron la cuota', valor: String(panel.alumnos.pagaron) },
            { etiqueta: 'Deben la cuota', valor: String(panel.alumnos.deben) },
            { etiqueta: 'Total por cobrar (cuotas + clases)', valor: pesos(panel.alumnos.totalPorCobrar) },
            { etiqueta: 'Sueldos pendientes de pago', valor: pesos(panel.alumnos.sueldosPendientes) },
          ]}
        />
      </div>

      <section>
        <h2 className="mb-3 flex items-center gap-2 font-display text-xl font-bold tracking-wide text-marino-900 uppercase">
          <span aria-hidden className="material-symbols-outlined text-red-500">notifications_active</span>
          ¿Quién me debe este mes?
        </h2>
        <TablaDeudores deudores={panel.deudores} mes={mes} />
      </section>
    </div>
  )
}

// Decisión del usuario: el Ayudante ve solo quién debe, sin ingresos/egresos.
function PanelAyudante({ mes }: { mes: Mes }) {
  const { datos, cargando, error } = useConsulta<RespuestaCobrar>(
    `/api/resumenes/cobrar?mes=${mes}`,
    'No se pudo cargar quién debe',
  )

  if (cargando && !datos) return <Cargando />
  if (error) return <MensajeError mensaje={error} />
  if (!datos) return null

  return (
    <section>
      <h2 className="mb-3 flex items-center gap-2 font-display text-xl font-bold tracking-wide text-marino-900 uppercase">
          <span aria-hidden className="material-symbols-outlined text-red-500">notifications_active</span>
          ¿Quién me debe este mes?
        </h2>
      <TablaDeudores deudores={datos.deudores} mes={mes} />
    </section>
  )
}

export function PanelPage() {
  const { usuario } = useAuth()
  const [mes, setMes] = useState<Mes>(VALORES_MES[new Date().getMonth()])
  const esGestion = esRolDeGestion(usuario?.rol)

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <PageHeader
          titulo="Panel del mes"
          descripcion={esGestion ? 'Ingresos, egresos, ganancia y quién te debe en el mes elegido.' : 'Quién debe en el mes elegido.'}
        />
        <Filtro etiqueta="Mes" id="mesPanel">
          <select
            id="mesPanel"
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
      <AccesoDirecto sitio="club" />
      {esGestion ? <PanelGestion mes={mes} /> : <PanelAyudante mes={mes} />}
    </>
  )
}
