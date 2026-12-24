// Círculo con las iniciales de una persona ("Apellido, Nombre" → "NA"), con un color estable por nombre.
const COLORES = [
  'bg-brand-100 text-brand-dark',
  'bg-acento-300/50 text-acento-600',
  'bg-marino-200 text-marino-800',
  'bg-amber-100 text-amber-700',
  'bg-emerald-100 text-emerald-700',
  'bg-sky-100 text-sky-700',
]

function iniciales(nombreCompleto: string): string {
  const [apellido = '', nombre = ''] = nombreCompleto.split(',').map((parte) => parte.trim())
  const letras = nombre ? `${nombre[0]}${apellido[0]}` : apellido.split(/\s+/).map((p) => p[0]).join('')
  return letras.slice(0, 2).toUpperCase()
}

export function Avatar({ nombre }: { nombre: string }) {
  const indice = [...nombre].reduce((suma, letra) => suma + letra.charCodeAt(0), 0) % COLORES.length
  return (
    <span
      aria-hidden
      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${COLORES[indice]}`}
    >
      {iniciales(nombre)}
    </span>
  )
}
