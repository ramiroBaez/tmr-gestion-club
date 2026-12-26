// Contador de intentos por clave en una ventana de tiempo (en memoria del proceso).
// Alcanza para un solo servidor; si algún día corren varias instancias, habría que pasarlo a la base.

interface Registro {
  cantidad: number;
  venceEn: number; // ms epoch en que se reinicia el contador
}

export class LimiteIntentos {
  private readonly registros = new Map<string, Registro>();

  constructor(
    private readonly maximo: number,
    private readonly ventanaMs: number,
  ) {
    // Limpieza periódica para que el mapa no crezca sin fin; unref() no frena el cierre del proceso.
    setInterval(() => this.limpiarVencidos(), Math.min(ventanaMs, 60_000)).unref();
  }

  // Milisegundos que faltan para poder volver a intentar, o 0 si todavía no se pasó del máximo.
  bloqueadoPor(clave: string, ahora = Date.now()): number {
    const registro = this.registros.get(clave);
    if (!registro || registro.venceEn <= ahora) return 0;
    return registro.cantidad >= this.maximo ? registro.venceEn - ahora : 0;
  }

  registrar(clave: string, ahora = Date.now()): void {
    const registro = this.registros.get(clave);
    if (!registro || registro.venceEn <= ahora) {
      this.registros.set(clave, { cantidad: 1, venceEn: ahora + this.ventanaMs });
    } else {
      registro.cantidad += 1;
    }
  }

  reiniciar(clave: string): void {
    this.registros.delete(clave);
  }

  private limpiarVencidos(ahora = Date.now()): void {
    for (const [clave, registro] of this.registros) {
      if (registro.venceEn <= ahora) this.registros.delete(clave);
    }
  }
}

export const QUINCE_MINUTOS = 15 * 60_000;

// Topes de ingreso. Cuentan los intentos FALLIDOS (los exitosos no):
// - 5 por cuenta desde una misma IP: frena a quien prueba contraseñas contra una cuenta.
// - 20 por IP en total: frena a quien prueba muchas cuentas distintas.
// - 50 por cuenta desde cualquier IP: frena un ataque repartido entre muchas IPs.
export class LimitesDeIngreso {
  private readonly porIpYCuenta = new LimiteIntentos(5, QUINCE_MINUTOS);
  private readonly porIp = new LimiteIntentos(20, QUINCE_MINUTOS);
  private readonly porCuenta = new LimiteIntentos(50, QUINCE_MINUTOS);

  bloqueadoPor(ip: string, cuenta: string): number {
    return Math.max(this.porIpYCuenta.bloqueadoPor(`${ip}|${cuenta}`), this.porIp.bloqueadoPor(ip), this.porCuenta.bloqueadoPor(cuenta));
  }

  registrarFallido(ip: string, cuenta: string): void {
    this.porIpYCuenta.registrar(`${ip}|${cuenta}`);
    this.porIp.registrar(ip);
    this.porCuenta.registrar(cuenta);
  }

  registrarIngreso(ip: string, cuenta: string): void {
    this.porIpYCuenta.reiniciar(`${ip}|${cuenta}`);
  }

  // Contraseña recién restablecida: puede entrar en el acto aunque estuviera bloqueado.
  desbloquear(ip: string, cuenta: string): void {
    this.porIpYCuenta.reiniciar(`${ip}|${cuenta}`);
    this.porCuenta.reiniciar(cuenta);
  }
}

export const minutosParaReintentar = (ms: number) => Math.max(1, Math.ceil(ms / 60_000));
