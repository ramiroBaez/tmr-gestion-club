import { useCallback } from 'react';
import { apiFetch } from './apiCliente';
import { useConsulta } from './useConsulta';
import type { CobroDelDia } from '../types/panel';
import { aPayloadRegistrarPago, type RegistrarPagoInput } from '../types/schemas/registrarPago.schema';

// Cobro de cuotas desde la página Cobrar (Admin y Ayudante): registrar el pago y, el mismo día,
// deshacer los propios. Lista los pagos registrados hoy (el Ayudante ve solo los suyos).
export function useCobros() {
  const { datos, cargando, error, recargar } = useConsulta<CobroDelDia[]>(
    '/api/pagos/cobros/hoy',
    'No se pudieron cargar los pagos de hoy',
  );

  const registrarPago = useCallback(
    async (cuotaId: string, datosPago: RegistrarPagoInput) => {
      await apiFetch(`/api/pagos/${cuotaId}/registrar-pago`, { method: 'POST', body: JSON.stringify(aPayloadRegistrarPago(datosPago)) });
      await recargar();
    },
    [recargar],
  );

  const deshacerPago = useCallback(
    async (cuotaId: string) => {
      await apiFetch(`/api/pagos/${cuotaId}/deshacer-pago`, { method: 'POST', body: '{}' });
      await recargar();
    },
    [recargar],
  );

  return { cobrosDeHoy: datos ?? [], cargando, error, registrarPago, deshacerPago };
}
