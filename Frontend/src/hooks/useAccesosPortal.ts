import type { TipoVinculoPortal } from '../constants/tipoVinculoPortal.constants';
import type { AccesosDelAlumno, InvitacionCreada } from '../types/portal';
import { apiFetch } from './apiCliente';
import { useConsulta } from './useConsulta';

export function useAccesosPortal(alumnoId: string) {
  const consulta = useConsulta<AccesosDelAlumno>(`/api/accesos-portal/alumnos/${alumnoId}`, 'No se pudieron cargar los accesos al portal');

  async function invitar(tipo: TipoVinculoPortal) {
    const invitacion = await apiFetch<InvitacionCreada>(`/api/accesos-portal/alumnos/${alumnoId}/invitaciones`, {
      method: 'POST',
      body: JSON.stringify({ tipo }),
    });
    await consulta.recargar();
    return invitacion;
  }

  async function borrar(que: 'vinculos' | 'invitaciones', id: string) {
    await apiFetch(`/api/accesos-portal/${que}/${id}`, { method: 'DELETE' });
    await consulta.recargar();
  }

  return { ...consulta, invitar, quitarAcceso: (id: string) => borrar('vinculos', id), anularInvitacion: (id: string) => borrar('invitaciones', id) };
}
