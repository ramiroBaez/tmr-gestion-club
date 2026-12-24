// Levanta todo el entorno de desarrollo con un solo `npm run dev` desde la raíz:
// 1) la base (contenedor Docker tmr-dev-db), 2) el Backend y 3) el Frontend.
// Ctrl+C cierra Backend y Frontend juntos (la base queda corriendo).
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { setTimeout as esperar } from 'node:timers/promises';

const CONTENEDOR_DB = 'tmr-dev-db';
const DOCKER_DESKTOP = 'C:\\Program Files\\Docker\\Docker\\Docker Desktop.exe';

const dockerAnda = () => spawnSync('docker info', { stdio: 'ignore', shell: true }).status === 0;

async function levantarBase() {
  if (!dockerAnda()) {
    if (process.platform === 'win32' && existsSync(DOCKER_DESKTOP)) {
      console.log('[db] Abriendo Docker Desktop…');
      spawn(DOCKER_DESKTOP, [], { detached: true, stdio: 'ignore' }).unref();
      for (let i = 0; i < 45 && !dockerAnda(); i++) await esperar(2000);
    }
    if (!dockerAnda()) {
      console.error('[db] Docker no responde. Abrí Docker Desktop y volvé a correr npm run dev.');
      process.exit(1);
    }
  }
  const resultado = spawnSync(`docker start ${CONTENEDOR_DB}`, { stdio: 'ignore', shell: true });
  if (resultado.status !== 0) {
    console.error(`[db] No se pudo iniciar el contenedor ${CONTENEDOR_DB}.`);
    process.exit(1);
  }
  console.log(`[db] Base lista (${CONTENEDOR_DB}).`);
}

function correr(nombre, carpeta, color) {
  const proceso = spawn('npm run dev', { cwd: carpeta, shell: true });
  const prefijo = `\x1b[${color}m[${nombre}]\x1b[0m `;
  const reenviar = (salida) => (datos) => {
    for (const linea of datos.toString().split(/\r?\n/)) if (linea.trim()) salida.write(prefijo + linea + '\n');
  };
  proceso.stdout.on('data', reenviar(process.stdout));
  proceso.stderr.on('data', reenviar(process.stderr));
  return proceso;
}

function cerrar(procesos) {
  for (const p of procesos) {
    if (p.exitCode !== null) continue;
    // En Windows hay que matar el árbol entero (npm → node) para liberar los puertos.
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(p.pid), '/T', '/F'], { stdio: 'ignore' });
    else p.kill('SIGINT');
  }
}

await levantarBase();
const procesos = [correr('back', 'Backend', 36), correr('front', 'Frontend', 35)];

const salir = () => {
  cerrar(procesos);
  process.exit(0);
};
process.on('SIGINT', salir);
process.on('SIGTERM', salir);
for (const p of procesos) p.on('exit', salir); // si uno se cae, se cierran los dos
