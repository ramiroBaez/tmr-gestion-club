import type { Alumno } from '../types/alumno';
import type { DetalleAlumno } from '../types/detalleAlumno';
import { aPayloadAlumno, type AlumnoFormInput } from '../types/schemas/alumno.schema';
import { aPayloadRegistrarPago, type RegistrarPagoInput } from '../types/schemas/registrarPago.schema';
import { apiFetch } from './apiCliente';
import { useConsulta } from './useConsulta';

export function useDetalleAlumno(id: string, anio: number | null) {
  const consulta = useConsulta<DetalleAlumno>(
    `/api/alumnos/${id}/detalle${anio ? `?anio=${anio}` : ''}`,
    'No se pudo cargar la ficha del alumno',
  );

  async function registrarPago(cuotaId: string, datos: RegistrarPagoInput) {
    await apiFetch(`/api/pagos/${cuotaId}/registrar-pago`, { method: 'POST', body: JSON.stringify(aPayloadRegistrarPago(datos)) });
    await consulta.recargar();
  }

  async function actualizarAlumno(datos: AlumnoFormInput) {
    await apiFetch<Alumno>(`/api/alumnos/${id}`, { method: 'PUT', body: JSON.stringify(aPayloadAlumno(datos)) });
    await consulta.recargar();
  }

  return { ...consulta, registrarPago, actualizarAlumno };
}
