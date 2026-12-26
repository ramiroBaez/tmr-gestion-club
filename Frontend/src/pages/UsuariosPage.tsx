import { useState } from 'react'
import { Avatar } from '../components/elements/Avatar'
import { Boton } from '../components/elements/Boton'
import { BotonIcono } from '../components/elements/BotonIcono'
import { Cargando, MensajeError } from '../components/elements/EstadoCarga'
import { EtiquetaEstado } from '../components/elements/EtiquetaEstado'
import { FiltroSegmentado } from '../components/elements/FiltroSegmentado'
import { PageHeader } from '../components/elements/PageHeader'
import { Tabla, type ColumnaTabla } from '../components/elements/Tabla'
import { UsuarioModal } from '../components/modals/UsuarioModal'
import { MODO_DEMO } from '../constants/demo.constants'
import { PERMISOS_POR_ROL } from '../constants/permisosRol.constants'
import { NOMBRES_ROL, VALORES_ROL_USUARIO, type RolUsuario } from '../constants/rolUsuario.constants'
import { ErrorApi } from '../hooks/apiCliente'
import { useAuth } from '../hooks/useAuth'
import { useAvisos } from '../hooks/useAvisos'
import { useUsuarios } from '../hooks/useUsuarios'
import type { UsuarioFormInput } from '../types/schemas/usuario.schema'
import type { Usuario } from '../types/usuario'

type Pestania = 'USUARIOS' | 'ROLES'

const ESTILO_ROL: Record<RolUsuario, { clase: string; icono: string }> = {
  ADMIN: { clase: 'bg-marino-800 text-white', icono: 'shield_person' },
  JEFE: { clase: 'bg-marino-200 text-marino-900', icono: 'supervisor_account' },
  AYUDANTE: { clase: 'bg-acento-300/50 text-marino-800', icono: 'person' },
}

