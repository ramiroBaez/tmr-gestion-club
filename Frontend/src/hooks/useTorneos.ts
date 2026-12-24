import type { TorneoConResumen } from '../types/torneo';
import type { TorneoFormInput } from '../types/schemas/torneo.schema';
import { apiFetch } from './apiCliente';
import { useConsulta } from './useConsulta';

export function useTorneos() {
  const { datos, cargando, error, recargar } = useConsulta<TorneoConResumen[]>('/api/torneos', 'No se pudieron cargar los torneos');

  async function crearTorneo(torneo: TorneoFormInput) {
    await apiFetch('/api/torneos', { method: 'POST', body: JSON.stringify(torneo) });
    await recargar();
  }

  async function actualizarTorneo(id: string, torneo: TorneoFormInput) {
    await apiFetch(`/api/torneos/${id}`, { method: 'PUT', body: JSON.stringify(torneo) });
    await recargar();
  }

  async function eliminarTorneo(id: string) {
    await apiFetch(`/api/torneos/${id}`, { method: 'DELETE' });
    await recargar();
  }

  return { torneos: datos ?? [], cargando, error, recargar, crearTorneo, actualizarTorneo, eliminarTorneo };
}
