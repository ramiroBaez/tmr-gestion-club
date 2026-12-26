import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { LARGO_MINIMO_PASSWORD } from '../../constants/password.constants'
import { NOMBRES_ROL, ROLES_USUARIO, VALORES_ROL_USUARIO } from '../../constants/rolUsuario.constants'
import { ErrorApi } from '../../hooks/apiCliente'
import type { Usuario } from '../../types/usuario'
import { crearUsuarioFormSchema, type UsuarioFormInput } from '../../types/schemas/usuario.schema'
import { Boton } from '../elements/Boton'
import { CampoSelect } from '../elements/CampoSelect'
import { CampoTexto } from '../elements/CampoTexto'
import { ModalBase } from './ModalBase'

interface UsuarioModalProps {
  abierto: boolean
  usuario: Usuario | null // null = cuenta nueva
  esPropio: boolean // la contraseña propia se cambia desde "Cambiar contraseña"
  alCerrar: () => void
  alGuardar: (datos: UsuarioFormInput) => Promise<void>
}

const VALORES_POR_DEFECTO: UsuarioFormInput = { nombreUsuario: '', email: '', rol: ROLES_USUARIO.AYUDANTE, password: '' }
const OPCIONES_ROL = VALORES_ROL_USUARIO.map((rol) => ({ valor: rol, etiqueta: NOMBRES_ROL[rol] }))

export function UsuarioModal({ abierto, usuario, esPropio, alCerrar, alGuardar }: UsuarioModalProps) {
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null)
  const modoEdicion = usuario !== null
  const schema = useMemo(() => crearUsuarioFormSchema(modoEdicion), [modoEdicion])
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<UsuarioFormInput>({ resolver: zodResolver(schema), defaultValues: VALORES_POR_DEFECTO })

  useEffect(() => {
    if (!abierto) return
    setErrorEnvio(null)
    reset(
      usuario
        ? { nombreUsuario: usuario.nombreUsuario, email: usuario.email ?? '', rol: usuario.rol, password: '' }
        : VALORES_POR_DEFECTO,
    )
  }, [abierto, usuario, reset])

  async function alEnviar(datos: UsuarioFormInput) {
    setErrorEnvio(null)
    try {
      await alGuardar(datos)
      alCerrar()
    } catch (error) {
      setErrorEnvio(error instanceof ErrorApi ? error.message : 'No se pudo guardar el usuario')
    }
  }

  return (
    <ModalBase titulo={modoEdicion ? 'Editar usuario' : 'Crear usuario'} abierto={abierto} alCerrar={alCerrar}>
      <form onSubmit={handleSubmit(alEnviar)} noValidate>
        <CampoTexto id="nombreUsuario" etiqueta="Nombre" autoComplete="off" error={errors.nombreUsuario?.message} {...register('nombreUsuario')} />
        <CampoTexto
          id="email"
          etiqueta="Email (con este ingresa)"
          type="email"
          autoComplete="off"
          placeholder="nombre@ejemplo.com"
          error={errors.email?.message}
          {...register('email')}
        />
        <CampoSelect id="rol" etiqueta="Rol" opciones={OPCIONES_ROL} error={errors.rol?.message} {...register('rol')} />
        {!esPropio && (
          <>
            <CampoTexto
              id="password"
              etiqueta={modoEdicion ? 'Contraseña nueva (vacía: sigue la que tiene)' : 'Contraseña inicial'}
              type="text"
              autoComplete="off"
              spellCheck={false}
              error={errors.password?.message}
              {...register('password')}
            />
            <p className="-mt-2 mb-4 text-xs text-gray-500">
              Al menos {LARGO_MINIMO_PASSWORD} caracteres. Pasásela a la persona y pedile que la cambie al entrar, desde "Cambiar
              contraseña".
            </p>
          </>
        )}
        {errorEnvio && (
          <p role="alert" className="mb-3 text-sm font-medium text-red-600">
            {errorEnvio}
          </p>
        )}
        <div className="mt-4 flex justify-end gap-2">
          <Boton variante="secundario" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Guardando…' : modoEdicion ? 'Guardar cambios' : 'Crear usuario'}
          </Boton>
        </div>
      </form>
    </ModalBase>
  )
}
