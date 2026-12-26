import type { ReactNode } from 'react';
import toro from '../../assets/toroTMR.png';
import { AvisoDemo } from '../elements/AvisoDemo';
import { Marca } from './Marca';

const ANIO_ACTUAL = new Date().getFullYear();

interface PantallaAccesoProps {
  titulo: string;
  descripcion: string;
  children: ReactNode;
  portal?: boolean; // portal de alumnos: cambia los textos de marca
}

// Marco de las pantallas sin sesión: ingresar y recuperar la contraseña.
const TEXTOS = {
  club: {
    leyenda: 'Gestión del club',
    lema: ['Todo el club,', 'en un solo lugar.'],
    bajada: 'Cuotas, clases, torneos, gastos y sueldos, con los mismos cálculos de siempre.',
    puntos: [
      ['payments', 'Cuotas al día'],
      ['trophy', 'Torneos e inscripciones'],
      ['request_quote', 'Cobros por WhatsApp'],
      ['monitoring', 'Resumen anual'],
    ],
  },
  portal: {
    leyenda: 'Portal de alumnos',
    lema: ['Tu año en el club,', 'siempre a mano.'],
    bajada: 'Mirá tus cuotas, clases y torneos, y enterate de lo que tenés pendiente.',
    puntos: [
      ['payments', 'Cuotas del año'],
      ['receipt_long', 'Lo que ya pagaste'],
      ['school', 'Clases sueltas'],
      ['trophy', 'Torneos'],
    ],
  },
};

export function PantallaAcceso({ titulo, descripcion, children, portal = false }: PantallaAccesoProps) {
  const textos = portal ? TEXTOS.portal : TEXTOS.club;
  return (
    <div className="flex min-h-screen bg-white">
      {/* Panel de marca (compu): azul marino del escudo con el toro de fondo. */}
      <aside className="relative hidden w-1/2 overflow-hidden bg-linear-to-br from-marino-800 via-marino-900 to-marino-950 lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
        {/* Grilla sutil tipo cancha + reflectores de color. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:linear-gradient(white_1px,transparent_1px),linear-gradient(90deg,white_1px,transparent_1px)] [background-size:48px_48px] [mask-image:linear-gradient(to_bottom,black,transparent_85%)]"
        />
        <div aria-hidden className="pointer-events-none absolute -top-32 -left-24 h-96 w-96 rounded-full bg-brand/30 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute right-0 bottom-0 h-80 w-80 rounded-full bg-acento/15 blur-3xl" />
        <img
          src={toro}
          alt=""
          aria-hidden
          className="pointer-events-none absolute -right-24 -bottom-16 w-[38rem] max-w-none opacity-25 mix-blend-luminosity [mask-image:radial-gradient(circle,black_45%,transparent_72%)]"
        />
        <div className="absolute inset-x-0 top-0 h-1 bg-linear-to-r from-acento via-brand to-marino-700" />
        <div className="relative">
          <Marca tamanio="grande" claro leyenda={textos.leyenda} />
        </div>
        <div className="relative max-w-md">
          <h2 className="font-display text-6xl leading-[0.95] font-bold tracking-wide text-white uppercase">
            {textos.lema[0]}
            <br />
            <span className="bg-linear-to-r from-acento to-acento-300 bg-clip-text text-transparent">{textos.lema[1]}</span>
          </h2>
          <p className="mt-5 text-base text-marino-200">{textos.bajada}</p>
          <ul className="mt-8 grid grid-cols-2 gap-3 text-sm text-marino-200">
            {textos.puntos.map(([icono, texto]) => (
              <li key={texto} className="flex items-center gap-2.5 rounded-xl bg-white/5 px-3 py-2.5 ring-1 ring-white/10 backdrop-blur-sm">
                <span aria-hidden className="material-symbols-outlined text-lg! text-acento">
                  {icono}
                </span>
                {texto}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-marino-300">© {ANIO_ACTUAL} TMR · {textos.leyenda}</p>
      </aside>

      <main className="relative flex flex-1 flex-col items-center justify-center bg-gray-50 px-6 py-12 sm:px-12 lg:bg-white">
        <div className="absolute inset-x-0 top-0">
          <AvisoDemo />
        </div>
        <div className="w-full max-w-sm animate-entrada">
          <div className="mb-10 flex justify-center lg:hidden">
            <Marca tamanio="grande" leyenda={textos.leyenda} />
          </div>
          <p className="text-xs font-semibold tracking-[0.18em] text-brand uppercase">{textos.leyenda}</p>
          <h1 className="mt-1 font-display text-4xl font-bold tracking-wide text-marino-900 uppercase">{titulo}</h1>
          <p className="mt-2 mb-8 text-sm text-gray-500">{descripcion}</p>
          {children}
        </div>
      </main>
    </div>
  );
}
