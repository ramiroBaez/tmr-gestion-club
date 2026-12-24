import { useCallback, useEffect, useState } from 'react';
import type { Alumno } from '../types/alumno';
import { aPayloadAlumno, type AlumnoFormInput } from '../types/schemas/alumno.schema';
import { apiFetch } from './apiCliente';

export function useAlumnos() {
  const [alumnos, setAlumnos] = useState<Alumno[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const recargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const datos = await apiFetch<Alumno[]>('/api/alumnos');
      setAlumnos(datos);
    } catch {
      setError('No se pudieron cargar los alumnos');
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    recargar();
  }, [recargar]);

  async function crearAlumno(datos: AlumnoFormInput) {
    await apiFetch<Alumno>('/api/alumnos', { method: 'POST', body: JSON.stringify(aPayloadAlumno(datos)) });
    await recargar();
  }

  async function actualizarAlumno(id: string, datos: AlumnoFormInput) {
    await apiFetch<Alumno>(`/api/alumnos/${id}`, { method: 'PUT', body: JSON.stringify(aPayloadAlumno(datos)) });
    await recargar();
  }

  async function eliminarAlumno(id: string) {
    await apiFetch<void>(`/api/alumnos/${id}`, { method: 'DELETE' });
    await recargar();
  }

  return { alumnos, cargando, error, crearAlumno, actualizarAlumno, eliminarAlumno };
}
