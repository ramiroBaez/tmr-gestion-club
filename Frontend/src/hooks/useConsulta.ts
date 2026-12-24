import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from './apiCliente';

// GET de solo lectura (vistas derivadas: Panel, Cobrar, Resumen anual). Se vuelve a pedir cuando
// cambia la ruta (ej. al elegir otro mes o año).
export function useConsulta<T>(ruta: string, mensajeError: string) {
  const [datos, setDatos] = useState<T | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const recargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      setDatos(await apiFetch<T>(ruta));
    } catch {
      setError(mensajeError);
    } finally {
      setCargando(false);
    }
  }, [ruta, mensajeError]);

  useEffect(() => {
    recargar();
  }, [recargar]);

  return { datos, cargando, error, recargar };
}
