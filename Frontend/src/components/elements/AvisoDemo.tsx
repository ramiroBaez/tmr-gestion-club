import { MODO_DEMO } from '../../constants/demo.constants';

export function AvisoDemo() {
  if (!MODO_DEMO) return null;
  return (
    <p role="note" className="bg-amber-100 px-4 py-1.5 text-center text-xs font-semibold text-amber-900">
      Versión demo – datos ficticios
    </p>
  );
}
