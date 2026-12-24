import { useState } from 'react'
import { TarjetaResumen } from '../components/cards/TarjetaResumen'
import { CLASE_CAMPO_FILTRO, Filtro } from '../components/elements/Filtro'
import { PageHeader } from '../components/elements/PageHeader'
import { TablaAnotados } from '../components/elements/TablaAnotados'
import { ESTADOS_INSCRIPCION } from '../constants/estadoInscripcion.constants'
import { FORMATO_PESOS, formatearFecha } from '../constants/formato.constants'
import { TIPOS_INSCRIPCION_TORNEO } from '../constants/tipoInscripcionTorneo.constants'
import { useInscripciones } from '../hooks/useInscripciones'
import { useTorneos } from '../hooks/useTorneos'
import { Cargando } from '../components/elements/EstadoCarga'

const pesos = (valor: number) => FORMATO_PESOS.format(valor)

// Hoja "Panel" del Excel de torneos: elegí un torneo activo; los cerrados están en "Torneos cerrados".
export function PanelTorneosPage() {
  const { torneos, cargando } = useTorneos()
  const { inscripciones } = useInscripciones()
  const [torneoElegidoId, setTorneoElegidoId] = useState<string | null>(null)

  // Como "ListaTorneosActivos": activos ordenados por fecha (el más próximo primero).
  const activos = torneos.filter((t) => !t.cerrado).sort((a, b) => a.fecha.localeCompare(b.fecha))
  const torneo = activos.find((t) => t.id === torneoElegidoId) ?? activos[0]
  const inscripcionesActivas = inscripciones.filter((i) => i.torneoActivo)

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <PageHeader titulo="Panel de inscripciones" descripcion="Elegí un torneo activo. Los cerrados están en 'Torneos cerrados'." />
        {activos.length > 0 && (
          <Filtro etiqueta="Torneo" id="torneoPanel">
            <select
              id="torneoPanel"
              className={CLASE_CAMPO_FILTRO}
              value={torneo?.id}
              onChange={(evento) => setTorneoElegidoId(evento.target.value)}
            >
              {activos.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nombre} ({formatearFecha(t.fecha)})
                </option>
              ))}
            </select>
          </Filtro>
        )}
      </div>

      {cargando && torneos.length === 0 && <Cargando />}
      {!cargando && activos.length === 0 && <p className="text-sm text-gray-500">No hay torneos activos.</p>}

      {torneo && (
        <div className="flex flex-col gap-6">
          <div className="grid gap-4 md:grid-cols-2">
            <TarjetaResumen
              titulo={torneo.nombre}
              filas={[
                { etiqueta: 'Fecha', valor: formatearFecha(torneo.fecha) },
                { etiqueta: 'Lugar', valor: torneo.lugar },
                {
                  etiqueta: 'Costo',
                  valor:
                    torneo.tipoInscripcion === TIPOS_INSCRIPCION_TORNEO.POR_EDAD
                      ? 'Según edad'
                      : pesos(torneo.costoInscripcion ?? 0),
                },
                { etiqueta: 'Anotados', valor: String(torneo.anotados) },
                { etiqueta: 'Pagaron', valor: String(torneo.pagaron) },
                { etiqueta: 'Recaudado', valor: pesos(torneo.recaudado) },
                { etiqueta: 'Por cobrar', valor: pesos(torneo.porCobrar), destacada: true },
              ]}
            />
            <TarjetaResumen
              titulo="Resumen torneos activos"
              filas={[
                { etiqueta: 'Torneos activos', valor: String(activos.length) },
                { etiqueta: 'Inscripciones', valor: String(inscripcionesActivas.length) },
                {
                  etiqueta: 'Pagos completos',
                  valor: String(inscripcionesActivas.filter((i) => i.estado === ESTADOS_INSCRIPCION.PAGADO).length),
                },
                { etiqueta: 'Recaudado', valor: pesos(inscripcionesActivas.reduce((t, i) => t + i.pagado, 0)) },
                { etiqueta: 'Por cobrar', valor: pesos(inscripcionesActivas.reduce((t, i) => t + i.saldo, 0)), destacada: true },
              ]}
            />
          </div>

          <section>
            <h2 className="mb-3 font-display text-xl font-bold tracking-wide text-marino-900 uppercase">Alumnos anotados</h2>
            <TablaAnotados
              inscripciones={inscripciones.filter((i) => i.torneoId === torneo.id)}
              textoVacio="Todavía no hay alumnos anotados."
            />
          </section>
        </div>
      )}
    </>
  )
}
