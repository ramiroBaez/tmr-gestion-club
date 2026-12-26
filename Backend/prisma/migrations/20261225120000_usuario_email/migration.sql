-- Email del usuario: sirve para ingresar. Opcional: los usuarios que ya existían siguen entrando con su nombre
-- hasta que un Admin les cargue el email desde "Usuarios y roles". Se guarda siempre en minúsculas.
ALTER TABLE "Usuario" ADD COLUMN "email" TEXT;
CREATE UNIQUE INDEX "Usuario_email_key" ON "Usuario"("email");
