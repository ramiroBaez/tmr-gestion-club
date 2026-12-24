import { Link } from 'react-router-dom'

export function NotFoundPage() {
  return (
    <div className="flex flex-col items-center gap-3 py-16 text-center">
      <span className="material-symbols-outlined text-4xl text-gray-400">search_off</span>
      <h1 className="text-xl font-semibold text-gray-900">Página no encontrada</h1>
      <Link to="/" className="text-sm font-medium text-brand hover:underline">
        Volver al panel
      </Link>
    </div>
  )
}
