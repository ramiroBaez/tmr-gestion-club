// En producción las rutas son relativas: Vercel reescribe /api/* hacia el backend (mismo origen para la cookie).
const URL_BASE_API = import.meta.env.VITE_API_URL ?? (import.meta.env.PROD ? '' : 'http://localhost:4000');

// Dirección completa de una ruta de la API, para usarla en una etiqueta <img>.
export const urlDeApi = (ruta: string) => `${URL_BASE_API}${ruta}`;

export class ErrorApi extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// El backend responde { error: "texto" } o, si falla la validación de zod, { error: { formErrors, fieldErrors } }.
function mensajeDeError(error: unknown): string {
  if (typeof error === 'string') return error;
  if (error && typeof error === 'object') {
    const { formErrors = [], fieldErrors = {} } = error as { formErrors?: string[]; fieldErrors?: Record<string, string[]> };
    const mensajes = [...formErrors, ...Object.values(fieldErrors).flat()];
    if (mensajes.length) return mensajes.join('. ');
  }
  return 'Ocurrió un error inesperado';
}

export async function apiFetch<T>(ruta: string, opciones: RequestInit = {}): Promise<T> {
  const respuesta = await fetch(`${URL_BASE_API}${ruta}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...opciones.headers },
    ...opciones,
  });

  if (!respuesta.ok) {
    const cuerpo = await respuesta.json().catch(() => ({}));
    throw new ErrorApi(respuesta.status, mensajeDeError(cuerpo.error));
  }

  if (respuesta.status === 204) {
    return undefined as T;
  }

  return respuesta.json() as Promise<T>;
}

// Pide un archivo a la API y lo guarda como una descarga común del navegador.
export async function descargarArchivo(ruta: string, cuerpo: unknown, nombreArchivo: string): Promise<void> {
  const respuesta = await fetch(`${URL_BASE_API}${ruta}`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
  if (!respuesta.ok) {
    const error = await respuesta.json().catch(() => ({}));
    throw new ErrorApi(respuesta.status, mensajeDeError(error.error));
  }

  const url = URL.createObjectURL(await respuesta.blob());
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombreArchivo;
  document.body.append(enlace);
  enlace.click();
  enlace.remove();
  // Con margen: si se libera enseguida, algunos navegadores cortan la descarga.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
