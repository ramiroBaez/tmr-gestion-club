import { MODO_DEMO } from '../../constants/demo.constants'

interface UsuarioDePrueba {
  rol: string
  nombreUsuario: string
  password: string
}

// Cuentas ficticias para entrar con un clic. Solo en la demo pública.
export function UsuariosDePrueba({ usuarios, alUsar }: { usuarios: readonly UsuarioDePrueba[]; alUsar: (usuario: UsuarioDePrueba) => void }) {
  if (!MODO_DEMO) return null
  return (
    <div className="mt-6 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-600/20">
      <p className="mb-2 font-semibold">Usuarios de prueba</p>
      <ul className="space-y-2">
        {usuarios.map((usuario) => (
          <li key={usuario.nombreUsuario} className="flex items-center justify-between gap-2">
            <span className="min-w-0 break-words">
              {usuario.rol}: <code className="font-semibold">{usuario.nombreUsuario}</code> / <code className="font-semibold">{usuario.password}</code>
            </span>
            <button
              type="button"
              onClick={() => alUsar(usuario)}
              className="shrink-0 rounded-md bg-white px-2 py-1 text-xs font-semibold ring-1 ring-amber-600/30 hover:bg-amber-100"
            >
              Usar
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
