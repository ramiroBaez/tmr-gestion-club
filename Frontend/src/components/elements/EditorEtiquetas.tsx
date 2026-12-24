import { useState } from 'react'
import { Boton } from './Boton'

interface EditorEtiquetasProps {
  valores: string[]
  alCambiar: (valores: string[]) => void
  textoNueva: string // placeholder del campo para agregar (ej. "Nueva categoría")
  soloLectura?: boolean
}

// Lista editable de textos (catálogos "podés agregar categorías" del Excel): chips con quitar + agregar.
export function EditorEtiquetas({ valores, alCambiar, textoNueva, soloLectura = false }: EditorEtiquetasProps) {
  const [nueva, setNueva] = useState('')

  function agregar() {
    const valor = nueva.trim()
    if (!valor || valores.includes(valor)) return
    alCambiar([...valores, valor])
    setNueva('')
  }

  return (
    <div>
      <ul className="mb-3 flex flex-wrap gap-2">
        {valores.map((valor) => (
          <li
            key={valor}
            className={`flex items-center gap-1 rounded-full bg-gray-100 py-1 text-sm text-gray-700 ${soloLectura ? 'px-3' : 'pl-3 pr-1'}`}
          >
            {valor}
            {!soloLectura && (
              <button
                type="button"
                onClick={() => alCambiar(valores.filter((v) => v !== valor))}
                className="flex rounded-full p-0.5 text-gray-400 hover:bg-gray-200 hover:text-gray-700"
                aria-label={`Quitar ${valor}`}
              >
                <span className="material-symbols-outlined text-base leading-none">close</span>
              </button>
            )}
          </li>
        ))}
      </ul>
      {!soloLectura && (
        <div className="flex gap-2">
          <input
            value={nueva}
            onChange={(evento) => setNueva(evento.target.value)}
            onKeyDown={(evento) => {
              if (evento.key === 'Enter') {
                evento.preventDefault()
                agregar()
              }
            }}
            placeholder={textoNueva}
            className="w-full max-w-xs rounded-lg border border-gray-300 bg-white shadow-xs px-3 py-2 text-sm"
          />
          <Boton variante="secundario" onClick={agregar}>
            Agregar
          </Boton>
        </div>
      )}
    </div>
  )
}
