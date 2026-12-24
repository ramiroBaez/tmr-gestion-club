import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ErrorApi } from '../hooks/apiCliente';
import { useAuth } from '../hooks/useAuth';
import toro from '../assets/toroTMR.png';
import { Marca } from '../components/layout/Marca';
import { AvisoDemo } from '../components/elements/AvisoDemo';
import { MODO_DEMO, USUARIOS_DEMO } from '../constants/demo.constants';
import { loginSchema, type LoginInput } from '../types/schemas/login.schema';

const ANIO_ACTUAL = new Date().getFullYear();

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
    return (
      <div role="status" className="flex min-h-screen items-center justify-center bg-marino-950">
        <span className="sr-only">Cargando…</span>
        <span aria-hidden className="h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-acento" />
      </div>
    );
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
          <Marca tamanio="grande" claro />
        </div>
        <div className="relative max-w-md">
          <h2 className="font-display text-6xl leading-[0.95] font-bold tracking-wide text-white uppercase">
            Todo el club,
            <br />
            <span className="bg-linear-to-r from-acento to-acento-300 bg-clip-text text-transparent">en un solo lugar.</span>
          </h2>
          <p className="mt-5 text-base text-marino-200">Cuotas, clases, torneos, gastos y sueldos, con los mismos cálculos de siempre.</p>
          <ul className="mt-8 grid grid-cols-2 gap-3 text-sm text-marino-200">
            {[
              ['payments', 'Cuotas al día'],
              ['trophy', 'Torneos e inscripciones'],
              ['request_quote', 'Cobros por WhatsApp'],
              ['monitoring', 'Resumen anual'],
            ].map(([icono, texto]) => (
              <li key={texto} className="flex items-center gap-2.5 rounded-xl bg-white/5 px-3 py-2.5 ring-1 ring-white/10 backdrop-blur-sm">
                <span aria-hidden className="material-symbols-outlined text-lg! text-acento">
                  {icono}
                </span>
                {texto}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-marino-300">© {ANIO_ACTUAL} TMR · Gestión del club</p>
      </aside>

      <main className="relative flex flex-1 flex-col items-center justify-center bg-gray-50 px-6 py-12 sm:px-12 lg:bg-white">
        <div className="absolute inset-x-0 top-0">
          <AvisoDemo />
        </div>
        <div className="w-full max-w-sm animate-entrada">
          <div className="mb-10 flex justify-center lg:hidden">
            <Marca tamanio="grande" />
          </div>
          <p className="text-xs font-semibold tracking-[0.18em] text-brand uppercase">Gestión del club</p>
          <h1 className="mt-1 font-display text-4xl font-bold tracking-wide text-marino-900 uppercase">Ingresar</h1>
          <p className="mt-2 mb-8 text-sm text-gray-500">Usá el usuario y la contraseña que te dio el administrador.</p>

          <form onSubmit={handleSubmit(alEnviar)} className="space-y-5" noValidate>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-gray-700" htmlFor="nombreUsuario">
                Usuario
              </label>
              <div className="relative">
                <span
                  aria-hidden
                  className="material-symbols-outlined pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-gray-400"
                >
                  person
                </span>
                <input
                  id="nombreUsuario"
                  autoComplete="username"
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
        </div>
      </main>
    </div>
  );
}