function EtiquetaRol({ rol }: { rol: RolUsuario }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${ESTILO_ROL[rol].clase}`}
    >
      <span aria-hidden className="material-symbols-outlined text-sm!">
        {ESTILO_ROL[rol].icono}
      </span>
      {NOMBRES_ROL[rol]}
    </span>
  )
}

// Qué puede hacer cada rol. Informativo: los roles son fijos, como en el sistema de la escuela.
function TablaPermisos() {
  return (
    <div className="scroll-fino overflow-x-auto rounded-2xl bg-white shadow-tarjeta ring-1 ring-gray-200">
      <table className="w-full min-w-3xl text-left text-sm">
        <thead className="border-b border-gray-200 bg-gray-50">
          <tr>
            <th className="px-4 py-3 font-semibold text-gray-600">Sección</th>
            {VALORES_ROL_USUARIO.map((rol) => (
              <th key={rol} className="px-4 py-3">
                <EtiquetaRol rol={rol} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {PERMISOS_POR_ROL.map(({ seccion, permisos }) => (
            <tr key={seccion}>
              <th scope="row" className="px-4 py-3 font-medium text-gray-900">
                {seccion}
              </th>
              {VALORES_ROL_USUARIO.map((rol) => {
                const permiso = permisos[rol]
                return (
                  <td key={rol} className={`px-4 py-3 ${permiso ? 'text-gray-700' : 'text-gray-500'}`}>
                    <span className="flex items-start gap-2">
                      <span aria-hidden className={`material-symbols-outlined text-lg! ${permiso ? 'text-emerald-600' : 'text-gray-300'}`}>
                        {permiso ? 'check_circle' : 'do_not_disturb_on'}
                      </span>
                      <span className="pt-0.5">{permiso ?? 'Sin acceso'}</span>
                    </span>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function UsuariosPage() {
  const { usuario: yo, recargarUsuario } = useAuth()
  const { avisar, confirmar } = useAvisos()
  const { usuarios, cargando, error, crearUsuario, actualizarUsuario } = useUsuarios()
  const [pestania, setPestania] = useState<Pestania>('USUARIOS')
  const [modalAbierto, setModalAbierto] = useState(false)
  const [enEdicion, setEnEdicion] = useState<Usuario | null>(null)
  const [errorAccion, setErrorAccion] = useState<string | null>(null)

  function abrir(usuario: Usuario | null) {
    setEnEdicion(usuario)
    setModalAbierto(true)
  }

  async function guardar(datos: UsuarioFormInput) {
    if (enEdicion) {
      await actualizarUsuario(enEdicion.id, datos)
      // Si me edité a mí, el menú muestra mi nombre y mi rol actualizados.
      if (enEdicion.id === yo?.id) await recargarUsuario()
      avisar('Usuario guardado')
    } else {
      await crearUsuario(datos)
      avisar('Usuario creado')
    }
  }

  async function cambiarActivo(usuario: Usuario) {
    if (
      usuario.activo &&
      !(await confirmar({
        titulo: 'Dar de baja',
        mensaje: `${usuario.nombreUsuario} no va a poder entrar más y se cierran sus sesiones abiertas. Lo que cargó se conserva, y podés reactivar la cuenta cuando quieras.`,
        textoConfirmar: 'Dar de baja',
      }))
    )
      return
    setErrorAccion(null)
    try {
      await actualizarUsuario(usuario.id, { activo: !usuario.activo })
      avisar(usuario.activo ? 'Usuario dado de baja' : 'Usuario reactivado')
    } catch (error) {
      setErrorAccion(error instanceof ErrorApi ? error.message : 'No se pudo cambiar el estado del usuario')
    }
  }

  const columnas: ColumnaTabla<Usuario>[] = [
    {
      id: 'nombre',
      encabezado: 'Usuario',
      celda: (u) => (
        <div className="flex items-center gap-3">
          <Avatar nombre={u.nombreUsuario} />
          <p className="font-medium text-gray-900">
            {u.nombreUsuario}
            {u.id === yo?.id && <span className="ml-1.5 text-xs font-normal text-gray-500">(vos)</span>}
          </p>
        </div>
      ),
      valorOrden: (u) => u.nombreUsuario,
      buscable: (u) => `${u.nombreUsuario} ${u.email ?? ''}`,
      principalEnTarjeta: true,
    },
    {
      id: 'email',
      encabezado: 'Email',
      celda: (u) =>
        u.email ? (
          <span className="break-all text-gray-600">{u.email}</span>
        ) : (
          <span className="font-medium text-amber-700">Falta cargarlo</span>
        ),
      valorOrden: (u) => u.email,
    },
    { id: 'rol', encabezado: 'Rol', celda: (u) => <EtiquetaRol rol={u.rol} />, valorOrden: (u) => u.rol },
    {
      id: 'estado',
      encabezado: 'Estado',
      celda: (u) => <EtiquetaEstado estado={u.activo ? 'Activo' : 'Inactivo'} />,
      valorOrden: (u) => u.activo,
    },
  ]
  if (!MODO_DEMO) {
    columnas.push({
      id: 'acciones',
      encabezado: '',
      pieDeTarjeta: true,
      alineacion: 'derecha',
      celda: (u) => (
        <div className="flex justify-end gap-1">
          <BotonIcono icono="edit" etiqueta={`Editar a ${u.nombreUsuario}`} onClick={() => abrir(u)} />
          {u.id !== yo?.id && (
            <BotonIcono
              icono={u.activo ? 'person_off' : 'restart_alt'}
              etiqueta={`${u.activo ? 'Dar de baja' : 'Reactivar'} a ${u.nombreUsuario}`}
              variante={u.activo ? 'peligro' : 'normal'}
              onClick={() => cambiarActivo(u)}
            />
          )}
        </div>
      ),
    })
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-x-4">
        <PageHeader titulo="Usuarios y roles" descripcion="Quién puede entrar a la página, con qué email y qué puede hacer." />
        {!MODO_DEMO && (
          <Boton icono="person_add" onClick={() => abrir(null)}>
            Crear usuario
          </Boton>
        )}
      </div>

      <div className="mb-4">
        <FiltroSegmentado
          etiqueta="Qué ver"
          valor={pestania}
          alCambiar={setPestania}
          opciones={[
            { valor: 'USUARIOS', etiqueta: 'Usuarios', cantidad: usuarios.length },
            { valor: 'ROLES', etiqueta: 'Qué puede hacer cada rol' },
          ]}
        />
      </div>

      {errorAccion && <MensajeError mensaje={errorAccion} />}
      {pestania === 'ROLES' ? (
        <TablaPermisos />
      ) : cargando ? (
        <Cargando filas={3} />
      ) : error ? (
        <MensajeError mensaje={error} />
      ) : (
        <Tabla
          filas={usuarios}
          columnas={columnas}
          claveFila={(u) => u.id}
          claseFila={(u) => (u.activo ? undefined : 'bg-gray-50')}
          textoVacio="Todavía no hay usuarios."
          placeholderBusqueda="Buscar por nombre o email…"
        />
      )}

      <UsuarioModal
        abierto={modalAbierto}
        usuario={enEdicion}
        esPropio={enEdicion !== null && enEdicion.id === yo?.id}
        alCerrar={() => setModalAbierto(false)}
        alGuardar={guardar}
      />
    </>
  )
}
