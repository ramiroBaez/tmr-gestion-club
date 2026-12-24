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
