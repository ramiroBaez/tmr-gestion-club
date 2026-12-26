import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useLocation } from 'react-router-dom'
import { Boton } from '../components/elements/Boton'
import { CampoTexto } from '../components/elements/CampoTexto'
import { MensajeError } from '../components/elements/EstadoCarga'
import { RequisitoPassword } from '../components/elements/RequisitoPassword'
import { PantallaAcceso } from '../components/layout/PantallaAcceso'
import { LARGO_MINIMO_PASSWORD, REQUISITOS_PASSWORD } from '../constants/password.constants'
import { apiFetch, ErrorApi } from '../hooks/apiCliente'
import { restablecerPasswordSchema, type RestablecerPasswordInput } from '../types/schemas/recuperarPassword.schema'

// Se llega desde el enlace del correo: el token viene en el fragmento (#token=…), que no viaja al servidor.
export function RestablecerPasswordPage({ portal = false }: { portal?: boolean }) {
  const api = portal ? '/api/portal' : '/api/auth'
  const { hash } = useLocation()
  const token = new URLSearchParams(hash.slice(1)).get('token')
  const [listo, setListo] = useState(false)
  const [verPasswords, setVerPasswords] = useState(false)
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<RestablecerPasswordInput>({
    resolver: zodResolver(restablecerPasswordSchema),
    defaultValues: { passwordNueva: '', repetirPassword: '' },
  })
  const [nueva, repetir] = useWatch({ control, name: ['passwordNueva', 'repetirPassword'] })

  async function alEnviar({ passwordNueva }: RestablecerPasswordInput) {
    setErrorEnvio(null)
    try {
      await apiFetch(`${api}/restablecer-password`, { method: 'POST', body: JSON.stringify({ token, passwordNueva }) })
      setListo(true)
    } catch (error) {
      setErrorEnvio(error instanceof ErrorApi ? error.message : 'No se pudo cambiar la contraseña. Probá de nuevo.')
    }
  }

  // Si en este navegador había una sesión abierta, ya no vale: se descarta antes de ir a ingresar.
  async function irAIngresar() {
    await apiFetch(`${api}/logout`, { method: 'POST' }).catch(() => undefined)
    window.location.replace(portal ? '/portal/login' : '/login')
  }

  if (listo) {
    return (
      <PantallaAcceso portal={portal} titulo="Contraseña cambiada" descripcion="Ya podés ingresar con la nueva. Se cerraron las sesiones que tenías abiertas.">
        <Boton className="w-full" onClick={irAIngresar}>
          Ir a ingresar
        </Boton>
      </PantallaAcceso>
    )
  }

  const tipo = verPasswords ? 'text' : 'password'
  return (
    <PantallaAcceso portal={portal} titulo="Contraseña nueva" descripcion="Elegí la contraseña con la que vas a ingresar de ahora en más.">
      {token ? (
        <form onSubmit={handleSubmit(alEnviar)} noValidate>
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
          <ul id="requisitosPassword" className="mb-4 space-y-1.5">
            <RequisitoPassword texto={REQUISITOS_PASSWORD.LARGO} cumplido={nueva.length >= LARGO_MINIMO_PASSWORD} />
            <RequisitoPassword texto={REQUISITOS_PASSWORD.COINCIDEN} cumplido={repetir.length > 0 && repetir === nueva} />
          </ul>
          <label className="mb-5 flex items-center gap-2 text-sm text-gray-600 select-none" htmlFor="verPasswords">
            <input
              id="verPasswords"
              type="checkbox"
              className="h-4 w-4 rounded border-gray-300"
              checked={verPasswords}
              onChange={(e) => setVerPasswords(e.target.checked)}
            />
            Mostrar las contraseñas
          </label>
          {errorEnvio && <MensajeError mensaje={errorEnvio} />}
          <Boton type="submit" icono="lock_reset" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? 'Guardando…' : 'Cambiar contraseña'}
          </Boton>
        </form>
      ) : (
        <MensajeError mensaje="El enlace está incompleto. Abrilo de nuevo desde el correo o pedí otro." />
      )}
      <Link
        to={portal ? '/portal/olvide-password' : '/olvide-password'}
        className="mt-4 inline-flex min-h-9 items-center text-sm font-medium text-brand hover:text-brand-dark hover:underline"
      >
        Pedir un enlace nuevo
      </Link>
    </PantallaAcceso>
  )
}
