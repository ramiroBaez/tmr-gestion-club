interface PageHeaderProps {
  titulo: string
  descripcion?: string
}

export function PageHeader({ titulo, descripcion }: PageHeaderProps) {
  return (
    <header className="mb-6">
      <h1 className="font-display text-3xl leading-none font-bold tracking-wide text-marino-900 uppercase sm:text-[2.125rem]">
        {titulo}
      </h1>
      {/* Franja lima del escudo debajo del título. */}
      <div aria-hidden className="mt-2.5 h-1 w-10 rounded-full bg-linear-to-r from-acento to-brand" />
      {descripcion && <p className="mt-3 max-w-3xl text-sm text-pretty text-gray-500">{descripcion}</p>}
    </header>
  )
}
