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

export const minutosParaReintentar = (ms: number) => Math.max(1, Math.ceil(ms / 60_000));
