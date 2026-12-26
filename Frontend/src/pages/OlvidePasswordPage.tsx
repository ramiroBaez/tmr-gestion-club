import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { Boton } from '../components/elements/Boton'
import { CampoTexto } from '../components/elements/CampoTexto'
import { MensajeError } from '../components/elements/EstadoCarga'
import { PantallaAcceso } from '../components/layout/PantallaAcceso'
import { apiFetch, ErrorApi } from '../hooks/apiCliente'
import { olvidePasswordSchema, type OlvidePasswordInput } from '../types/schemas/recuperarPassword.schema'

// Pide el enlace para elegir una contraseña nueva. La respuesta es la misma exista o no la cuenta.
export function OlvidePasswordPage({ portal = false }: { portal?: boolean }) {
  const [mensaje, setMensaje] = useState<string | null>(null)
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<OlvidePasswordInput>({ resolver: zodResolver(olvidePasswordSchema), defaultValues: { email: '' } })

  async function alEnviar(datos: OlvidePasswordInput) {
    setErrorEnvio(null)
    try {
      const respuesta = await apiFetch<{ mensaje: string }>(`${portal ? '/api/portal' : '/api/auth'}/olvide-password`, { method: 'POST', body: JSON.stringify(datos) })
      setMensaje(respuesta.mensaje)
    } catch (error) {
      setErrorEnvio(error instanceof ErrorApi ? error.message : 'No se pudo enviar el pedido. Probá de nuevo.')
    }
  }

  return (
    <PantallaAcceso
      portal={portal}
      titulo={mensaje ? 'Revisá tu correo' : 'Recuperar contraseña'}
      descripcion={mensaje ?? 'Ingresá tu email y te mandamos un enlace para elegir una contraseña nueva.'}
    >
      {mensaje ? (
        <p role="status" className="mb-6 text-sm text-gray-600">
          El enlace vence en 30 minutos. Si no lo ves, fijate en correo no deseado.
        </p>
      ) : (
        <form onSubmit={handleSubmit(alEnviar)} noValidate>
          <CampoTexto id="email" etiqueta="Email" type="email" autoComplete="email" error={errors.email?.message} {...register('email')} />
          {errorEnvio && <MensajeError mensaje={errorEnvio} />}
          <Boton type="submit" icono="mail" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? 'Enviando…' : 'Enviar enlace'}
          </Boton>
        </form>
      )}
      <Link to={portal ? '/portal/login' : '/login'} className="mt-4 inline-flex min-h-9 items-center text-sm font-medium text-brand hover:text-brand-dark hover:underline">
        Volver a ingresar
      </Link>
    </PantallaAcceso>
  )
}
