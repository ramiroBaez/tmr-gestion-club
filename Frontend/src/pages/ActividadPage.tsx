import { useState } from 'react'
import { Avatar } from '../components/elements/Avatar'
import { Cargando, MensajeError } from '../components/elements/EstadoCarga'
import { EtiquetaEstado } from '../components/elements/EtiquetaEstado'
import { CLASE_CAMPO_FILTRO, Filtro } from '../components/elements/Filtro'
import { PageHeader } from '../components/elements/PageHeader'
import { Tabla, type ColumnaTabla } from '../components/elements/Tabla'
import { useConsulta } from '../hooks/useConsulta'
import type { CambioCampo, FiltrosAuditoria, RegistroAuditoria, RespuestaAuditoria } from '../types/auditoria'

const FORMATO_FECHA_HORA = new Intl.DateTimeFormat('es-AR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

// "fechaPago" → "Fecha pago"; las claves ya legibles ("Cuota Enero") quedan igual.
function nombreCampo(campo: string): string {
  const conEspacios = campo.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()
  return conEspacios.charAt(0).toUpperCase() + conEspacios.slice(1)
}

const ES_FECHA_ISO = /^\d{4}-\d{2}-\d{2}(T[\d:.]+Z?)?$/

function mostrarValor(valor: unknown): string {
  if (valor === null || valor === undefined || valor === '') return '—'
  if (typeof valor === 'boolean') return valor ? 'Sí' : 'No'
  if (typeof valor === 'string' && ES_FECHA_ISO.test(valor)) return valor.slice(0, 10).split('-').reverse().join('/')
  if (Array.isArray(valor)) return valor.map(mostrarValor).join(', ')
  if (typeof valor === 'object') return JSON.stringify(valor)
  return String(valor)
}

const esCambio = (valor: unknown): valor is CambioCampo =>
  !!valor && typeof valor === 'object' && 'antes' in valor && 'despues' in valor

// Detalle desplegable: en una edición, campo por campo de qué valor a qué valor; al crear o borrar, los datos.
function DetalleCambios({ registro }: { registro: RegistroAuditoria }) {
  const campos = Object.entries(registro.cambios ?? {})
  if (campos.length === 0) return null
  return (
    <details className="group mt-1.5">
      <summary className="inline-flex items-center gap-1 text-xs font-medium text-brand select-none hover:text-brand-dark">
        <span aria-hidden className="material-symbols-outlined text-base! transition-transform group-open:rotate-90">
          chevron_right
        </span>
        {registro.accion === 'Editar' ? `Ver cambios (${campos.length})` : 'Ver datos'}
      </summary>
      <dl className="mt-2 space-y-1 rounded-lg bg-gray-50 p-3 text-xs ring-1 ring-gray-200 ring-inset">
        {campos.map(([campo, valor]) => (
          <div key={campo} className="grid grid-cols-[minmax(7rem,auto)_1fr] gap-3">
            <dt className="font-medium text-gray-500">{nombreCampo(campo)}</dt>
            <dd className="break-words text-gray-800">
              {esCambio(valor) ? (
                <>
                  <span className="text-red-700 line-through decoration-red-300">{mostrarValor(valor.antes)}</span>
                  <span aria-label="pasó a" className="mx-1.5 text-gray-400">
                    →
                  </span>
                  <span className="font-medium text-emerald-700">{mostrarValor(valor.despues)}</span>
                </>
              ) : (
                mostrarValor(valor)
              )}
            </dd>
          </div>
        ))}
      </dl>
    </details>
  )
}

const columnas: ColumnaTabla<RegistroAuditoria>[] = [
  {
    id: 'fecha',
    encabezado: 'Fecha',
    celda: (r) => <span className="whitespace-nowrap text-gray-600 tabular-nums">{FORMATO_FECHA_HORA.format(new Date(r.fecha))}</span>,
    valorOrden: (r) => r.fecha,
  },
  {
    id: 'usuario',
    encabezado: 'Usuario',
    celda: (r) => (
      <div className="flex items-center gap-2.5">
        <Avatar nombre={r.nombreUsuario ?? '?'} />
        <div className="min-w-0">
          <p className="font-medium text-gray-900">{r.nombreUsuario ?? 'Desconocido'}</p>
          {r.ip && <p className="text-xs text-gray-400">{r.ip.replace('::ffff:', '')}</p>}
        </div>
      </div>
    ),
    valorOrden: (r) => r.nombreUsuario ?? '',
    buscable: (r) => r.nombreUsuario ?? '',
  },
  {
    id: 'accion',
    encabezado: 'Acción',
    celda: (r) => (
      <div className="flex flex-col items-end gap-1 lg:items-start">
        <EtiquetaEstado estado={r.accion} />
        <span className="text-xs text-gray-500">{r.seccion}</span>
      </div>
    ),
    valorOrden: (r) => r.accion,
    buscable: (r) => `${r.accion} ${r.seccion}`,
  },
  {
    id: 'descripcion',
    encabezado: 'Qué pasó',
    principalEnTarjeta: true,
    celda: (r) => (
      <div className="min-w-0">
        <p className="text-gray-800">{r.descripcion}</p>
        <DetalleCambios registro={r} />
      </div>
    ),
    buscable: (r) => r.descripcion,
  },
]

// Registro de auditoría (decisión del usuario 2026-10-15): solo el Admin. De solo lectura.
export function ActividadPage() {
  const [usuarioId, setUsuarioId] = useState('')
  const [seccion, setSeccion] = useState('')
  const [accion, setAccion] = useState('')
  const [desde, setDesde] = useState('')
  const [hasta, setHasta] = useState('')

  const parametros = new URLSearchParams(
    Object.entries({ usuarioId, seccion, accion, desde, hasta }).filter(([, valor]) => valor !== ''),
  ).toString()
  const { datos, cargando, error } = useConsulta<RespuestaAuditoria>(
    `/api/auditoria${parametros ? `?${parametros}` : ''}`,
    'No se pudo cargar la actividad',
  )
  const { datos: filtros } = useConsulta<FiltrosAuditoria>('/api/auditoria/filtros', 'No se pudieron cargar los filtros')

  const hayFiltros = parametros !== ''

  return (
    <>
      <PageHeader
        titulo="Actividad"
        descripcion="Quién hizo qué y cuándo: altas, cambios (con el antes y el después), borrados e ingresos a la página. Se guarda 2 años y nadie lo puede editar ni borrar."
      />

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Filtro etiqueta="Usuario" id="filtroUsuario">
          <select id="filtroUsuario" className={CLASE_CAMPO_FILTRO} value={usuarioId} onChange={(e) => setUsuarioId(e.target.value)}>
            <option value="">Todos</option>
            {filtros?.usuarios.map((u) => (
              <option key={u.id} value={u.id}>
                {u.nombreUsuario}
              </option>
            ))}
          </select>
        </Filtro>
        <Filtro etiqueta="Sección" id="filtroSeccion">
          <select id="filtroSeccion" className={CLASE_CAMPO_FILTRO} value={seccion} onChange={(e) => setSeccion(e.target.value)}>
            <option value="">Todas</option>
            {filtros?.secciones.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </Filtro>
        <Filtro etiqueta="Acción" id="filtroAccion">
          <select id="filtroAccion" className={CLASE_CAMPO_FILTRO} value={accion} onChange={(e) => setAccion(e.target.value)}>
            <option value="">Todas</option>
            {filtros?.acciones.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </Filtro>
        <Filtro etiqueta="Desde" id="filtroDesde">
          <input id="filtroDesde" type="date" className={CLASE_CAMPO_FILTRO} value={desde} max={hasta || undefined} onChange={(e) => setDesde(e.target.value)} />
        </Filtro>
        <Filtro etiqueta="Hasta" id="filtroHasta">
          <input id="filtroHasta" type="date" className={CLASE_CAMPO_FILTRO} value={hasta} min={desde || undefined} onChange={(e) => setHasta(e.target.value)} />
        </Filtro>
        {hayFiltros && (
          <button
            type="button"
            onClick={() => {
              setUsuarioId('')
              setSeccion('')
              setAccion('')
              setDesde('')
              setHasta('')
            }}
            className="flex h-10 items-center gap-1 rounded-lg px-3 text-sm font-medium text-gray-500 transition-colors hover:bg-gray-100 hover:text-marino-800"
          >
            <span aria-hidden className="material-symbols-outlined text-lg!">
              filter_alt_off
            </span>
            Limpiar filtros
          </button>
        )}
      </div>

      {cargando && !datos && <Cargando />}
      {error && <MensajeError mensaje={error} />}

      {datos && (
        <>
          {datos.hayMas && (
            <p className="mb-3 flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 ring-1 ring-amber-600/20 ring-inset">
              <span aria-hidden className="material-symbols-outlined text-lg!">
                info
              </span>
              Se muestran los {datos.registros.length} movimientos más recientes. Para ver los anteriores, acotá con las fechas o los filtros.
            </p>
          )}
          <Tabla
            filas={datos.registros}
            columnas={columnas}
            claveFila={(r) => r.id}
            textoVacio={hayFiltros ? 'No hay movimientos con esos filtros.' : 'Todavía no hay movimientos registrados.'}
            placeholderBusqueda="Buscar en la actividad…"
          />
        </>
      )}
    </>
  )
}
