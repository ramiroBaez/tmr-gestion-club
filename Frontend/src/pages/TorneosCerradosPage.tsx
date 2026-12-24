import { useState } from 'react'
import { TarjetaResumen } from '../components/cards/TarjetaResumen'
import { CLASE_CAMPO_FILTRO, Filtro } from '../components/elements/Filtro'
import { PageHeader } from '../components/elements/PageHeader'
import { Tabla, type ColumnaTabla } from '../components/elements/Tabla'
import type { TorneoConResumen } from '../types/torneo'
import { TablaAnotados } from '../components/elements/TablaAnotados'
import { FORMATO_PESOS, formatearFecha } from '../constants/formato.constants'
import { TIPOS_INSCRIPCION_TORNEO } from '../constants/tipoInscripcionTorneo.constants'
import { useInscripciones } from '../hooks/useInscripciones'
import { useTorneos } from '../hooks/useTorneos'
import { Cargando } from '../components/elements/EstadoCarga'

const pesos = (valor: number) => FORMATO_PESOS.format(valor)

const COLUMNAS_CERRADOS: ColumnaTabla<TorneoConResumen>[] = [
  {
    id: 'torneo',
    encabezado: 'Torneo',
    celda: (t) => (
      <div>
        <p className="font-medium text-gray-900">{t.nombre}</p>
        <p className="text-xs text-gray-500">
          {formatearFecha(t.fecha)} · {t.lugar}
        </p>
      </div>
    ),
    valorOrden: (t) => t.fecha,
    buscable: (t) => `${t.nombre} ${t.lugar}`,
    principalEnTarjeta: true,
  },
  { id: 'anotados', encabezado: 'Anotados', celda: (t) => t.anotados, valorOrden: (t) => t.anotados, alineacion: 'derecha' },
  {
    id: 'recaudado',
    encabezado: 'Recaudado',
    celda: (t) => <span className="font-medium text-gray-900">{pesos(t.recaudado)}</span>,
    valorOrden: (t) => t.recaudado,
    alineacion: 'derecha',
  },
]

// Hoja "Torneos Cerrados": historial. Elegí un torneo cerrado para ver su detalle.
export function TorneosCerradosPage() {
  const { torneos, cargando } = useTorneos()
  const { inscripciones } = useInscripciones()
  const [torneoElegidoId, setTorneoElegidoId] = useState<string | null>(null)

  // Como "ListaTorneosCerrados": el más reciente primero.
  const cerrados = torneos.filter((t) => t.cerrado).sort((a, b) => b.fecha.localeCompare(a.fecha))
  const torneo = cerrados.find((t) => t.id === torneoElegidoId) ?? cerrados[0]

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <PageHeader titulo="Historial de torneos cerrados" descripcion="Elegí un torneo cerrado para ver su detalle." />
        {cerrados.length > 0 && (
          <Filtro etiqueta="Torneo" id="torneoCerrado">
            <select
              id="torneoCerrado"
              className={CLASE_CAMPO_FILTRO}
              value={torneo?.id}
              onChange={(evento) => setTorneoElegidoId(evento.target.value)}
            >
              {cerrados.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nombre} ({formatearFecha(t.fecha)})
                </option>
              ))}
            </select>
          </Filtro>
        )}
      </div>

      {cargando && torneos.length === 0 && <Cargando />}
      {!cargando && cerrados.length === 0 && <p className="text-sm text-gray-500">Todavía no hay torneos cerrados.</p>}

      {torneo && (
        <div className="flex flex-col gap-6">
          <div className="max-w-md">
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
          </div>

          <section>
            <h2 className="mb-3 font-display text-xl font-bold tracking-wide text-marino-900 uppercase">Alumnos que participaron</h2>
            <TablaAnotados inscripciones={inscripciones.filter((i) => i.torneoId === torneo.id)} textoVacio="No hubo inscriptos." />
          </section>

          <section>
            <h2 className="mb-3 font-display text-xl font-bold tracking-wide text-marino-900 uppercase">Todos los torneos cerrados</h2>
            <Tabla
              filas={cerrados}
              columnas={COLUMNAS_CERRADOS}
              claveFila={(t) => t.id}
              textoVacio="No hay torneos cerrados."
              placeholderBusqueda="Buscar torneo o lugar…"
            />
          </section>
        </div>
      )}
    </>
  )
}
