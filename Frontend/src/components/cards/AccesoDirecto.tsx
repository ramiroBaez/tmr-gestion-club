import { useState } from 'react'
import { useAccesoDirecto } from '../../hooks/useAccesoDirecto'
import { Boton } from '../elements/Boton'
import { ModalBase } from '../modals/ModalBase'

const PASOS = {
  ios: ['Abrí esta página en Safari.', 'Tocá Compartir: el cuadrado con una flecha hacia arriba.', 'Elegí "Agregar a inicio" y confirmá.', 'La primera vez que lo abras, ingresá con tu email y tu contraseña.'],
  android: ['Tocá el menú del navegador (los tres puntos).', 'Elegí "Agregar a la pantalla principal" o "Instalar".', 'Confirmá. El escudo queda entre tus aplicaciones.'],
}

const TEXTOS = {
  portal: { clave: 'tmr-portal-instalar-descartado', titulo: 'Tené el portal a mano', enlace: 'Agregar el portal a la pantalla de inicio' },
  club: { clave: 'tmr-gestion-instalar-descartado', titulo: 'Tené la gestión del club a mano', enlace: 'Agregar acceso directo' },
}

const CLASES_ENLACE = {
  pie: 'mt-8 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-brand-dark hover:underline',
  menu: 'mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-marino-200 ring-1 ring-white/10 transition-colors hover:bg-white/10 hover:text-white',
}

function leerDescartado(clave: string) {
  try {
    return localStorage.getItem(clave) === '1'
  } catch {
    return false // navegación privada sin almacenamiento
  }
}

interface AccesoDirectoProps {
  sitio: keyof typeof TEXTOS
  // La tarjeta se puede descartar; el enlace del pie (portal) o del menú (club) queda siempre.
  lugar?: 'tarjeta' | keyof typeof CLASES_ENLACE
}

// Ofrece dejar el portal o la página del club como ícono en el celular o la compu.
export function AccesoDirecto({ sitio, lugar = 'tarjeta' }: AccesoDirectoProps) {
  const { clave, titulo, enlace } = TEXTOS[sitio]
  const { modo, instalar } = useAccesoDirecto()
  const [descartado, setDescartado] = useState(() => leerDescartado(clave))
  const [verPasos, setVerPasos] = useState(false)
  if (!modo || (descartado && lugar === 'tarjeta')) return null

  const empezar = () => (modo === 'boton' ? void instalar() : setVerPasos(true))
  function descartar() {
    setDescartado(true)
    try {
      localStorage.setItem(clave, '1')
    } catch {
      // sin almacenamiento se vuelve a ofrecer la próxima vez
    }
  }

  return (
    <>
      {lugar !== 'tarjeta' ? (
        <button type="button" onClick={empezar} className={CLASES_ENLACE[lugar]}>
          <span aria-hidden className={`material-symbols-outlined ${lugar === 'menu' ? 'text-base!' : ''}`}>
            add_to_home_screen
          </span>
          {enlace}
        </button>
      ) : (
        <section
          aria-label="Acceso directo"
          className={`flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl bg-white p-4 shadow-tarjeta ring-1 ring-gray-200 sm:px-6 ${sitio === 'portal' ? 'mb-10' : 'mb-6'}`}
        >
          <img src="/icono-192.png" alt="" className="h-12 w-12" />
          <div className="min-w-0 flex-1 basis-48">
            <h2 className="font-semibold text-marino-900">{titulo}</h2>
            <p className="text-sm text-gray-600">Agregá el acceso directo y entrá como si fuera una aplicación.</p>
          </div>
          <div className="flex gap-2">
            <Boton variante="secundario" onClick={descartar}>
              Ahora no
            </Boton>
            <Boton icono="add_to_home_screen" onClick={empezar}>
              Agregar
            </Boton>
          </div>
        </section>
      )}
      <ModalBase titulo="Agregar a inicio" abierto={verPasos} alCerrar={() => setVerPasos(false)}>
        <ol className="list-decimal space-y-3 pl-5 text-sm text-gray-700 marker:font-semibold marker:text-brand-dark">
          {PASOS[modo === 'ios' ? 'ios' : 'android'].map((paso) => (
            <li key={paso}>{paso}</li>
          ))}
        </ol>
        <div className="mt-6 flex justify-end">
          <Boton onClick={() => setVerPasos(false)}>Entendido</Boton>
        </div>
      </ModalBase>
    </>
  )
}
