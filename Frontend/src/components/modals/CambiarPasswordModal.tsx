import { zodResolver } from '@hookform/resolvers/zod'
import { useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { LARGO_MINIMO_PASSWORD, REQUISITOS_PASSWORD } from '../../constants/password.constants'
import { ErrorApi } from '../../hooks/apiCliente'
import { useAuth } from '../../hooks/useAuth'
import { crearCambiarPasswordSchema, type CambiarPasswordInput } from '../../types/schemas/cambiarPassword.schema'
import { Boton } from '../elements/Boton'
import { CampoTexto } from '../elements/CampoTexto'
import { ModalBase } from './ModalBase'

interface CambiarPasswordModalProps {
  abierto: boolean
  alCerrar: () => void
}

const VALORES_VACIOS: CambiarPasswordInput = { passwordActual: '', passwordNueva: '', repetirPassword: '' }

// Requisito con tilde verde cuando se cumple (se actualiza mientras se escribe).
function Requisito({ cumplido, texto }: { cumplido: boolean; texto: string }) {
  return (
    <li className={`flex items-center gap-2 text-sm ${cumplido ? 'text-emerald-700' : 'text-gray-500'}`}>
      <span aria-hidden className={`material-symbols-outlined text-lg! ${cumplido ? 'text-emerald-600' : 'text-gray-300'}`}>
        {cumplido ? 'check_circle' : 'radio_button_unchecked'}
      </span>
      {texto}
      <span className="sr-only">{cumplido ? '(cumplido)' : '(falta)'}</span>
    </li>
  )
}

// Cambiar mi contraseña: cada persona pone la suya y solo ella la sabe.
export function CambiarPasswordModal({ abierto, alCerrar }: CambiarPasswordModalProps) {
  const { usuario, cambiarPassword } = useAuth()
  const nombreUsuario = usuario?.nombreUsuario ?? ''
  const schema = useMemo(() => crearCambiarPasswordSchema(nombreUsuario), [nombreUsuario])
  const [verPasswords, setVerPasswords] = useState(false)
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null)
  const [listo, setListo] = useState(false)

  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors, isSubmitting },
  } = useForm<CambiarPasswordInput>({ resolver: zodResolver(schema), defaultValues: VALORES_VACIOS })
  const [actual, nueva, repetir] = useWatch({ control, name: ['passwordActual', 'passwordNueva', 'repetirPassword'] })

  const requisitos = [
    { texto: REQUISITOS_PASSWORD.LARGO, cumplido: nueva.length >= LARGO_MINIMO_PASSWORD },
    {
      texto: REQUISITOS_PASSWORD.SIN_USUARIO,
      cumplido: nueva.length > 0 && !nueva.toLowerCase().includes(nombreUsuario.toLowerCase()),
    },
    { texto: REQUISITOS_PASSWORD.DISTINTA, cumplido: nueva.length > 0 && nueva !== actual },
    { texto: REQUISITOS_PASSWORD.COINCIDEN, cumplido: repetir.length > 0 && repetir === nueva },
  ]

  function cerrar() {
    reset(VALORES_VACIOS)
    setErrorEnvio(null)
    setListo(false)
    setVerPasswords(false)
    alCerrar()
  }

  async function alEnviar(datos: CambiarPasswordInput) {
    setErrorEnvio(null)
    try {
      await cambiarPassword(datos.passwordActual, datos.passwordNueva)
      reset(VALORES_VACIOS)
      setListo(true)
    } catch (error) {
      setErrorEnvio(error instanceof ErrorApi ? error.message : 'No se pudo cambiar la contraseña')
    }
  }

  const tipo = verPasswords ? 'text' : 'password'

  return (
    <ModalBase titulo="Cambiar contraseña" abierto={abierto} alCerrar={cerrar}>
      {listo ? (
        <div className="flex flex-col items-center gap-3 py-2 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
            <span aria-hidden className="material-symbols-outlined text-3xl!">
              lock_reset
            </span>
          </span>
          <p className="font-semibold text-marino-900">Listo, tu contraseña cambió.</p>
          <p className="text-sm text-gray-500">
            Seguís con la sesión abierta acá. Si estabas conectado en otro celular o computadora, ahí vas a tener que volver a
            entrar con la contraseña nueva.
          </p>
          <Boton className="mt-2" onClick={cerrar}>
            Entendido
          </Boton>
        </div>
      ) : (
        <form onSubmit={handleSubmit(alEnviar)} noValidate>
          {/* Campo oculto con el usuario: los gestores de contraseñas lo usan para guardar la nueva en la cuenta correcta. */}
          <input type="text" name="username" autoComplete="username" value={nombreUsuario} readOnly hidden />
          <CampoTexto
            id="passwordActual"
            etiqueta="Contraseña actual"
            type={tipo}
            autoComplete="current-password"
            error={errors.passwordActual?.message}
            {...register('passwordActual')}
          />
          <CampoTexto
            id="passwordNueva"
            etiqueta="Contraseña nueva"
            type={tipo}
            autoComplete="new-password"
            aria-describedby="requisitosPassword"
            error={errors.passwordNueva?.message}
            {...register('passwordNueva')}
          />
          <CampoTexto
            id="repetirPassword"
            etiqueta="Repetir la contraseña nueva"
            type={tipo}
            autoComplete="new-password"
            error={errors.repetirPassword?.message}
            {...register('repetirPassword')}
          />

          <div id="requisitosPassword" className="mb-4 rounded-xl bg-gray-50 p-3.5 ring-1 ring-gray-200 ring-inset">
            <p className="mb-2 text-xs font-semibold tracking-wide text-gray-500 uppercase">La contraseña nueva tiene que tener</p>
            <ul className="space-y-1.5">
              {requisitos.map((r) => (
                <Requisito key={r.texto} {...r} />
              ))}
            </ul>
            <p className="mt-2.5 text-xs text-gray-500">
              Tip: una frase de 3 o 4 palabras es fácil de recordar y difícil de adivinar (ej. "pelota-cancha-martes-92").
            </p>
          </div>

          <label className="mb-4 flex items-center gap-2 text-sm text-gray-600 select-none" htmlFor="verPasswords">
            <input
              id="verPasswords"
              type="checkbox"
              className="h-4 w-4 rounded border-gray-300"
              checked={verPasswords}
              onChange={(e) => setVerPasswords(e.target.checked)}
            />
            Mostrar las contraseñas
          </label>

          {errorEnvio && (
            <p role="alert" className="mb-3 text-sm font-medium text-red-600">
              {errorEnvio}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Boton variante="secundario" onClick={cerrar}>
              Cancelar
            </Boton>
            <Boton type="submit" icono="lock_reset" disabled={isSubmitting}>
              {isSubmitting ? 'Cambiando…' : 'Cambiar contraseña'}
            </Boton>
          </div>
        </form>
      )}
    </ModalBase>
  )
}
