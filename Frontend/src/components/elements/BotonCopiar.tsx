import { useAvisos } from '../../hooks/useAvisos'
import { Boton } from './Boton'

// Copia un texto al portapapeles y lo confirma con un aviso.
export function BotonCopiar({ texto, que, className }: { texto: string; que: string; className?: string }) {
  const { avisar } = useAvisos()
  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto)
      avisar(`${que} copiado`)
    } catch {
      avisar('No se pudo copiar. Mantené apretado el texto para copiarlo.')
    }
  }
  return (
    <Boton variante="secundario" icono="content_copy" className={className} onClick={copiar} aria-label={`Copiar ${que.toLowerCase()}`}>
      Copiar
    </Boton>
  )
}
