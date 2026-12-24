import type { PrecioPorEdadConTorneo } from '../types/precioPorEdad';
import type { PrecioPorEdadFormInput } from '../types/schemas/precioPorEdad.schema';
import { apiFetch } from './apiCliente';
import { useConsulta } from './useConsulta';

export function usePreciosEdad() {
  const { datos, cargando, error, recargar } = useConsulta<PrecioPorEdadConTorneo[]>(
    '/api/torneos/precios-edad',
    'No se pudieron cargar los precios por edad',
  );

  async function crearPrecio(precio: PrecioPorEdadFormInput) {
    await apiFetch('/api/torneos/precios-edad', { method: 'POST', body: JSON.stringify(precio) });
    await recargar();
  }

  async function actualizarPrecio(id: string, precio: PrecioPorEdadFormInput) {
    await apiFetch(`/api/torneos/precios-edad/${id}`, { method: 'PUT', body: JSON.stringify(precio) });
    await recargar();
  }

  async function eliminarPrecio(id: string) {
    await apiFetch(`/api/torneos/precios-edad/${id}`, { method: 'DELETE' });
    await recargar();
  }

  return { precios: datos ?? [], cargando, error, crearPrecio, actualizarPrecio, eliminarPrecio };
}
