import { createContext, useCallback, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Boton } from '../components/elements/Boton';
import { ModalBase } from '../components/modals/ModalBase';

export interface PedidoConfirmacion {
  titulo: string;
  mensaje: string;
  textoConfirmar: string; // el botón dice lo que va a pasar ("Eliminar", "Dar de baja")
  tono?: 'destructivo' | 'positivo'; // por defecto, destructivo (botón rojo)
}

export interface AvisosContextValor {
  avisar: (texto: string) => void; // cartelito verde que se va solo: confirma lo que se acaba de hacer
  confirmar: (pedido: PedidoConfirmacion) => Promise<boolean>; // reemplaza al window.confirm del navegador
}

export const AvisosContext = createContext<AvisosContextValor | undefined>(undefined);

const DURACION_MS = 3500;

export function AvisosProvider({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<{ id: number; texto: string }[]>([]);
  const [pedido, setPedido] = useState<PedidoConfirmacion | null>(null);
  const responder = useRef<((acepta: boolean) => void) | null>(null);
  const proximoId = useRef(0);

  const avisar = useCallback((texto: string) => {
    const id = proximoId.current++;
    setAvisos((actuales) => [...actuales.slice(-2), { id, texto }]);
    setTimeout(() => setAvisos((actuales) => actuales.filter((a) => a.id !== id)), DURACION_MS);
  }, []);

  const confirmar = useCallback((nuevo: PedidoConfirmacion) => {
    responder.current?.(false); // si había otra pregunta abierta, queda cancelada
    setPedido(nuevo);
    return new Promise<boolean>((resolver) => {
      responder.current = resolver;
    });
  }, []);

  const cerrar = useCallback((acepta: boolean) => {
    responder.current?.(acepta);
    responder.current = null;
    setPedido(null);
  }, []);
  const cancelar = useCallback(() => cerrar(false), [cerrar]);

  return (
    <AvisosContext.Provider value={{ avisar, confirmar }}>
      {children}
      <ModalBase titulo={pedido?.titulo ?? ''} abierto={pedido !== null} alCerrar={cancelar}>
        <p className="text-sm text-pretty text-gray-600">{pedido?.mensaje}</p>
        <div className="mt-6 flex justify-end gap-2">
          <Boton variante="secundario" autoFocus onClick={cancelar}>
            Cancelar
          </Boton>
          <Boton variante={pedido?.tono === 'positivo' ? 'primario' : 'destructivo'} onClick={() => cerrar(true)}>
            {pedido?.textoConfirmar}
          </Boton>
        </div>
      </ModalBase>
      {createPortal(
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 bottom-4 z-60 flex flex-col items-center gap-2 px-4 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:items-end"
        >
          {avisos.map((aviso) => (
            <p
              key={aviso.id}
              className="flex items-center gap-2.5 rounded-xl bg-marino-900 py-3 pr-4 pl-3 text-sm font-medium text-white shadow-elevada transition duration-200 ease-out starting:translate-y-3 starting:opacity-0"
            >
              <span aria-hidden className="material-symbols-outlined text-xl! text-acento">
                check_circle
              </span>
              {aviso.texto}
            </p>
          ))}
        </div>,
        document.body,
      )}
    </AvisosContext.Provider>
  );
}
