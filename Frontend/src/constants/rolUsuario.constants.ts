export const ROLES_USUARIO = { ADMIN: 'ADMIN', JEFE: 'JEFE', AYUDANTE: 'AYUDANTE' } as const;
export type RolUsuario = (typeof ROLES_USUARIO)[keyof typeof ROLES_USUARIO];
export const VALORES_ROL_USUARIO = Object.values(ROLES_USUARIO) as [RolUsuario, ...RolUsuario[]];

export const NOMBRES_ROL: Record<RolUsuario, string> = { ADMIN: 'Administrador', JEFE: 'Jefe', AYUDANTE: 'Ayudante' };

// Manejan todo el club. La única diferencia: "Usuarios y roles" es solo del ADMIN.
export const ROLES_GESTION: RolUsuario[] = [ROLES_USUARIO.ADMIN, ROLES_USUARIO.JEFE];
export const esRolDeGestion = (rol: RolUsuario | undefined) => rol !== undefined && ROLES_GESTION.includes(rol);
