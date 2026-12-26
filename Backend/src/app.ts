import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { apiRouter } from './routes/index.js';
import { manejadorDeErrores } from './middleware/errorHandler.middleware.js';
import { cabecerasDeSeguridad, limitarPedidosPorIp, verificarOrigen } from './middleware/seguridad.middleware.js';
import { origenesPermitidos, saltosDeProxy } from './lib/entorno.js';
import { registrarAuditoria } from './lib/auditoria.js';

export function crearApp() {
  const app = express();

  // Proxies delante del backend (para la IP real de cada persona y las cookies `secure`). En producción son 2:
  // Vercel (reescribe /api) y el balanceador de Render. Si el número no coincide, todos los pedidos parecen
  // venir de la misma IP y los topes de intentos de login se comparten entre todos.
  app.set('trust proxy', saltosDeProxy());
  // No anunciar que el servidor es Express (pista gratis para un atacante).
  app.disable('x-powered-by');

  app.use(cabecerasDeSeguridad);
  app.use(
    cors({
      origin: origenesPermitidos(),
      credentials: true,
    }),
  );
  // Única excepción al tope de abajo: "Ya transferí" puede llevar la foto del comprobante.
  app.use('/api/portal/alumnos/:id/avisos', express.json({ limit: '1mb' }));
  // Tope de tamaño del cuerpo: ningún formulario de la página manda más que unos pocos KB.
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  app.get('/health', (_req, res) => {
    res.json({ estado: 'ok' });
  });

  // registrarAuditoria: todo cambio de datos que sale bien queda anotado (quién, qué, cuándo, antes/después).
  app.use('/api', limitarPedidosPorIp, verificarOrigen, registrarAuditoria, apiRouter);

  app.use(manejadorDeErrores);

  return app;
}
