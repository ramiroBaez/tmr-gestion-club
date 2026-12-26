// Corre las pruebas automáticas contra una base SEPARADA (tmr_pruebas), nunca contra la de trabajo.
// Uso (desde Backend/): npm test
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';

try {
  process.loadEnvFile();
} catch {
  // variables ya presentes en el entorno
}

const urlTrabajo = process.env.DATABASE_URL;
if (!urlTrabajo) {
  console.error('Falta DATABASE_URL en Backend/.env');
  process.exit(1);
}

// Misma conexión, otra base: .../tmr → .../tmr_pruebas
const url = new URL(urlTrabajo);
const baseTrabajo = url.pathname.slice(1);
url.pathname = `/${baseTrabajo}_pruebas`;
const urlPruebas = url.toString();
if (urlPruebas === urlTrabajo) throw new Error('La base de pruebas no puede ser la de trabajo');

const entorno = {
  ...process.env,
  DATABASE_URL: urlPruebas,
  JWT_SECRET: 'secreto-solo-para-pruebas',
  AUTH_DESACTIVADA: 'false',
  NODE_ENV: 'test',
  // Las pruebas nunca mandan correos de verdad.
  MAIL_BREVO_API_KEY: '',
  MAIL_MAILPIT_URL: '',
};
const correr = (comando, env = entorno) => {
  const resultado = spawnSync(comando, { stdio: 'inherit', shell: true, env });
  if (resultado.status !== 0) process.exit(resultado.status ?? 1);
};

// Crea la base de pruebas si no existe (conectándose a la de trabajo solo para el CREATE DATABASE).
const crearBase = `
  const { PrismaClient } = require('@prisma/client');
  const p = new PrismaClient({ datasources: { db: { url: process.env.URL_TRABAJO } } });
  p.$queryRawUnsafe("SELECT 1 FROM pg_database WHERE datname = '${baseTrabajo}_pruebas'")
    .then((filas) => (filas.length ? null : p.$executeRawUnsafe('CREATE DATABASE "${baseTrabajo}_pruebas"')))
    .then(() => p.$disconnect())
    .catch((e) => { console.error(e); process.exit(1); });
`;
correr(`node -e "${crearBase.replace(/\n/g, ' ').replace(/"/g, '\\"')}"`, { ...process.env, URL_TRABAJO: urlTrabajo });
correr('npx prisma migrate deploy');

const archivos = readdirSync('pruebas')
  .filter((a) => a.endsWith('.test.ts'))
  .sort()
  .map((a) => `pruebas/${a}`);
// Una prueba por vez: todas comparten la base de pruebas.
correr(`npx tsx --test --test-concurrency=1 ${archivos.join(' ')}`);
