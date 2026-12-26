import { useContext } from 'react';
import { PortalContext } from '../context/PortalContext';

export function usePortal() {
  const contexto = useContext(PortalContext);
  if (!contexto) {
    throw new Error('usePortal debe usarse dentro de un PortalProvider');
  }
  return contexto;
}
