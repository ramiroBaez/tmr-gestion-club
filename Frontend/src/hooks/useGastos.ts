import { useCallback, useEffect, useState } from 'react';
import type { Gasto } from '../types/gasto';
import type { GastoFormInput } from '../types/schemas/gasto.schema';
import { apiFetch } from './apiCliente';

export function useGastos() {
  const [gastos, setGastos] = useState<Gasto[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const recargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const datos = await apiFetch<Gasto[]>('/api/gastos');
      setGastos(datos);
    } catch {
      setError('No se pudieron cargar los gastos');
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    recargar();
  }, [recargar]);

  async function crearGasto(datos: GastoFormInput) {
    await apiFetch<Gasto>('/api/gastos', { method: 'POST', body: JSON.stringify(datos) });
    await recargar();
  }

  async function actualizarGasto(id: string, datos: GastoFormInput) {
    await apiFetch<Gasto>(`/api/gastos/${id}`, { method: 'PUT', body: JSON.stringify(datos) });
    await recargar();
  }

  async function eliminarGasto(id: string) {
    await apiFetch<void>(`/api/gastos/${id}`, { method: 'DELETE' });
    await recargar();
  }

  return { gastos, cargando, error, crearGasto, actualizarGasto, eliminarGasto, recargar };
}
