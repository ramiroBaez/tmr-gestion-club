import { useState } from 'react'
import { GraficoAnual } from '../components/cards/GraficoAnual'
import { Boton } from '../components/elements/Boton'
import { CLASE_CAMPO_FILTRO, Filtro } from '../components/elements/Filtro'
import { PageHeader } from '../components/elements/PageHeader'
import { Tabla, type ColumnaTabla } from '../components/elements/Tabla'
import { FORMATO_PESOS } from '../constants/formato.constants'
import { ErrorApi, descargarArchivo } from '../hooks/apiCliente'
import { useAvisos } from '../hooks/useAvisos'
import { useConsulta } from '../hooks/useConsulta'
import type { ResumenAnual, ResumenMensual } from '../types/resumenAnual'
import { Cargando, MensajeError } from '../components/elements/EstadoCarga'

const pesos = (valor: number) => FORMATO_PESOS.format(valor)

// Como el formato condicional del Excel: ganancia positiva en verde, negativa en rojo.
const colorGanancia = (valor: number) => (valor > 0 ? 'text-emerald-700' : valor < 0 ? 'text-red-600' : 'text-gray-600')

const TOTAL_ANIO = 'TOTAL AÑO'
type FilaResumen = Omit<ResumenMensual, 'mes'> & { mes: string }

// Vista compacta: gastos y sueldos van abajo del total de egresos.
const COLUMNAS_RESUMEN: ColumnaTabla<FilaResumen>[] = [
  { id: 'mes', encabezado: 'Mes', celda: (m) => <span className="text-gray-900">{m.mes}</span>, principalEnTarjeta: true },
  { id: 'ingresos', encabezado: 'Ingresos', celda: (m) => <span className="text-gray-700">{pesos(m.ingresos)}</span>, alineacion: 'derecha' },
  {
    id: 'egresos',
    encabezado: 'Egresos',
    celda: (m) => (
      <div>
        <p className="text-gray-700">{pesos(m.totalEgresos)}</p>
        <p className="text-xs font-normal text-gray-500">
          Gastos {pesos(m.gastos)} · Sueldos {pesos(m.sueldos)}
        </p>
      </div>
    ),
    alineacion: 'derecha',
  },
  {
    id: 'ganancia',
    encabezado: 'Ganancia',
    celda: (m) => <span className={`font-medium ${colorGanancia(m.ganancia)}`}>{pesos(m.ganancia)}</span>,
    alineacion: 'derecha',
  },
  {
    id: 'porCobrar',
    encabezado: 'Por cobrar',
    celda: (m) => <span className={m.porCobrar > 0 ? 'text-red-600' : 'text-gray-600'}>{pesos(m.porCobrar)}</span>,
    alineacion: 'derecha',
  },
]

// Hoja "Resumen anual": todo se calcula solo a partir de Cuotas, Clases, Gastos y Sueldos.
export function ResumenAnualPage() {
  const { avisar } = useAvisos()
  const [bajando, setBajando] = useState(false)
  const [errorDescarga, setErrorDescarga] = useState<string | null>(null)
  const [anioElegido, setAnioElegido] = useState<number | null>(null)
  const [textoAnio, setTextoAnio] = useState('')
  const { datos: resumen, cargando, error } = useConsulta<ResumenAnual>(
    anioElegido ? `/api/resumenes/resumen-anual?anio=${anioElegido}` : '/api/resumenes/resumen-anual',
    'No se pudo cargar el resumen anual',
  )

  // Un solo archivo con el resumen, los alumnos, las cuotas del año y todas las deudas.
  async function bajarExcel(anio: number) {
    setBajando(true)
    setErrorDescarga(null)
    try {
      await descargarArchivo('/api/exportar/excel', { anio }, `tmr-${anio}.xlsx`)
      avisar('Excel descargado')
    } catch (error) {
      setErrorDescarga(error instanceof ErrorApi ? error.message : 'No se pudo bajar el Excel')
    } finally {
      setBajando(false)
    }
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <PageHeader
          titulo={`Resumen anual ${resumen?.anio ?? ''}`}
          descripcion="Ingresos (cuotas y clases cobradas), egresos (gastos y sueldos pagados), ganancia y cuotas por cobrar de cada mes."
        />
        <div className="flex flex-wrap items-end gap-3">
          <Filtro etiqueta="Año" id="anioResumen">
            <input
              id="anioResumen"
              type="number"
              className={`${CLASE_CAMPO_FILTRO} w-24`}
              value={textoAnio || (resumen?.anio ?? '')}
              onChange={(evento) => {
                setTextoAnio(evento.target.value)
                const valor = Number(evento.target.value)
                if (Number.isInteger(valor) && valor >= 2000 && valor <= 2100) setAnioElegido(valor)
              }}
            />
          </Filtro>
          <Boton
            variante="secundario"
            icono="download"
            disabled={!resumen || cargando || bajando}
            title="Resumen, alumnos, cuotas del año y deudas"
            onClick={() => resumen && bajarExcel(resumen.anio)}
          >
            {bajando ? 'Preparando…' : 'Bajar a Excel'}
          </Boton>
        </div>
      </div>

      {cargando && !resumen && <Cargando />}
      {error && <MensajeError mensaje={error} />}
      {errorDescarga && <MensajeError mensaje={errorDescarga} />}

      {resumen && <GraficoAnual meses={resumen.meses} />}
      {resumen && (
        <Tabla
          simple
          filas={[...resumen.meses, { ...resumen.totalAnual, mes: TOTAL_ANIO }]}
          columnas={COLUMNAS_RESUMEN}
          claveFila={(m) => m.mes}
          claseFila={(m) => (m.mes === TOTAL_ANIO ? 'bg-gray-50 font-semibold' : undefined)}
          textoVacio="No hay datos para este año."
        />
      )}
    </>
  )
}
