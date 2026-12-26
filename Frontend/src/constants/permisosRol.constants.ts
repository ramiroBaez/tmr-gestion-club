import type { RolUsuario } from './rolUsuario.constants';

// Qué puede hacer cada rol, para mostrarlo en "Usuarios y roles". Es informativo: los permisos los hace
// cumplir el backend (requiereRol en cada ruta). Si cambia un permiso ahí, actualizar también esta lista.
interface PermisoDeRol {
  seccion: string;
  permisos: Record<RolUsuario, string | null>; // null = no tiene acceso
}

const TODO = 'Todo';

export const PERMISOS_POR_ROL: PermisoDeRol[] = [
  { seccion: 'Panel del mes', permisos: { ADMIN: 'Ingresos, egresos, ganancia y quién debe', JEFE: 'Ingresos, egresos, ganancia y quién debe', AYUDANTE: 'Solo quién debe' } },
  { seccion: 'Cobrar', permisos: { ADMIN: TODO, JEFE: TODO, AYUDANTE: 'Registrar pagos y deshacer los suyos del día' } },
  { seccion: 'Confirmar transferencias avisadas', permisos: { ADMIN: TODO, JEFE: TODO, AYUDANTE: null } },
  { seccion: 'Alumnos', permisos: { ADMIN: TODO, JEFE: TODO, AYUDANTE: 'Cargar, editar y borrar, sin ver la deuda' } },
  { seccion: 'Ficha del alumno (año y deuda)', permisos: { ADMIN: TODO, JEFE: TODO, AYUDANTE: null } },
  { seccion: 'Invitar alumnos al portal', permisos: { ADMIN: TODO, JEFE: TODO, AYUDANTE: null } },
  { seccion: 'Cuotas', permisos: { ADMIN: TODO, JEFE: TODO, AYUDANTE: null } },
  { seccion: 'Clases sueltas', permisos: { ADMIN: TODO, JEFE: TODO, AYUDANTE: 'Cargar, editar y cobrar, sin borrar' } },
  { seccion: 'Inscripciones a torneos', permisos: { ADMIN: TODO, JEFE: TODO, AYUDANTE: 'Cargar, editar y cobrar, sin borrar' } },
  { seccion: 'Torneos y precios por edad', permisos: { ADMIN: TODO, JEFE: TODO, AYUDANTE: 'Solo ver' } },
  { seccion: 'Resumen anual y bajar a Excel', permisos: { ADMIN: TODO, JEFE: TODO, AYUDANTE: null } },
  { seccion: 'Gastos, sueldos y empleados', permisos: { ADMIN: TODO, JEFE: TODO, AYUDANTE: null } },
  { seccion: 'Configuración y recordatorios por mail', permisos: { ADMIN: TODO, JEFE: TODO, AYUDANTE: null } },
  { seccion: 'Usuarios y roles', permisos: { ADMIN: TODO, JEFE: null, AYUDANTE: null } },
  { seccion: 'Actividad', permisos: { ADMIN: 'Ver', JEFE: 'Ver', AYUDANTE: null } },
];
