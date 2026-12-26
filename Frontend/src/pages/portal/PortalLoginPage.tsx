import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, Navigate } from 'react-router-dom'
import { Boton } from '../../components/elements/Boton'
import { CampoTexto } from '../../components/elements/CampoTexto'
import { CargandoPagina } from '../../components/elements/CargandoPagina'
import { MensajeError } from '../../components/elements/EstadoCarga'
import { UsuariosDePrueba } from '../../components/elements/UsuariosDePrueba'
import { PantallaAcceso } from '../../components/layout/PantallaAcceso'
import { CUENTAS_PORTAL_DEMO, MODO_DEMO } from '../../constants/demo.constants'
import { ErrorApi } from '../../hooks/apiCliente'
import { usePortal } from '../../hooks/usePortal'
import { portalLoginSchema, type PortalLoginInput } from '../../types/schemas/portal.schema'

export function PortalLoginPage() {
  const { cuenta, cargando, iniciarSesion } = usePortal()
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<PortalLoginInput>({ resolver: zodResolver(portalLoginSchema), defaultValues: { email: '', password: '' } })

  if (cargando) return <CargandoPagina />
  if (cuenta) return <Navigate to="/portal" replace />

  async function alEnviar({ email, password }: PortalLoginInput) {
    setErrorEnvio(null)
    try {
      await iniciarSesion(email, password)
    } catch (error) {
      setErrorEnvio(error instanceof ErrorApi ? error.message : 'No se pudo ingresar. Probá de nuevo.')
    }
  }

  return (
    <PantallaAcceso portal titulo="Ingresar" descripcion="Usá el email y la contraseña con los que creaste tu cuenta.">
      <form onSubmit={handleSubmit(alEnviar)} noValidate>
        <CampoTexto id="email" etiqueta="Email" type="email" autoComplete="username" error={errors.email?.message} {...register('email')} />
        <CampoTexto id="password" etiqueta="Contraseña" type="password" autoComplete="current-password" error={errors.password?.message} {...register('password')} />
        {!MODO_DEMO && (
          <Link to="/portal/olvide-password" className="-mt-2 mb-4 inline-flex min-h-9 items-center text-sm font-medium text-brand hover:text-brand-dark hover:underline">
            Olvidé mi contraseña
          </Link>
        )}
        {errorEnvio && <MensajeError mensaje={errorEnvio} />}
        <Boton type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? 'Ingresando…' : 'Ingresar'}
        </Boton>
      </form>
      <p className="mt-6 text-sm text-pretty text-gray-500">¿Todavía no tenés cuenta? Pedile la invitación al club: te llega un enlace para crearla.</p>
      <UsuariosDePrueba
        usuarios={CUENTAS_PORTAL_DEMO}
        alUsar={(demo) => {
          setValue('email', demo.nombreUsuario)
          setValue('password', demo.password)
        }}
      />
    </PantallaAcceso>
  )
}
