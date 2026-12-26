// Ayudantes compartidos por las pruebas automáticas (ver pruebas/ejecutar.mjs).
import type { AddressInfo } from 'node:net';
import bcrypt from 'bcryptjs';
import { crearApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { VALORES_MES } from '../src/constants/mes.constants.js';

if (!process.env.DATABASE_URL?.includes('_pruebas')) {
  throw new Error('Las pruebas solo corren contra la base de pruebas: usá `npm test`');
}

export { prisma };
export const MESES = VALORES_MES;
export const HOY = new Date();
export const ANIO = HOY.getFullYear();
export const INDICE_MES_ACTUAL = HOY.getMonth();
export const MES_ACTUAL = MESES[INDICE_MES_ACTUAL];

// Vacía todas las tablas de negocio y usuarios (deja la tabla de migraciones).
export async function vaciarBase() {
  const tablas = await prisma.$queryRawUnsafe<{ tablename: string }[]>(
    "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'",
  );
  await prisma.$executeRawUnsafe(`TRUNCATE ${tablas.map((t) => `"${t.tablename}"`).join(', ')} CASCADE`);
  const hash = await bcrypt.hash('clave', 4);
  await prisma.usuario.createMany({
    data: [
      { nombreUsuario: 'admin', passwordHash: hash, rol: 'ADMIN' },
      { nombreUsuario: 'jefe', passwordHash: hash, rol: 'JEFE' },
      { nombreUsuario: 'ayudante', passwordHash: hash, rol: 'AYUDANTE' },
    ],
  });
}

let urlBase: string | null = null;
let servidor: ReturnType<ReturnType<typeof crearApp>['listen']> | null = null;

export async function iniciarServidor() {
  if (urlBase) return urlBase;
  servidor = crearApp().listen(0);
  await new Promise((resolver) => servidor!.once('listening', resolver));
  urlBase = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
  return urlBase;
}

export async function cerrarTodo() {
  await new Promise((resolver) => (servidor ? servidor.close(resolver) : resolver(null)));
  await prisma.$disconnect();
}

export interface Respuesta<T = any> {
  status: number;
  body: T;
}

// Cliente HTTP con la cookie de sesión, como el navegador.
export class Cliente {
  private cookie = '';
  constructor(private readonly base: string) {}

  static async como(usuario: 'admin' | 'jefe' | 'ayudante' | null) {
    const cliente = new Cliente(await iniciarServidor());
    if (usuario) {
      const r = await cliente.post('/api/auth/login', { nombreUsuario: usuario, password: 'clave' });
      if (r.status !== 200) throw new Error(`No se pudo iniciar sesión como ${usuario}: ${r.status}`);
    }
    return cliente;
  }

  private async pedir<T>(metodo: string, ruta: string, cuerpo?: unknown): Promise<Respuesta<T>> {
    const r = await fetch(this.base + ruta, {
      method: metodo,
      headers: { 'Content-Type': 'application/json', ...(this.cookie ? { Cookie: this.cookie } : {}) },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    });
    const setCookie = r.headers.get('set-cookie');
    if (setCookie) this.cookie = setCookie.split(';')[0];
    const texto = await r.text();
    const esJson = r.headers.get('content-type')?.includes('json'); // los archivos quedan como texto
    return { status: r.status, body: esJson && texto ? JSON.parse(texto) : (texto || null) as T };
  }

  get<T = any>(ruta: string) {
    return this.pedir<T>('GET', ruta);
  }
  post<T = any>(ruta: string, cuerpo: unknown) {
    return this.pedir<T>('POST', ruta, cuerpo);
  }
  put<T = any>(ruta: string, cuerpo: unknown) {
    return this.pedir<T>('PUT', ruta, cuerpo);
  }
  delete<T = any>(ruta: string) {
    return this.pedir<T>('DELETE', ruta);
  }
}

// Configuración conocida para las pruebas: cuota 10.000 todo el año salvo los últimos meses
// (12.000 desde octubre), descuento familiar 20%, clase suelta 2.000 (sin precio en enero).
export const CUOTA = (mes: string) => (MESES.indexOf(mes as never) >= 9 ? 12000 : 10000);
export const PRECIO_CLASE = (mes: string) => (mes === 'Enero' ? 0 : 2000);
export const DESCUENTO = 0.2;

export async function cargarConfiguracion(admin: Cliente) {
  const r = await admin.put(`/api/configuracion/anual/${ANIO}`, {
    descuentoFamiliar: DESCUENTO,
    cuotasMensuales: MESES.map((mes) => ({ mes, cuotaMensual: CUOTA(mes) })),
    preciosClaseSuelta: MESES.map((mes) => ({ mes, precio: PRECIO_CLASE(mes) })),
  });
  if (r.status !== 200) throw new Error(`No se pudo cargar la configuración: ${JSON.stringify(r.body)}`);
}

export const ALUMNO_BASE = {
  telefono: '1100000001',
  esFamiliar: false,
  anioIngreso: ANIO,
  mesIngreso: 'Enero',
  activo: true,
  categoriaDivision: 'Primera División',
};

export async function crearAlumno(admin: Cliente, datos: Partial<typeof ALUMNO_BASE> & { nombreCompleto: string }) {
  const r = await admin.post('/api/alumnos', { ...ALUMNO_BASE, ...datos });
  if (r.status !== 201) throw new Error(`No se pudo crear el alumno: ${JSON.stringify(r.body)}`);
  return r.body as { id: string };
}

export async function cuotasDe(admin: Cliente, alumnoId: string, anio = ANIO) {
  const r = await admin.get(`/api/pagos?anio=${anio}`);
  return (r.body.cuotas as any[]).filter((c) => c.alumnoId === alumnoId);
}

// Estado esperado de una cuota impaga y activa según el mes, respecto de hoy (como el Excel).
export const estadoEsperadoImpaga = (indiceMes: number, anio = ANIO) =>
  anio < ANIO || (anio === ANIO && indiceMes <= INDICE_MES_ACTUAL) ? 'Debe' : 'Por vencer';
