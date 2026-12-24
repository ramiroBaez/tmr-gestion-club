import { useCallback, useEffect, useState } from 'react';
import type { GastoFijo } from '../types/gastoFijo';
import type { GastoFijoFormInput } from '../types/schemas/gastoFijo.schema';
import { apiFetch } from './apiCliente';

export function useGastosFijos() {
  const [gastosFijos, setGastosFijos] = useState<GastoFijo[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const recargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      setGastosFijos(await apiFetch<GastoFijo[]>('/api/gastos-fijos'));
    } catch {
      setError('No se pudieron cargar los gastos fijos');
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    recargar();
  }, [recargar]);

  async function crearGastoFijo(datos: GastoFijoFormInput) {
    await apiFetch<GastoFijo>('/api/gastos-fijos', { method: 'POST', body: JSON.stringify(datos) });
    await recargar();
  }

  async function actualizarGastoFijo(id: string, datos: Omit<GastoFijoFormInput, 'desdeMes'>) {
    await apiFetch<GastoFijo>(`/api/gastos-fijos/${id}`, { method: 'PUT', body: JSON.stringify(datos) });
    await recargar();
  }

  async function eliminarGastoFijo(id: string) {
    await apiFetch<void>(`/api/gastos-fijos/${id}`, { method: 'DELETE' });
    await recargar();
  }

  return { gastosFijos, cargando, error, crearGastoFijo, actualizarGastoFijo, eliminarGastoFijo, recargar };
}
