import { NavLink, Outlet } from 'react-router-dom'

// Pestañas de la sección Torneos: una por hoja del Excel "Inscripciones torneos".
// Mismo orden que las hojas del Excel.
const PESTANIAS = [
  { etiqueta: 'Panel', ruta: '/torneos', fin: true, icono: 'leaderboard' },
  { etiqueta: 'Cobrar', ruta: '/torneos/cobrar', fin: false, icono: 'request_quote' },
  { etiqueta: 'Inscripciones', ruta: '/torneos/inscripciones', fin: false, icono: 'how_to_reg' },
  { etiqueta: 'Torneos', ruta: '/torneos/lista', fin: false, icono: 'trophy' },
  { etiqueta: 'Precios por edad', ruta: '/torneos/precios-edad', fin: false, icono: 'sell' },
  { etiqueta: 'Torneos cerrados', ruta: '/torneos/cerrados', fin: false, icono: 'inventory_2' },
]

export function TorneosLayout() {
  return (
    <>
      {/* Pestañas tipo "segmented control"; en celular se deslizan de costado. */}
      <nav aria-label="Secciones de torneos" className="scroll-fino -mx-4 mb-6 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <div className="inline-flex min-w-max gap-1 rounded-xl bg-white p-1 shadow-tarjeta ring-1 ring-gray-200">
          {PESTANIAS.map((pestania) => (
            <NavLink
              key={pestania.ruta}
              to={pestania.ruta}
              end={pestania.fin}
              className={({ isActive }) =>
                `flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150 ${
                  isActive ? 'bg-marino-800 text-white shadow-sm' : 'text-gray-600 hover:bg-gray-100 hover:text-marino-800'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span aria-hidden className={`material-symbols-outlined text-lg! ${isActive ? 'text-acento' : 'text-gray-400'}`}>
                    {pestania.icono}
                  </span>
                  {pestania.etiqueta}
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
      <Outlet />
    </>
  )
}
