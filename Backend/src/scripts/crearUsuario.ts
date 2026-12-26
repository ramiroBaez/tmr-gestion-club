// Uso:
//   Crear o cambiar contraseña: npm run crear-usuario -- --usuario entrenador --password "una-clave-larga" --rol ADMIN --email persona@ejemplo.com
//   Sin que la contraseña quede en el historial de la terminal (recomendado), en PowerShell:
//     $env:TMR_PASSWORD = Read-Host "Contraseña"; npm run crear-usuario -- --usuario entrenador --rol ADMIN; Remove-Item Env:TMR_PASSWORD
//   Desactivar (cierra sus sesiones): npm run crear-usuario -- --usuario entrenador --desactivar
//   Reactivar:                        npm run crear-usuario -- --usuario entrenador --activar
// No hay alta pública: este script crea el primer Admin; el resto se crea desde la página "Usuarios y roles".
try {
  process.loadEnvFile();
} catch {
  // variables ya presentes en el entorno (CI/producción)
}

const { prisma } = await import('../lib/prisma.js');
const bcrypt = (await import('bcryptjs')).default;
// Mismos requisitos que el cambio de contraseña desde la página.
const { problemaConPassword } = await import('../constants/password.constants.js');
const { VALORES_ROL_USUARIO } = await import('../constants/rolUsuario.constants.js');
const { conflictoDeDatos, emailSchema } = await import('../lib/usuarios.js');

function leerArgumento(nombre: string): string | undefined {
  const indice = process.argv.indexOf(`--${nombre}`);
  return indice === -1 ? undefined : process.argv[indice + 1];
}
const tieneOpcion = (nombre: string) => process.argv.includes(`--${nombre}`);

function salirConError(mensaje: string): never {
  console.error(mensaje);
  process.exit(1);
}

const nombreUsuario = leerArgumento('usuario')?.trim();
if (!nombreUsuario) {
  salirConError(
    'Uso: npm run crear-usuario -- --usuario <nombre> --password <clave> --rol <ADMIN|JEFE|AYUDANTE> [--email <email>]\n' +
      '     npm run crear-usuario -- --usuario <nombre> --desactivar | --activar',
  );
}

// Activar/desactivar: desactivar también corta las sesiones abiertas en el acto.
if (tieneOpcion('desactivar') || tieneOpcion('activar')) {
  const activo = tieneOpcion('activar');
  const existente = await prisma.usuario.findUnique({ where: { nombreUsuario } });
  if (!existente) salirConError(`No existe el usuario "${nombreUsuario}".`);
  await prisma.usuario.update({
    where: { nombreUsuario },
    data: { activo, ...(activo ? {} : { sesionesDesde: new Date() }) },
  });
  console.log(`Usuario "${nombreUsuario}" ${activo ? 'reactivado' : 'desactivado (sus sesiones se cerraron)'}.`);
  await prisma.$disconnect();
  process.exit(0);
}

// --password o, para que no quede en el historial de la terminal, la variable TMR_PASSWORD.
const password = leerArgumento('password') ?? process.env.TMR_PASSWORD;
const rolEscrito = leerArgumento('rol');
const rol = VALORES_ROL_USUARIO.find((valor) => valor === rolEscrito);

if (!password || !rol) {
  salirConError('Uso: npm run crear-usuario -- --usuario <nombre> --password <clave> --rol <ADMIN|JEFE|AYUDANTE> [--email <email>]');
}
const problema = problemaConPassword(password, nombreUsuario);
if (problema) salirConError(problema);

// --email es opcional: sin él, un usuario existente conserva el que tenía.
const emailEscrito = leerArgumento('email');
const emailValidado = emailEscrito === undefined ? undefined : emailSchema.safeParse(emailEscrito);
if (emailValidado && !emailValidado.success) salirConError('El email no es válido.');
const email = emailValidado?.data;
const existente = await prisma.usuario.findUnique({ where: { nombreUsuario } });
const conflicto = await conflictoDeDatos({ nombreUsuario, email }, existente?.id);
if (conflicto) salirConError(`${conflicto}.`);

const passwordHash = await bcrypt.hash(password, 12);

// Al cambiar la contraseña se cierran todas las sesiones abiertas de ese usuario.
const usuario = await prisma.usuario.upsert({
  where: { nombreUsuario },
  update: { passwordHash, rol, email, activo: true, sesionesDesde: new Date() },
  create: { nombreUsuario, passwordHash, rol, email },
});

console.log(`Usuario "${usuario.nombreUsuario}" (${usuario.rol}) listo.`);
if (leerArgumento('password')) {
  console.log('Tip: borrá este comando del historial de la terminal, porque tiene la contraseña escrita.');
}
await prisma.$disconnect();
