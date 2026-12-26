import { createContext, useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { apiFetch } from '../hooks/apiCliente';
import { useManifiesto } from '../hooks/useAccesoDirecto';
import type { CuentaPortal } from '../types/portal';

export interface PortalContextValor {
  cuenta: CuentaPortal | null;
  cargando: boolean;
  iniciarSesion: (email: string, password: string) => Promise<void>;
  activarInvitacion: (datos: { token: string; nombre?: string; email: string; password: string }) => Promise<void>;
  cambiarPassword: (passwordActual: string, passwordNueva: string) => Promise<void>;
  recargarCuenta: () => Promise<void>;
  cambiarRecordatorios: (recibeRecordatorios: boolean) => Promise<void>;
  cerrarSesion: () => Promise<void>;
}

export const PortalContext = createContext<PortalContextValor | undefined>(undefined);

const enviar = <T,>(ruta: string, datos: unknown = {}) => apiFetch<T>(`/api/portal/${ruta}`, { method: 'POST', body: JSON.stringify(datos) });

// Sesión del portal de alumnos: aparte de la del club (AuthContext), con otra cookie y otras rutas.
export function PortalProvider() {
  useManifiesto('/portal.webmanifest');
  const [cuenta, setCuenta] = useState<CuentaPortal | null>(null);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    apiFetch<CuentaPortal>('/api/portal/me')
      .then(setCuenta)
      .catch(() => setCuenta(null))
      .finally(() => setCargando(false));
  }, []);

  const valor: PortalContextValor = {
    cuenta,
    cargando,
    iniciarSesion: async (email, password) => setCuenta(await enviar<CuentaPortal>('login', { email, password })),
    activarInvitacion: async (datos) => setCuenta(await enviar<CuentaPortal>('activar', datos)),
    cambiarPassword: (passwordActual, passwordNueva) => enviar('cambiar-password', { passwordActual, passwordNueva }),
    recargarCuenta: () => apiFetch<CuentaPortal>('/api/portal/me').then(setCuenta, () => setCuenta(null)),
    cambiarRecordatorios: async (recibeRecordatorios) =>
      setCuenta(await apiFetch<CuentaPortal>('/api/portal/recordatorios', { method: 'PUT', body: JSON.stringify({ recibeRecordatorios }) })),
    cerrarSesion: async () => {
      await enviar('logout');
      setCuenta(null);
    },
  };
  return (
    <PortalContext.Provider value={valor}>
      <Outlet />
    </PortalContext.Provider>
  );
}
