import { forwardRef, useState, type SelectHTMLAttributes } from 'react'
import type { Alumno } from '../../types/alumno'
import { CampoSelect } from './CampoSelect'

interface SelectorAlumnoProps extends SelectHTMLAttributes<HTMLSelectElement> {
  alumnos: Alumno[]
  valorActual?: string // alumno elegido: se sigue mostrando aunque esté inactivo y la casilla esté apagada
  error?: string
}

// Lista de alumnos para los formularios: por defecto solo los activos, para que los inactivos no estorben.
// Con "Mostrar inactivos" aparecen todos (el Excel deja elegir a cualquiera).
export const SelectorAlumno = forwardRef<HTMLSelectElement, SelectorAlumnoProps>(
  ({ alumnos, valorActual, error, id = 'alumnoId', ...resto }, ref) => {
    const [verInactivos, setVerInactivos] = useState(false)
    const cantidadInactivos = alumnos.filter((a) => !a.activo).length

    const opciones = alumnos
      .filter((a) => a.activo || verInactivos || a.id === valorActual)
      .sort((a, b) => Number(b.activo) - Number(a.activo) || a.nombreCompleto.localeCompare(b.nombreCompleto, 'es'))
      .map((a) => ({ valor: a.id, etiqueta: a.activo ? a.nombreCompleto : `${a.nombreCompleto} (inactivo)` }))

    return (
      <div className="relative">
        {cantidadInactivos > 0 && (
          <label className="absolute top-0 right-0 flex items-center gap-1.5 text-xs text-gray-500 select-none hover:text-marino-800">
            <input
              type="checkbox"
              className="h-3.5 w-3.5 rounded border-gray-300"
              checked={verInactivos}
              onChange={(evento) => setVerInactivos(evento.target.checked)}
            />
            Mostrar inactivos ({cantidadInactivos})
          </label>
        )}
        <CampoSelect id={id} ref={ref} etiqueta="Alumno" opciones={opciones} textoVacio="Elegir alumno…" error={error} {...resto} />
      </div>
    )
  },
)
SelectorAlumno.displayName = 'SelectorAlumno'
