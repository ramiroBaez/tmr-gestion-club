import { Router } from 'express';
import { authRouter } from './auth.routes.js';
import { alumnosRouter } from './alumnos.routes.js';
import { empleadosRouter } from './empleados.routes.js';
import { gastosRouter } from './gastos.routes.js';
import { gastosFijosRouter } from './gastosFijos.routes.js';
import { sueldosRouter } from './sueldos.routes.js';
import { configuracionRouter } from './configuracion.routes.js';
import { pagosRouter } from './pagos.routes.js';
import { clasesRouter } from './clases.routes.js';
import { resumenesRouter } from './resumenes.routes.js';
import { torneosRouter } from './torneos.routes.js';
import { inscripcionesRouter } from './inscripciones.routes.js';
import { auditoriaRouter } from './auditoria.routes.js';
import { usuariosRouter } from './usuarios.routes.js';
import { portalRouter } from './portal.routes.js';
import { accesosPortalRouter } from './accesosPortal.routes.js';
import { exportarRouter } from './exportar.routes.js';
import { recibosRouter } from './recibos.routes.js';
import { avisosTransferenciaRouter } from './avisosTransferencia.routes.js';

export const apiRouter = Router();

apiRouter.use('/auth', authRouter);
apiRouter.use('/alumnos', alumnosRouter);
apiRouter.use('/empleados', empleadosRouter);
apiRouter.use('/gastos', gastosRouter);
apiRouter.use('/gastos-fijos', gastosFijosRouter);
apiRouter.use('/sueldos', sueldosRouter);
apiRouter.use('/configuracion', configuracionRouter);
apiRouter.use('/pagos', pagosRouter);
apiRouter.use('/clases', clasesRouter);
apiRouter.use('/resumenes', resumenesRouter);
apiRouter.use('/torneos', torneosRouter);
apiRouter.use('/inscripciones', inscripcionesRouter);
apiRouter.use('/auditoria', auditoriaRouter);
apiRouter.use('/usuarios', usuariosRouter);
apiRouter.use('/accesos-portal', accesosPortalRouter);
apiRouter.use('/exportar', exportarRouter);
apiRouter.use('/recibos', recibosRouter);
apiRouter.use('/avisos-transferencia', avisosTransferenciaRouter);
// Portal de alumnos: cuentas y sesión propias, separadas de las del club.
apiRouter.use('/portal', portalRouter);

// Cualquier otra ruta bajo /api: 404 en JSON (y no la página HTML por defecto de Express).
apiRouter.use((_req, res) => {
  res.status(404).json({ error: 'Ruta de la API inexistente' });
});
