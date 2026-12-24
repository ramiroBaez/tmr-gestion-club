import { useCallback, useEffect, useState } from 'react';
import type { SueldoConDerivados } from '../types/sueldo';
import type { SueldoActualizarInput } from '../types/schemas/sueldo.schema';
import { apiFetch } from './apiCliente';

export function useSueldos() {
  const [sueldos, setSueldos] = useState<SueldoConDerivados[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const recargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const datos = await apiFetch<SueldoConDerivados[]>('/api/sueldos');
      setSueldos(datos);
    } catch {
      setError('No se pudieron cargar los sueldos');
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    recargar();
  }, [recargar]);

  async function actualizarSueldo(id: string, datos: SueldoActualizarInput) {
    await apiFetch<SueldoConDerivados>(`/api/sueldos/${id}`, { method: 'PUT', body: JSON.stringify(datos) });
    await recargar();
  }

  return { sueldos, cargando, error, actualizarSueldo };
}
