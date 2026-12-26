import { createContext, useEffect, useState, type ReactNode } from 'react';
import { apiFetch } from '../hooks/apiCliente';
import { useManifiesto } from '../hooks/useAccesoDirecto';
import type { RolUsuario } from '../constants/rolUsuario.constants';

export interface UsuarioAutenticado {
  id: string;
  nombreUsuario: string;
  email: string | null;
  rol: RolUsuario;
}

export interface AuthContextValor {
  usuario: UsuarioAutenticado | null;
  cargando: boolean;
  // identificador: el email (o el nombre de usuario, en las cuentas anteriores al email).
  iniciarSesion: (identificador: string, password: string) => Promise<void>;
  recargarUsuario: () => Promise<void>;
  cerrarSesion: () => Promise<void>;
  // Cierra las sesiones en los otros dispositivos; en este se sigue adentro (el backend manda cookie nueva).
  cambiarPassword: (passwordActual: string, passwordNueva: string) => Promise<void>;
}

export const AuthContext = createContext<AuthContextValor | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  useManifiesto('/gestion.webmanifest');
  const [usuario, setUsuario] = useState<UsuarioAutenticado | null>(null);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    apiFetch<UsuarioAutenticado>('/api/auth/me')
      .then(setUsuario)
      .catch(() => setUsuario(null))
      .finally(() => setCargando(false));
  }, []);

  async function iniciarSesion(identificador: string, password: string) {
    const datos = await apiFetch<UsuarioAutenticado>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ nombreUsuario: identificador, password }),
    });
    setUsuario(datos);
  }

  async function recargarUsuario() {
    setUsuario(await apiFetch<UsuarioAutenticado>('/api/auth/me'));
  }

  async function cambiarPassword(passwordActual: string, passwordNueva: string) {
    await apiFetch('/api/auth/cambiar-password', {
      method: 'POST',
      body: JSON.stringify({ passwordActual, passwordNueva }),
    });
  }

  async function cerrarSesion() {
    await apiFetch('/api/auth/logout', { method: 'POST' });
    setUsuario(null);
  }

  return (
    <AuthContext.Provider value={{ usuario, cargando, iniciarSesion, recargarUsuario, cerrarSesion, cambiarPassword }}>
      {children}
    </AuthContext.Provider>
  );
}
