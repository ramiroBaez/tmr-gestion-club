import type { NextFunction, Request, Response } from 'express';
import { esProduccion, origenesPermitidos } from '../lib/entorno.js';
import { LimiteIntentos, minutosParaReintentar, QUINCE_MINUTOS } from '../lib/limiteIntentos.js';

// Cabeceras de seguridad (lo mismo que haría helmet, sin agregar la dependencia).
// La API solo devuelve JSON: no se puede embeber, no carga nada y no se guarda en caché.
export function cabecerasDeSeguridad(_req: Request, res: Response, next: NextFunction) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  // Datos personales y de plata: que ningún navegador ni proxy los guarde.
  res.setHeader('Cache-Control', 'no-store');
  // HSTS: el navegador solo vuelve a entrar por https. Solo en producción (en local no hay https).
  if (esProduccion()) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  next();
}

const METODOS_SEGUROS = new Set(['GET', 'HEAD', 'OPTIONS']);

// Defensa extra contra CSRF: un pedido que modifica datos y viene de otra página (Origin ajeno) se rechaza.
// Sin Origin (ej. herramientas de línea de comandos) pasa: igual necesita la cookie de sesión.
export function verificarOrigen(req: Request, res: Response, next: NextFunction) {
  const origen = req.headers.origin;
  if (METODOS_SEGUROS.has(req.method) || !origen || origenesPermitidos().includes(origen)) {
    next();
    return;
  }
  res.status(403).json({ error: 'Origen no permitido' });
}

// Tope por IP cada 15 minutos para una ruta sensible: cuenta todos los pedidos, salgan bien o mal.
export function limitarPorIp(maximo: number) {
  const pedidos = new LimiteIntentos(maximo, QUINCE_MINUTOS);
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip ?? 'desconocida';
    const espera = pedidos.bloqueadoPor(ip);
    if (espera > 0) {
      res.setHeader('Retry-After', String(Math.ceil(espera / 1000)));
      res.status(429).json({ error: `Demasiados pedidos. Probá de nuevo en ${minutosParaReintentar(espera)} minutos.` });
      return;
    }
    pedidos.registrar(ip);
    next();
  };
}

// Tope general de pedidos por IP: frena abusos y scripts que martillan la API.
// Uso normal de la página: unos pocos pedidos por pantalla, muy lejos del tope.
const limiteGeneral = new LimiteIntentos(300, 60_000);

export function limitarPedidosPorIp(req: Request, res: Response, next: NextFunction) {
  // En las pruebas automáticas se hacen cientos de pedidos seguidos desde la misma IP.
  if (process.env.NODE_ENV === 'test') {
    next();
    return;
  }
  const clave = req.ip ?? 'desconocida';
  const espera = limiteGeneral.bloqueadoPor(clave);
  if (espera > 0) {
    res.setHeader('Retry-After', String(Math.ceil(espera / 1000)));
    res.status(429).json({ error: 'Demasiados pedidos seguidos. Esperá un minuto y probá de nuevo.' });
    return;
  }
  limiteGeneral.registrar(clave);
  next();
}
