import { useEffect, useSyncExternalStore } from 'react';

// Chrome y Edge avisan con este evento que la página se puede instalar (no está en los tipos de TypeScript).
interface EventoInstalar extends Event {
  prompt: () => Promise<unknown>;
}

// 'boton': el navegador abre su propia ventana. 'ios' / 'android': hay que explicar los pasos a mano.
export type ModoInstalar = 'boton' | 'ios' | 'android' | null;

let evento: EventoInstalar | null = null;
const oyentes = new Set<() => void>();
const actualizar = (nuevo: EventoInstalar | null) => {
  evento = nuevo;
  oyentes.forEach((avisar) => avisar());
};
// Se escucha desde que carga la página: el evento puede llegar antes de que se dibuje el portal.
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); // el botón lo muestra el portal
  actualizar(e as EventoInstalar);
});
window.addEventListener('appinstalled', () => actualizar(null));

const suscribir = (avisar: () => void) => {
  oyentes.add(avisar);
  return () => void oyentes.delete(avisar);
};

function modoActual(): ModoInstalar {
  const yaInstalada = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
  if (yaInstalada) return null;
  if (evento) return 'boton';
  // El iPad se presenta como una Mac, pero es táctil.
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) return 'ios';
  return /Android/.test(navigator.userAgent) ? 'android' : null;
}

export function useInstalarPortal() {
  const modo = useSyncExternalStore(suscribir, modoActual);
  async function instalar() {
    const actual = evento;
    actualizar(null); // cada evento sirve una sola vez
    await actual?.prompt();
  }
  return { modo, instalar };
}

// El manifiesto se enlaza solo mientras se está en el portal: así el acceso directo abre /portal, y las páginas
// del club no se ofrecen para instalar.
export function useManifiestoPortal() {
  useEffect(() => {
    const enlace = document.createElement('link');
    enlace.rel = 'manifest';
    enlace.href = '/portal.webmanifest';
    document.head.append(enlace);
    return () => enlace.remove();
  }, []);
}
