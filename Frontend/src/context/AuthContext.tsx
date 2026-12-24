import { createContext, useEffect, useState, type ReactNode } from 'react';
import { apiFetch } from '../hooks/apiCliente';
import type { RolUsuario } from '../constants/rolUsuario.constants';

export interface UsuarioAutenticado {
  id: string;
  nombreUsuario: string;
  rol: RolUsuario;
}

export interface AuthContextValor {
  usuario: UsuarioAutenticado | null;
  cargando: boolean;
  iniciarSesion: (nombreUsuario: string, password: string) => Promise<void>;
  cerrarSesion: () => Promise<void>;
  // Cierra las sesiones en los otros dispositivos; en este se sigue adentro (el backend manda cookie nueva).
  cambiarPassword: (passwordActual: string, passwordNueva: string) => Promise<void>;
}

export const AuthContext = createContext<AuthContextValor | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<UsuarioAutenticado | null>(null);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    apiFetch<UsuarioAutenticado>('/api/auth/me')
      .then(setUsuario)
      .catch(() => setUsuario(null))
      .finally(() => setCargando(false));
  }, []);

  async function iniciarSesion(nombreUsuario: string, password: string) {
    const datos = await apiFetch<UsuarioAutenticado>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ nombreUsuario, password }),
    });
    setUsuario(datos);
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
    <AuthContext.Provider value={{ usuario, cargando, iniciarSesion, cerrarSesion, cambiarPassword }}>
      {children}
    </AuthContext.Provider>
  );
}
