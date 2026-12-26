try {
  process.loadEnvFile();
} catch {
  // En producción las variables de entorno las inyecta la plataforma (Render, etc.)
}

const { validarEntorno } = await import('./lib/entorno.js');
validarEntorno();

const { crearApp } = await import('./app.js');

const puerto = Number(process.env.PORT ?? 4000);
const app = crearApp();

app.listen(puerto, () => {
  console.log(`Backend TMR escuchando en http://localhost:${puerto}`);
});

// Registro de auditoría: se conservan 2 años. Se limpia al arrancar y una vez por día.
const { borrarRegistrosVencidos } = await import('./lib/auditoria.js');
const limpiarAuditoria = () =>
  borrarRegistrosVencidos()
    .then((borrados) => borrados > 0 && console.log(`Auditoría: ${borrados} registros de más de 2 años borrados.`))
    .catch((error: unknown) => console.error('No se pudo limpiar la auditoría:', error));
void limpiarAuditoria();
setInterval(limpiarAuditoria, 24 * 60 * 60 * 1000).unref();

// Fotos de comprobantes de transferencia: se borran a los 3 meses de confirmado o rechazado el aviso.
const { borrarFotosVencidas } = await import('./lib/avisosTransferencia.js');
const limpiarFotos = () => borrarFotosVencidas().catch((error: unknown) => console.error('No se pudieron borrar las fotos vencidas:', error));
void limpiarFotos();
setInterval(limpiarFotos, 24 * 60 * 60 * 1000).unref();

// Comprobantes de pago por mail: cada 5 minutos, para que salgan antes de que el servidor gratis se duerma (15 min sin visitas).
const { enviarRecibosPendientes } = await import('./lib/recibos.js');
const revisarRecibos = () => enviarRecibosPendientes().catch((error: unknown) => console.error('No se pudieron mandar los comprobantes:', error));
void revisarRecibos();
setInterval(revisarRecibos, 5 * 60 * 1000).unref();

// Recordatorios de pago: se revisa al arrancar y cada 15 minutos. En el plan gratis de Render el servidor se duerme
// sin visitas; por eso cada tanda tiene varios días para salir (ver lib/recordatorios.ts).
const { enviarRecordatorios } = await import('./lib/recordatorios.js');
const revisarRecordatorios = () =>
  enviarRecordatorios()
    .then((enviados) => enviados > 0 && console.log(`Recordatorios de pago enviados: ${enviados}.`))
    .catch((error: unknown) => console.error('No se pudieron mandar los recordatorios:', error));
void revisarRecordatorios();
setInterval(revisarRecordatorios, 15 * 60 * 1000).unref();
