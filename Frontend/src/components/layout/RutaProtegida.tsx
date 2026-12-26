import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { CargandoPagina } from '../elements/CargandoPagina';
import { useAuth } from '../../hooks/useAuth';
import type { RolUsuario } from '../../constants/rolUsuario.constants';

interface RutaProtegidaProps {
  rolesPermitidos?: RolUsuario[];
}

export function RutaProtegida({ rolesPermitidos }: RutaProtegidaProps) {
  const { usuario, cargando } = useAuth();
  const ubicacion = useLocation();

  if (cargando) {
    return <CargandoPagina />;
  }

  if (!usuario) {
    return <Navigate to="/login" state={{ from: ubicacion.pathname }} replace />;
  }

  if (rolesPermitidos && !rolesPermitidos.includes(usuario.rol)) {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}
