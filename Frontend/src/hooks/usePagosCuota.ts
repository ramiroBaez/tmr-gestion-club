import { useCallback, useEffect, useState } from 'react';
import type { PagoCuotaConAlumno, RespuestaPagosCuota } from '../types/pagoCuota';
import type { PagoCuotaActualizarInput } from '../types/schemas/pagoCuota.schema';
import { apiFetch } from './apiCliente';

// anio = null: el backend usa el año activo de Configuración.
export function usePagosCuota(anio: number | null) {
  const [datos, setDatos] = useState<RespuestaPagosCuota | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const recargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      setDatos(await apiFetch<RespuestaPagosCuota>(anio ? `/api/pagos?anio=${anio}` : '/api/pagos'));
    } catch {
      setError('No se pudieron cargar las cuotas');
    } finally {
      setCargando(false);
    }
  }, [anio]);

  useEffect(() => {
    recargar();
  }, [recargar]);

  // Actualiza solo la fila editada, sin recargar toda la tabla.
  async function actualizarCuota(id: string, { fechaPago, ...resto }: PagoCuotaActualizarInput) {
    const actualizada = await apiFetch<PagoCuotaConAlumno>(`/api/pagos/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ ...resto, ...(fechaPago ? { fechaPago } : {}) }),
    });
    setDatos((previo) =>
      previo ? { ...previo, cuotas: previo.cuotas.map((c) => (c.id === id ? actualizada : c)) } : previo,
    );
    return actualizada;
  }

  return { anio: datos?.anio ?? anio, cuotas: datos?.cuotas ?? [], cargando, error, actualizarCuota };
}
