import { apiFetch } from './apiCliente';
import { useConsulta } from './useConsulta';

// Lista editable "Categorías de edad" (hoja Precios por edad del Excel).
export function useCategoriasEdad() {
  const { datos, cargando, error, recargar } = useConsulta<string[]>(
    '/api/torneos/categorias-edad',
    'No se pudieron cargar las categorías de edad',
  );

  async function guardarCategorias(categorias: string[]) {
    await apiFetch('/api/torneos/categorias-edad', { method: 'PUT', body: JSON.stringify({ categorias }) });
    await recargar();
  }

  return { categorias: datos ?? [], cargando, error, guardarCategorias };
}
