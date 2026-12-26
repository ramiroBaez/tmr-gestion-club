import { useState } from 'react'
import { useInstalarPortal } from '../../hooks/useInstalarPortal'
import { Boton } from '../elements/Boton'
import { ModalBase } from '../modals/ModalBase'

const CLAVE_DESCARTADO = 'tmr-portal-instalar-descartado'

const PASOS = {
  ios: ['Abrí esta página en Safari.', 'Tocá Compartir: el cuadrado con una flecha hacia arriba.', 'Elegí "Agregar a inicio" y confirmá.', 'La primera vez que lo abras, ingresá con tu email y tu contraseña.'],
  android: ['Tocá el menú del navegador (los tres puntos).', 'Elegí "Agregar a la pantalla principal" o "Instalar".', 'Confirmá. El escudo queda entre tus aplicaciones.'],
}

function leerDescartado() {
  try {
    return localStorage.getItem(CLAVE_DESCARTADO) === '1'
  } catch {
    return false // navegación privada sin almacenamiento
  }
}

// Ofrece dejar el portal como ícono en el celular o la compu. Si se descarta, queda un enlace al pie (`enPie`).
export function InstalarPortal({ enPie = false }: { enPie?: boolean }) {
  const { modo, instalar } = useInstalarPortal()
  const [descartado, setDescartado] = useState(leerDescartado)
  const [verPasos, setVerPasos] = useState(false)
  if (!modo || (descartado && !enPie)) return null

  const empezar = () => (modo === 'boton' ? void instalar() : setVerPasos(true))
  function descartar() {
    setDescartado(true)
    try {
      localStorage.setItem(CLAVE_DESCARTADO, '1')
    } catch {
      // sin almacenamiento se vuelve a ofrecer la próxima vez
    }
  }

  return (
    <>
      {enPie ? (
        <button type="button" onClick={empezar} className="mt-8 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-brand-dark hover:underline">
          <span aria-hidden className="material-symbols-outlined">
            add_to_home_screen
          </span>
          Agregar el portal a la pantalla de inicio
        </button>
      ) : (
        <section aria-label="Acceso directo" className="mb-10 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl bg-white p-4 shadow-tarjeta ring-1 ring-gray-200 sm:px-6">
          <img src="/icono-192.png" alt="" className="h-12 w-12" />
          <div className="min-w-0 flex-1 basis-48">
            <h2 className="font-semibold text-marino-900">Tené el portal a mano</h2>
            <p className="text-sm text-gray-600">Agregalo a tu pantalla de inicio y abrilo como una aplicación.</p>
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
