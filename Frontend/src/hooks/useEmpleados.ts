import { useCallback, useEffect, useState } from 'react';
import type { Empleado } from '../types/empleado';
import type { EmpleadoFormInput } from '../types/schemas/empleado.schema';
import { apiFetch } from './apiCliente';

export function useEmpleados() {
  const [empleados, setEmpleados] = useState<Empleado[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const recargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const datos = await apiFetch<Empleado[]>('/api/empleados');
      setEmpleados(datos);
    } catch {
      setError('No se pudieron cargar los empleados');
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    recargar();
  }, [recargar]);

  async function crearEmpleado(datos: EmpleadoFormInput) {
    await apiFetch<Empleado>('/api/empleados', { method: 'POST', body: JSON.stringify(datos) });
    await recargar();
  }

  async function actualizarEmpleado(id: string, datos: EmpleadoFormInput) {
    await apiFetch<Empleado>(`/api/empleados/${id}`, { method: 'PUT', body: JSON.stringify(datos) });
    await recargar();
  }

  async function eliminarEmpleado(id: string) {
    await apiFetch<void>(`/api/empleados/${id}`, { method: 'DELETE' });
    await recargar();
  }

  return { empleados, cargando, error, crearEmpleado, actualizarEmpleado, eliminarEmpleado };
}
