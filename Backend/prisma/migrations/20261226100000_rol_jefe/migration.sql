-- Rol Jefe: hace todo lo del Administrador salvo manejar usuarios y roles. No cambia el rol de ninguna cuenta.
ALTER TYPE "RolUsuario" ADD VALUE 'JEFE' BEFORE 'AYUDANTE';
