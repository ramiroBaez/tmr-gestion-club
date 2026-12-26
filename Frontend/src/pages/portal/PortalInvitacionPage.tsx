import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Boton } from '../../components/elements/Boton'
import { CampoTexto } from '../../components/elements/CampoTexto'
import { CargandoPagina } from '../../components/elements/CargandoPagina'
import { MensajeError } from '../../components/elements/EstadoCarga'
import { RequisitoPassword } from '../../components/elements/RequisitoPassword'
import { PantallaAcceso } from '../../components/layout/PantallaAcceso'
import { LARGO_MINIMO_PASSWORD, REQUISITOS_PASSWORD } from '../../constants/password.constants'
import { TIPOS_VINCULO_PORTAL, type TipoVinculoPortal } from '../../constants/tipoVinculoPortal.constants'
import { apiFetch, ErrorApi } from '../../hooks/apiCliente'
import { usePortal } from '../../hooks/usePortal'
import { crearInvitacionSchema, type ActivarInvitacionInput } from '../../types/schemas/portal.schema'

interface Invitacion {
  nombreAlumno: string
  tipo: TipoVinculoPortal
}

const ENLACE_INCOMPLETO = 'El enlace está incompleto. Abrilo de nuevo desde el mensaje que te mandó el club.'

// Se llega desde el enlace de la invitación: el token viene en el fragmento (#token=…), que no viaja al servidor.
export function PortalInvitacionPage() {
  const { hash } = useLocation()
  const token = new URLSearchParams(hash.slice(1)).get('token')
  const [invitacion, setInvitacion] = useState<Invitacion | null>(null)
  const [error, setError] = useState<string | null>(token ? null : ENLACE_INCOMPLETO)

  useEffect(() => {
    if (!token) return
    apiFetch<Invitacion>('/api/portal/invitacion', { method: 'POST', body: JSON.stringify({ token }) })
      .then(setInvitacion)
      .catch((e: unknown) => setError(e instanceof ErrorApi ? e.message : 'No se pudo abrir la invitación. Revisá tu conexión y probá de nuevo.'))
  }, [token])

  if (invitacion && token) return <FormularioInvitacion token={token} invitacion={invitacion} />
  if (!error) return <CargandoPagina />
  return (
    <PantallaAcceso portal titulo="Invitación" descripcion="No pudimos abrir tu invitación.">
      <MensajeError mensaje={error} />
      <Link to="/portal/login" className="inline-flex min-h-9 items-center text-sm font-medium text-brand hover:text-brand-dark hover:underline">
        Ya tengo cuenta: ingresar
      </Link>
    </PantallaAcceso>
  )
}

function FormularioInvitacion({ token, invitacion }: { token: string; invitacion: Invitacion }) {
  const { activarInvitacion } = usePortal()
  const navigate = useNavigate()
  const esTutor = invitacion.tipo === TIPOS_VINCULO_PORTAL.TUTOR
  const schema = useMemo(() => crearInvitacionSchema(esTutor), [esTutor])
  const [verPassword, setVerPassword] = useState(false)
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<ActivarInvitacionInput>({ resolver: zodResolver(schema), defaultValues: { nombre: '', email: '', repetirEmail: '', password: '' } })
  const password = useWatch({ control, name: 'password' })

  async function alEnviar(datos: ActivarInvitacionInput) {
    setErrorEnvio(null)
    try {
      await activarInvitacion({ token, email: datos.email, password: datos.password, ...(esTutor ? { nombre: datos.nombre } : {}) })
      navigate('/portal', { replace: true })
    } catch (e) {
      setErrorEnvio(e instanceof ErrorApi ? e.message : 'No se pudo crear la cuenta. Probá de nuevo.')
    }
  }

  return (
    <PantallaAcceso
      portal
      titulo="Creá tu cuenta"
      descripcion={esTutor ? `Para seguir las cuotas, clases y torneos de ${invitacion.nombreAlumno}.` : `Esta cuenta es para ${invitacion.nombreAlumno}.`}
    >
      <form onSubmit={handleSubmit(alEnviar)} noValidate>
        {esTutor && (
          <p className="mb-5 rounded-lg bg-brand-50 px-3 py-2.5 text-sm text-marino-800">
            ¿Ya tenés cuenta por otro hijo? Poné el mismo email y la misma contraseña, y se suma a esa cuenta.
          </p>
        )}
        {esTutor && <CampoTexto id="nombre" etiqueta="Tu nombre" autoComplete="name" error={errors.nombre?.message} {...register('nombre')} />}
        <CampoTexto id="email" etiqueta="Tu email" type="email" autoComplete="email" error={errors.email?.message} {...register('email')} />
        <CampoTexto id="repetirEmail" etiqueta="Repetí tu email" type="email" autoComplete="email" error={errors.repetirEmail?.message} {...register('repetirEmail')} />
        <CampoTexto
          id="password"
          etiqueta="Contraseña"
          type={verPassword ? 'text' : 'password'}
          autoComplete="new-password"
          aria-describedby="requisitosPassword"
          error={errors.password?.message}
          {...register('password')}
        />
        <ul id="requisitosPassword" className="mb-4">
          <RequisitoPassword texto={REQUISITOS_PASSWORD.LARGO} cumplido={password.length >= LARGO_MINIMO_PASSWORD} />
        </ul>
        <label className="mb-5 flex items-center gap-2 text-sm text-gray-600 select-none" htmlFor="verPassword">
          <input id="verPassword" type="checkbox" className="h-4 w-4 rounded border-gray-300" checked={verPassword} onChange={(e) => setVerPassword(e.target.checked)} />
          Mostrar la contraseña
        </label>
        {errorEnvio && <MensajeError mensaje={errorEnvio} />}
        <Boton type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? 'Creando…' : 'Crear mi cuenta'}
        </Boton>
      </form>
    </PantallaAcceso>
  )
}
