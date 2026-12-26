import { useContext } from 'react';
import { AvisosContext } from '../context/AvisosContext';

export function useAvisos() {
  const contexto = useContext(AvisosContext);
  if (!contexto) {
    throw new Error('useAvisos debe usarse dentro de un AvisosProvider');
  }
  return contexto;
}
