import { useState } from 'react'
import { TarjetaResumen } from '../components/cards/TarjetaResumen'
import { Avatar } from '../components/elements/Avatar'
import { EnlaceWhatsApp } from '../components/elements/EnlaceWhatsApp'
import { EtiquetaEstado } from '../components/elements/EtiquetaEstado'
import { FiltroSegmentado } from '../components/elements/FiltroSegmentado'
import { PageHeader } from '../components/elements/PageHeader'
import { Tabla, type ColumnaTabla } from '../components/elements/Tabla'
import type { InscripcionConRelaciones } from '../types/inscripcion'
import { ESTADOS_INSCRIPCION } from '../constants/estadoInscripcion.constants'
import { ESTADOS_TORNEO } from '../constants/estadoTorneo.constants'
import { FORMATO_PESOS } from '../constants/formato.constants'
import { linkRecordatorioTorneoWhatsApp } from '../constants/whatsapp.constants'
import { useInscripciones } from '../hooks/useInscripciones'
import { Cargando, EstadoVacio, MensajeError } from '../components/elements/EstadoCarga'

type FiltroTorneo = 'TODOS' | 'ACTIVOS' | 'CERRADOS'

const MENSAJE_SIN_DEUDA: Record<FiltroTorneo, string> = {
  TODOS: 'Nadie debe nada. ¡Todo al día!',
  ACTIVOS: 'Nadie debe nada en torneos activos.',
  CERRADOS: 'Nadie debe nada en torneos cerrados.',
}

// Hoja "Cobrar" del Excel de torneos: quiénes deben. Se actualiza sola.
// Decisión del usuario (2026-10-14): a diferencia del Excel (solo torneos activos), también suma la deuda
// de los torneos cerrados, para que no parezca que no hay deuda cuando sí la hay.
export function CobrarTorneosPage() {
  const { inscripciones, cargando, error } = useInscripciones()
  const [filtro, setFiltro] = useState<FiltroTorneo>('TODOS')

  const conDeuda = inscripciones
    .filter((i) => i.saldo > 0)
    .sort((a, b) => a.alumno.nombreCompleto.localeCompare(b.alumno.nombreCompleto, 'es'))
  const deudaActivos = conDeuda.filter((i) => i.torneoActivo)
  const deudaCerrados = conDeuda.filter((i) => !i.torneoActivo)
  const deudas = filtro === 'ACTIVOS' ? deudaActivos : filtro === 'CERRADOS' ? deudaCerrados : conDeuda

  const sumarSaldos = (lista: InscripcionConRelaciones[]) => lista.reduce((total, i) => total + i.saldo, 0)
  const deudasPendientes = inscripciones.filter((i) => i.estado !== ESTADOS_INSCRIPCION.PAGADO).length

  const columnas: ColumnaTabla<InscripcionConRelaciones>[] = [
    {
      id: 'alumno',
      encabezado: 'Alumno',
      celda: (i) => (
        <div className="flex items-center gap-3">
          <Avatar nombre={i.alumno.nombreCompleto} />
          <div className="min-w-0">
            <p className="font-medium text-gray-900">{i.alumno.nombreCompleto}</p>
            <p className="text-xs text-gray-500">{i.alumno.telefono || 'Sin teléfono'}</p>
          </div>
        </div>
      ),
      valorOrden: (i) => i.alumno.nombreCompleto,
      buscable: (i) => `${i.alumno.nombreCompleto} ${i.alumno.telefono ?? ''}`,
      principalEnTarjeta: true,
    },
    {
      id: 'torneo',
      encabezado: 'Torneo',
      celda: (i) => (
        <div className="flex flex-wrap items-center justify-end gap-x-2 gap-y-1 lg:justify-start">
          <span className="text-gray-700">{i.torneo.nombre}</span>
          {!i.torneoActivo && <EtiquetaEstado estado={ESTADOS_TORNEO.CERRADO} />}
        </div>
      ),
      valorOrden: (i) => i.torneo.nombre,
      buscable: (i) => i.torneo.nombre,
    },
    {
      id: 'debe',
      encabezado: 'Debe',
      celda: (i) => <span className="font-semibold text-red-700">{FORMATO_PESOS.format(i.saldo)}</span>,
      valorOrden: (i) => i.saldo,
      alineacion: 'derecha',
    },
    {
      id: 'whatsapp',
      encabezado: '',
      pieDeTarjeta: true,
      alineacion: 'derecha',
      celda: (i) => {
        const link = linkRecordatorioTorneoWhatsApp(i.alumno, i.torneo.nombre, i.saldo)
        return link ? <EnlaceWhatsApp href={link} /> : null
      },
    },
  ]

  return (
    <>
      <PageHeader
        titulo="A cobrar"
        descripcion="Quiénes deben inscripciones, en torneos activos y cerrados. El botón de WhatsApp abre el mensaje armado para que lo revises y lo envíes."
      />

      {cargando && inscripciones.length === 0 && <Cargando />}
      {error && <MensajeError mensaje={error} />}

      {!cargando && !error && (
        <div className="flex flex-col gap-6">
          <div className="max-w-sm">
            <TarjetaResumen
              titulo="Deuda de torneos"
              icono="request_quote"
              filas={[
                { etiqueta: 'Deudas pendientes', valor: String(deudasPendientes) },
                { etiqueta: 'En torneos activos', valor: FORMATO_PESOS.format(sumarSaldos(deudaActivos)) },
                { etiqueta: 'En torneos cerrados', valor: FORMATO_PESOS.format(sumarSaldos(deudaCerrados)) },
                { etiqueta: 'Total por cobrar', valor: FORMATO_PESOS.format(sumarSaldos(conDeuda)), destacada: true },
              ]}
            />
          </div>

          <div>
            <div className="mb-3">
              <FiltroSegmentado
                etiqueta="Torneos"
                valor={filtro}
                alCambiar={setFiltro}
                opciones={[
                  { valor: 'TODOS', etiqueta: 'Todos', cantidad: conDeuda.length },
                  { valor: 'ACTIVOS', etiqueta: 'Activos', cantidad: deudaActivos.length },
                  { valor: 'CERRADOS', etiqueta: 'Cerrados', cantidad: deudaCerrados.length },
                ]}
              />
            </div>
            {deudas.length === 0 ? (
              <EstadoVacio tono="exito" icono="task_alt" mensaje={MENSAJE_SIN_DEUDA[filtro]} />
            ) : (
              <Tabla
                filas={deudas}
                columnas={columnas}
                claveFila={(i) => i.id}
                textoVacio={MENSAJE_SIN_DEUDA[filtro]}
                placeholderBusqueda="Buscar alumno o torneo…"
              />
            )}
          </div>
        </div>
      )}
    </>
  )
}
