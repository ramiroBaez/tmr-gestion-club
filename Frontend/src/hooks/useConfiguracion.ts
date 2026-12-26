import { useCallback, useEffect, useState } from 'react';
import type { RespuestaConfiguracion } from '../types/configuracionGeneral';
import type { ConfiguracionGeneralFormInput, TransferenciaFormInput } from '../types/schemas/configuracionGeneral.schema';
import type { ConfiguracionAnualFormInput } from '../types/schemas/configuracionAnual.schema';
import { apiFetch } from './apiCliente';

export function useConfiguracion() {
  const [configuracion, setConfiguracion] = useState<RespuestaConfiguracion | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const recargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      setConfiguracion(await apiFetch<RespuestaConfiguracion>('/api/configuracion'));
    } catch {
      setError('No se pudo cargar la configuración');
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    recargar();
  }, [recargar]);

  async function guardarGeneral(datos: ConfiguracionGeneralFormInput) {
    setConfiguracion(
      await apiFetch<RespuestaConfiguracion>('/api/configuracion/general', {
        method: 'PUT',
        body: JSON.stringify(datos),
      }),
    );
  }

  async function guardarTransferencia(datos: TransferenciaFormInput) {
    setConfiguracion(
      await apiFetch<RespuestaConfiguracion>('/api/configuracion/transferencia', { method: 'PUT', body: JSON.stringify(datos) }),
    );
  }

  async function guardarAnual(anio: number, { descuentoFamiliarPorcentaje, ...resto }: ConfiguracionAnualFormInput) {
    setConfiguracion(
      await apiFetch<RespuestaConfiguracion>(`/api/configuracion/anual/${anio}`, {
        method: 'PUT',
        body: JSON.stringify({ ...resto, descuentoFamiliar: descuentoFamiliarPorcentaje / 100 }),
      }),
    );
  }

  return { configuracion, cargando, error, recargar, guardarGeneral, guardarTransferencia, guardarAnual };
}
