// Espera de pantalla completa (al abrir la página, mientras se verifica la sesión): una pelotita que pica.
export function CargandoPagina() {
  return (
    <div role="status" className="flex min-h-screen items-center justify-center bg-marino-950">
      <span className="sr-only">Cargando…</span>
      <span aria-hidden className="flex flex-col items-center">
        <span className="h-5 w-5 animate-pique rounded-full bg-white" />
        <span className="mt-1 h-1 w-24 rounded-full bg-brand" />
      </span>
    </div>
  )
}
