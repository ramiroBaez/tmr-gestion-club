export const ROLES_USUARIO = { ADMIN: 'ADMIN', AYUDANTE: 'AYUDANTE' } as const;
export type RolUsuario = (typeof ROLES_USUARIO)[keyof typeof ROLES_USUARIO];
export const VALORES_ROL_USUARIO = Object.values(ROLES_USUARIO) as [RolUsuario, ...RolUsuario[]];

export const NOMBRES_ROL: Record<RolUsuario, string> = { ADMIN: 'Administrador', AYUDANTE: 'Ayudante' };
