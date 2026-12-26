import { useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { Marca } from './Marca'
import { AccesoDirecto } from '../cards/AccesoDirecto'
import { AvisoDemo } from '../elements/AvisoDemo'
import { MODO_DEMO } from '../../constants/demo.constants'
import { CambiarPasswordModal } from '../modals/CambiarPasswordModal'
import { NOMBRES_ROL, ROLES_GESTION, ROLES_USUARIO, type RolUsuario } from '../../constants/rolUsuario.constants'

interface ItemNavegacion {
  etiqueta: string
  ruta: string
  icono: string
  rolesPermitidos?: RolUsuario[]
}

interface GrupoNavegacion {
  titulo: string
  items: ItemNavegacion[]
}

const SOLO_ADMIN: RolUsuario[] = [ROLES_USUARIO.ADMIN]

// Menú agrupado por área para que se encuentre todo de un vistazo.
const GRUPOS_NAVEGACION: GrupoNavegacion[] = [
  {
    titulo: 'General',
    items: [
      { etiqueta: 'Panel', ruta: '/', icono: 'dashboard' },
      { etiqueta: 'Cobrar', ruta: '/cobrar', icono: 'request_quote' },
      { etiqueta: 'Resumen anual', ruta: '/resumen-anual', icono: 'calendar_month', rolesPermitidos: ROLES_GESTION },
    ],
  },
  {
    titulo: 'Alumnos',
    items: [
      { etiqueta: 'Alumnos', ruta: '/alumnos', icono: 'group' },
      { etiqueta: 'Cuotas', ruta: '/pagos', icono: 'payments', rolesPermitidos: ROLES_GESTION },
      { etiqueta: 'Clases sueltas', ruta: '/clases', icono: 'school' },
      { etiqueta: 'Torneos', ruta: '/torneos', icono: 'trophy' },
    ],
  },
  {
    titulo: 'Finanzas',
    items: [
      { etiqueta: 'Gastos', ruta: '/gastos', icono: 'receipt_long', rolesPermitidos: ROLES_GESTION },
      { etiqueta: 'Sueldos', ruta: '/sueldos', icono: 'badge', rolesPermitidos: ROLES_GESTION },
      { etiqueta: 'Empleados', ruta: '/empleados', icono: 'engineering', rolesPermitidos: ROLES_GESTION },
    ],
  },
  {
    titulo: 'Sistema',
    items: [
      { etiqueta: 'Configuración', ruta: '/configuracion', icono: 'settings', rolesPermitidos: ROLES_GESTION },
      { etiqueta: 'Usuarios y roles', ruta: '/usuarios', icono: 'manage_accounts', rolesPermitidos: SOLO_ADMIN },
      { etiqueta: 'Actividad', ruta: '/actividad', icono: 'history', rolesPermitidos: ROLES_GESTION },
    ],
  },
]

const FORMATO_FECHA_HOY = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long' })
const ICONO_RELLENO = { fontVariationSettings: '"FILL" 1' }

export function Layout() {
  const { usuario, cerrarSesion, cambiarPassword } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [menuAbierto, setMenuAbierto] = useState(false)
  const [cambiandoPassword, setCambiandoPassword] = useState(false)
  const [fechaHoy] = useState(() => FORMATO_FECHA_HOY.format(new Date()))

  // En celular, tablet y notebook chica el menú es un panel que se cierra solo al cambiar de página.
  const [rutaAnterior, setRutaAnterior] = useState(pathname)
  if (rutaAnterior !== pathname) {
    setRutaAnterior(pathname)
    setMenuAbierto(false)
  }

  const gruposVisibles = GRUPOS_NAVEGACION.map((grupo) => ({
    ...grupo,
    items: grupo.items.filter((item) => !item.rolesPermitidos || (usuario && item.rolesPermitidos.includes(usuario.rol))),
  })).filter((grupo) => grupo.items.length > 0)

  // Sección actual para la barra superior: la ruta más larga que coincide (/torneos/lista → Torneos).
  const seccionActual = gruposVisibles
    .flatMap((grupo) => grupo.items.map((item) => ({ ...item, grupo: grupo.titulo })))
    .filter((item) => (item.ruta === '/' ? pathname === '/' : pathname.startsWith(item.ruta)))
    .sort((a, b) => b.ruta.length - a.ruta.length)[0]

  async function alCerrarSesion() {
    await cerrarSesion()
    navigate('/login', { replace: true })
  }

  return (
    <div className="min-h-screen bg-gray-50 xl:flex">
      {/* Barra superior solo en celular, tablet y notebook chica: botón ☰ para abrir el menú. */}
      <header className="sticky top-0 z-30 flex items-center gap-3 bg-marino-900/95 px-3 py-2 shadow-sm backdrop-blur sm:px-4 xl:hidden">
        <button
          type="button"
          aria-label="Abrir menú"
          aria-expanded={menuAbierto}
          onClick={() => setMenuAbierto(true)}
          className="flex h-10 w-10 items-center justify-center rounded-lg text-white/80 transition-colors hover:bg-white/10 hover:text-white"
        >
          <span className="material-symbols-outlined">menu</span>
        </button>
        <Marca claro />
        {seccionActual && (
          <span className="ml-auto truncate font-display text-base font-semibold tracking-wide text-marino-200 uppercase">
            {seccionActual.etiqueta}
          </span>
        )}
      </header>

      {menuAbierto && (
        <div
          aria-hidden
          className="fixed inset-0 z-40 bg-marino-950/60 backdrop-blur-xs transition-opacity starting:opacity-0 xl:hidden"
          onClick={() => setMenuAbierto(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-68 flex-col overflow-hidden bg-linear-to-b from-marino-900 to-marino-950 shadow-2xl transition-transform duration-200 ease-out xl:sticky xl:top-0 xl:h-screen xl:w-64 xl:shrink-0 xl:translate-x-0 xl:shadow-none ${
          menuAbierto ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brillo azul detrás del escudo, como un reflector de cancha. */}
        <div aria-hidden className="pointer-events-none absolute -top-24 -left-16 h-64 w-64 rounded-full bg-brand/25 blur-3xl" />
        <div className="relative flex items-center justify-between px-5 pt-6 pb-5">
          <Marca claro />
          <button
            type="button"
            aria-label="Cerrar menú"
            onClick={() => setMenuAbierto(false)}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white xl:hidden"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
        {/* Franja lima del escudo como separador. */}
        <div className="relative mx-5 mb-3 h-0.5 rounded-full bg-linear-to-r from-acento via-acento/40 to-transparent" />
        <nav aria-label="Menú principal" className="scroll-fino relative flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-2 text-marino-300">
          {gruposVisibles.map((grupo) => (
            <div key={grupo.titulo}>
              <p className="mb-1.5 px-3 text-[0.6875rem] font-semibold tracking-[0.14em] text-marino-300/70 uppercase">
                {grupo.titulo}
              </p>
              <ul className="flex flex-col gap-0.5">
                {grupo.items.map((item) => (
                  <li key={item.ruta}>
                    <NavLink
                      to={item.ruta}
                      end={item.ruta === '/'}
                      className={({ isActive }) =>
                        `group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150 ${
                          isActive
                            ? 'bg-white/10 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]'
                            : 'text-marino-200 hover:bg-white/5 hover:text-white'
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && <span aria-hidden className="absolute inset-y-1.5 left-0 w-1 rounded-r-full bg-acento" />}
                          <span
                            aria-hidden
                            className={`material-symbols-outlined transition-colors ${isActive ? 'text-acento' : 'text-marino-300 group-hover:text-white'}`}
                            style={isActive ? ICONO_RELLENO : undefined}
                          >
                            {item.icono}
                          </span>
                          {item.etiqueta}
                        </>
                      )}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="relative m-3 rounded-xl bg-white/5 p-3 ring-1 ring-white/10">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-linear-to-br from-acento to-brand font-display text-lg font-bold text-marino-950 uppercase">
              {usuario?.nombreUsuario.slice(0, 1)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-white">{usuario?.nombreUsuario}</p>
              {usuario?.email && (
                <p title={usuario.email} className="truncate text-xs text-marino-200">
                  {usuario.email}
                </p>
              )}
              <p className="text-xs text-marino-300">{usuario && NOMBRES_ROL[usuario.rol]}</p>
            </div>
            <button
              type="button"
              onClick={alCerrarSesion}
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-marino-300 transition-colors hover:bg-white/10 hover:text-white"
            >
              <span className="material-symbols-outlined">logout</span>
            </button>
          </div>
          {/* Cada persona pone su propia contraseña (y solo ella la sabe). */}
          {!MODO_DEMO && (
            <button
              type="button"
              onClick={() => {
                setMenuAbierto(false)
                setCambiandoPassword(true)
              }}
              className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-marino-200 ring-1 ring-white/10 transition-colors hover:bg-white/10 hover:text-white"
            >
              <span aria-hidden className="material-symbols-outlined text-base!">
                key
              </span>
              Cambiar contraseña
            </button>
          )}
          <AccesoDirecto sitio="club" lugar="menu" />
        </div>
      </aside>
      <CambiarPasswordModal
        abierto={cambiandoPassword}
        alCerrar={() => setCambiandoPassword(false)}
        nombreUsuario={usuario?.nombreUsuario}
        identificador={usuario?.nombreUsuario ?? ''}
        alCambiar={cambiarPassword}
      />
      <main className="min-w-0 flex-1">
        <AvisoDemo />
        {/* Barra superior de compu: dónde estoy + fecha de hoy. */}
        <div className="sticky top-0 z-20 hidden border-b border-gray-200/80 bg-white/80 backdrop-blur-md xl:block">
          <div className="flex h-14 items-center justify-between px-8">
            <nav aria-label="Ubicación" className="flex items-center gap-1.5 text-sm">
              <span className="text-gray-400">{seccionActual?.grupo ?? 'TMR'}</span>
              {seccionActual && (
                <>
                  <span aria-hidden className="material-symbols-outlined text-base! text-gray-300">
                    chevron_right
                  </span>
                  <span className="font-medium text-marino-800">{seccionActual.etiqueta}</span>
                </>
              )}
            </nav>
            <p className="flex items-center gap-2 text-sm text-gray-500">
              <span aria-hidden className="material-symbols-outlined text-lg! text-gray-400">
                today
              </span>
              <span className="first-letter:uppercase">{fechaHoy}</span>
            </p>
          </div>
        </div>
        <div key={pathname} className="animate-entrada p-4 sm:p-6 xl:p-8">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
