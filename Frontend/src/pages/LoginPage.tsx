import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ErrorApi } from '../hooks/apiCliente';
import { useAuth } from '../hooks/useAuth';
import { PantallaAcceso } from '../components/layout/PantallaAcceso';
import { CargandoPagina } from '../components/elements/CargandoPagina';
import { MODO_DEMO, USUARIOS_DEMO } from '../constants/demo.constants';
import { loginSchema, type LoginInput } from '../types/schemas/login.schema';

export function LoginPage() {
  const { usuario, cargando, iniciarSesion } = useAuth();
  const navigate = useNavigate();
  const ubicacion = useLocation();
  const [errorServidor, setErrorServidor] = useState<string | null>(null);
  const [verPassword, setVerPassword] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema) });

  const destino = (ubicacion.state as { from?: string } | null)?.from ?? '/';

  if (cargando) {
    return <CargandoPagina />;
  }

  // Si ya hay sesión (o el login está desactivado en desarrollo), no tiene sentido mostrar el formulario.
  if (usuario) {
    return <Navigate to={destino} replace />;
  }

  async function alEnviar(datos: LoginInput) {
    setErrorServidor(null);
    try {
      await iniciarSesion(datos.nombreUsuario, datos.password);
      navigate(destino, { replace: true });
    } catch (error) {
      setErrorServidor(error instanceof ErrorApi ? error.message : 'No se pudo iniciar sesión');
    }
  }

  return (
    <PantallaAcceso titulo="Ingresar" descripcion="Usá tu email y tu contraseña.">
      <form onSubmit={handleSubmit(alEnviar)} className="space-y-5" noValidate>
        <div>
          <label className="mb-1.5 block text-sm font-medium text-gray-700" htmlFor="nombreUsuario">
            Email o usuario
          </label>
          <div className="relative">
            <span
              aria-hidden
              className="material-symbols-outlined pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-gray-400"
            >
              mail
            </span>
            <input
              id="nombreUsuario"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              aria-invalid={errors.nombreUsuario ? true : undefined}
              className={`h-11 w-full rounded-lg border bg-white pr-3 pl-10 text-sm shadow-xs ${
                errors.nombreUsuario ? 'border-red-400' : 'border-gray-300 hover:border-gray-400'
              }`}
              {...register('nombreUsuario')}
            />
          </div>
          {errors.nombreUsuario && <p className="mt-1.5 text-xs font-medium text-red-600">{errors.nombreUsuario.message}</p>}
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-gray-700" htmlFor="password">
            Contraseña
          </label>
          <div className="relative">
            <span
              aria-hidden
              className="material-symbols-outlined pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-gray-400"
            >
              lock
            </span>
            <input
              id="password"
              type={verPassword ? 'text' : 'password'}
              autoComplete="current-password"
              aria-invalid={errors.password ? true : undefined}
              className={`h-11 w-full rounded-lg border bg-white pr-11 pl-10 text-sm shadow-xs ${
                errors.password ? 'border-red-400' : 'border-gray-300 hover:border-gray-400'
              }`}
              {...register('password')}
            />
            <button
              type="button"
              onClick={() => setVerPassword((valor) => !valor)}
              aria-label={verPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              aria-pressed={verPassword}
              className="absolute top-1/2 right-1 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
            >
              <span aria-hidden className="material-symbols-outlined text-lg!">
                {verPassword ? 'visibility_off' : 'visibility'}
              </span>
            </button>
          </div>
          {errors.password && <p className="mt-1.5 text-xs font-medium text-red-600">{errors.password.message}</p>}
          {!MODO_DEMO && (
            <Link
              to="/olvide-password"
              className="mt-1 -ml-1 inline-flex min-h-9 items-center px-1 text-sm font-medium text-brand hover:text-brand-dark hover:underline"
            >
              Olvidé mi contraseña
            </Link>
          )}
        </div>

        {errorServidor && (
          <p
            role="alert"
            className="flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700 ring-1 ring-red-600/20 ring-inset"
          >
            <span aria-hidden className="material-symbols-outlined text-lg!">
              error
            </span>
            {errorServidor}
          </p>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-linear-to-b from-brand to-brand-dark text-sm font-semibold text-white shadow-[0_1px_2px_rgb(16_28_40/0.15),inset_0_1px_0_rgb(255_255_255/0.15)] transition-all duration-150 hover:to-marino-800 active:scale-[0.99] disabled:opacity-70"
        >
          {isSubmitting ? (
            <>
              <span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
              Ingresando…
            </>
          ) : (
            <>
              Ingresar
              <span aria-hidden className="material-symbols-outlined text-lg!">
                arrow_forward
              </span>
            </>
          )}
        </button>
      </form>

      {!MODO_DEMO && (
        <p className="mt-6 text-center text-sm text-gray-500">
          ¿Sos alumno o familiar?{' '}
          <Link to="/portal/login" className="font-medium text-brand hover:text-brand-dark hover:underline">
            Entrá al portal
          </Link>
        </p>
      )}

      {MODO_DEMO && (
        <div className="mt-6 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-600/20">
          <p className="mb-2 font-semibold">Usuarios de prueba</p>
          <ul className="space-y-2">
            {USUARIOS_DEMO.map((demo) => (
              <li key={demo.nombreUsuario} className="flex items-center justify-between gap-2">
                <span>
                  {demo.rol}: <code className="font-semibold">{demo.nombreUsuario}</code> /{' '}
                  <code className="font-semibold">{demo.password}</code>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setValue('nombreUsuario', demo.nombreUsuario);
                    setValue('password', demo.password);
                  }}
                  className="shrink-0 rounded-md bg-white px-2 py-1 text-xs font-semibold ring-1 ring-amber-600/30 hover:bg-amber-100"
                >
                  Usar
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </PantallaAcceso>
  );
}
