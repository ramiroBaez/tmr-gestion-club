import type { Usuario } from '../types/usuario';
import type { UsuarioFormInput } from '../types/schemas/usuario.schema';
import { apiFetch } from './apiCliente';
import { useConsulta } from './useConsulta';

export function useUsuarios() {
  const { datos, cargando, error, recargar } = useConsulta<Usuario[]>('/api/usuarios', 'No se pudieron cargar los usuarios');

  async function crearUsuario(datosUsuario: UsuarioFormInput) {
    await apiFetch<Usuario>('/api/usuarios', { method: 'POST', body: JSON.stringify(datosUsuario) });
    await recargar();
  }

  async function actualizarUsuario(id: string, { password, ...resto }: Partial<UsuarioFormInput> & { activo?: boolean }) {
    // Sin contraseña nueva, el campo no se manda (la API la dejaría como está).
    await apiFetch<Usuario>(`/api/usuarios/${id}`, { method: 'PUT', body: JSON.stringify(password ? { ...resto, password } : resto) });
    await recargar();
  }

  return { usuarios: datos ?? [], cargando: cargando && !datos, error, crearUsuario, actualizarUsuario };
}
