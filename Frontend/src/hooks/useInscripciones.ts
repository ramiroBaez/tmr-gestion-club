import type { InscripcionConRelaciones } from '../types/inscripcion';
import type { InscripcionFormInput } from '../types/schemas/inscripcion.schema';
import { apiFetch } from './apiCliente';
import { useConsulta } from './useConsulta';

export function useInscripciones() {
  const { datos, cargando, error, recargar } = useConsulta<InscripcionConRelaciones[]>(
    '/api/inscripciones',
    'No se pudieron cargar las inscripciones',
  );

  async function crearInscripcion(inscripcion: InscripcionFormInput) {
    await apiFetch('/api/inscripciones', { method: 'POST', body: JSON.stringify(inscripcion) });
    await recargar();
  }

  async function actualizarInscripcion(id: string, inscripcion: InscripcionFormInput) {
    await apiFetch(`/api/inscripciones/${id}`, { method: 'PUT', body: JSON.stringify(inscripcion) });
    await recargar();
  }

  async function eliminarInscripcion(id: string) {
    await apiFetch(`/api/inscripciones/${id}`, { method: 'DELETE' });
    await recargar();
  }

  return { inscripciones: datos ?? [], cargando, error, crearInscripcion, actualizarInscripcion, eliminarInscripcion };
}
