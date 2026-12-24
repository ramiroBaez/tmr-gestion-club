import { useCallback, useEffect, useState } from 'react';
import type { RespuestaClasesSueltas } from '../types/claseSuelta';
import type { ClaseSueltaFormInput } from '../types/schemas/claseSuelta.schema';
import { apiFetch } from './apiCliente';

// anio = null: el backend usa el año activo de Configuración.
export function useClasesSueltas(anio: number | null) {
  const [datos, setDatos] = useState<RespuestaClasesSueltas | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const recargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      setDatos(await apiFetch<RespuestaClasesSueltas>(anio ? `/api/clases?anio=${anio}` : '/api/clases'));
    } catch {
      setError('No se pudieron cargar las clases sueltas');
    } finally {
      setCargando(false);
    }
  }, [anio]);

  useEffect(() => {
    recargar();
  }, [recargar]);

  async function crearClase(datosClase: ClaseSueltaFormInput) {
    await apiFetch('/api/clases', { method: 'POST', body: JSON.stringify(datosClase) });
    await recargar();
  }

  async function actualizarClase(id: string, datosClase: ClaseSueltaFormInput) {
    await apiFetch(`/api/clases/${id}`, { method: 'PUT', body: JSON.stringify(datosClase) });
    await recargar();
  }

  async function eliminarClase(id: string) {
    await apiFetch(`/api/clases/${id}`, { method: 'DELETE' });
    await recargar();
  }

  return {
    anio: datos?.anio ?? anio,
    clases: datos?.clases ?? [],
    cargando,
    error,
    crearClase,
    actualizarClase,
    eliminarClase,
  };
}
