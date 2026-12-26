import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, Navigate, Outlet, RouterProvider } from 'react-router-dom'
import { Layout } from './components/layout/Layout'
import { RutaProtegida } from './components/layout/RutaProtegida'
import { TorneosLayout } from './components/layout/TorneosLayout'
import { AuthProvider } from './context/AuthContext'
import { AvisosProvider } from './context/AvisosContext'
import { PortalProvider } from './context/PortalContext'
import { ROLES_GESTION, ROLES_USUARIO } from './constants/rolUsuario.constants'
import './index.css'
import { AlumnosPage } from './pages/AlumnosPage'
import { ClasesPage } from './pages/ClasesPage'
import { CobrarPage } from './pages/CobrarPage'
import { CobrarTorneosPage } from './pages/CobrarTorneosPage'
import { ConfiguracionPage } from './pages/ConfiguracionPage'
import { ActividadPage } from './pages/ActividadPage'
import { DetalleAlumnoPage } from './pages/DetalleAlumnoPage'
import { EmpleadosPage } from './pages/EmpleadosPage'
import { GastosPage } from './pages/GastosPage'
import { InscripcionesPage } from './pages/InscripcionesPage'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { OlvidePasswordPage } from './pages/OlvidePasswordPage'
import { PagosPage } from './pages/PagosPage'
import { PanelPage } from './pages/PanelPage'
import { PanelTorneosPage } from './pages/PanelTorneosPage'
import { PortalCorreoPage } from './pages/portal/PortalCorreoPage'
import { PortalInvitacionPage } from './pages/portal/PortalInvitacionPage'
import { PortalLoginPage } from './pages/portal/PortalLoginPage'
import { PortalPage } from './pages/portal/PortalPage'
import { PreciosEdadPage } from './pages/PreciosEdadPage'
import { RestablecerPasswordPage } from './pages/RestablecerPasswordPage'
import { ResumenAnualPage } from './pages/ResumenAnualPage'
import { SueldosPage } from './pages/SueldosPage'
import { TorneosCerradosPage } from './pages/TorneosCerradosPage'
import { TorneosPage } from './pages/TorneosPage'
import { UsuariosPage } from './pages/UsuariosPage'

const router = createBrowserRouter([
  {
    path: '/portal',
    element: <PortalProvider />,
    children: [
      { index: true, element: <PortalPage /> },
      { path: 'login', element: <PortalLoginPage /> },
      { path: 'invitacion', element: <PortalInvitacionPage /> },
      { path: 'confirmar-email', element: <PortalCorreoPage key="confirmar" accion="confirmar-email" /> },
      { path: 'baja-recordatorios', element: <PortalCorreoPage key="baja" accion="baja-recordatorios" /> },
      { path: 'olvide-password', element: <OlvidePasswordPage portal /> },
      { path: 'restablecer-password', element: <RestablecerPasswordPage portal /> },
      { path: '*', element: <Navigate to="/portal" replace /> },
    ],
  },
  {
    // Páginas del club: su sesión no se consulta en el portal de alumnos.
    element: (
      <AuthProvider>
        <Outlet />
      </AuthProvider>
    ),
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/olvide-password', element: <OlvidePasswordPage /> },
      { path: '/restablecer-password', element: <RestablecerPasswordPage /> },
      {
        path: '/',
        element: <RutaProtegida />,
        children: [
          {
            element: <Layout />,
            children: [
              { index: true, element: <PanelPage /> },
              { path: 'cobrar', element: <CobrarPage /> },
              { path: 'alumnos', element: <AlumnosPage /> },
              { path: 'clases', element: <ClasesPage /> },
              {
                path: 'torneos',
                element: <TorneosLayout />,
                children: [
                  { index: true, element: <PanelTorneosPage /> },
                  { path: 'cobrar', element: <CobrarTorneosPage /> },
                  { path: 'inscripciones', element: <InscripcionesPage /> },
                  { path: 'lista', element: <TorneosPage /> },
                  { path: 'precios-edad', element: <PreciosEdadPage /> },
                  { path: 'cerrados', element: <TorneosCerradosPage /> },
                ],
              },
              {
                element: <RutaProtegida rolesPermitidos={ROLES_GESTION} />,
                children: [
                  { path: 'alumnos/:id', element: <DetalleAlumnoPage /> },
                  { path: 'resumen-anual', element: <ResumenAnualPage /> },
                  { path: 'pagos', element: <PagosPage /> },
                  { path: 'gastos', element: <GastosPage /> },
                  { path: 'sueldos', element: <SueldosPage /> },
                  { path: 'empleados', element: <EmpleadosPage /> },
                  { path: 'configuracion', element: <ConfiguracionPage /> },
                  { path: 'actividad', element: <ActividadPage /> },
                ],
              },
              {
                element: <RutaProtegida rolesPermitidos={[ROLES_USUARIO.ADMIN]} />,
                children: [{ path: 'usuarios', element: <UsuariosPage /> }],
              },
              { path: '*', element: <NotFoundPage /> },
            ],
          },
        ],
      },
    ],
  },
])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AvisosProvider>
      <RouterProvider router={router} />
    </AvisosProvider>
  </StrictMode>,
)
