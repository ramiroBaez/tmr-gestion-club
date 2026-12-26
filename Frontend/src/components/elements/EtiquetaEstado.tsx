// Etiqueta de color para los estados calculados, con los mismos colores que el formato
// condicional del Excel: verde = pagado, rojo = debe, amarillo = por vencer/parcial, gris = inactivo.
const VERDE = ['bg-emerald-50 text-emerald-700 ring-emerald-600/20', 'bg-emerald-500']
const ROJO = ['bg-red-50 text-red-700 ring-red-600/20', 'bg-red-500']
const AMARILLO = ['bg-amber-50 text-amber-700 ring-amber-600/25', 'bg-amber-500']
const NARANJA = ['bg-orange-50 text-orange-700 ring-orange-600/20', 'bg-orange-500']
const GRIS = ['bg-gray-50 text-gray-600 ring-gray-500/20', 'bg-gray-400']
const AZUL = ['bg-brand-50 text-brand-dark ring-brand/20', 'bg-brand']

const COLORES_POR_ESTADO: Record<string, string[]> = {
  Pagó: VERDE,
  Pagado: VERDE,
  Debe: ROJO,
  Pendiente: ROJO,
  'Por vencer': AMARILLO,
  Parcial: AMARILLO,
  Inactivo: GRIS,
  'En revisión': AMARILLO,
  Exento: AZUL,
  'Falta precio en Config': NARANJA,
  'Falta categoría': NARANJA,
  Activo: AZUL,
  'Listo para cerrar': AMARILLO,
  Cerrado: GRIS,
  // Acciones del registro de auditoría (página Actividad).
  Crear: VERDE,
  Editar: AZUL,
  Borrar: ROJO,
  Ingreso: GRIS,
  'Ingreso fallido': NARANJA,
  'Cambiar contraseña': AZUL,
  'Pedir recuperación': AMARILLO,
  'Restablecer contraseña': AZUL,
  'Enviar recordatorios': AZUL,
  'Registrar pago': VERDE,
  'Deshacer pago': AMARILLO,
  Descargar: GRIS,
  'Avisar transferencia': AMARILLO,
  'Confirmar transferencia': VERDE,
  'Rechazar transferencia': ROJO,
}

export function EtiquetaEstado({ estado }: { estado: string }) {
  const [color, punto] = COLORES_POR_ESTADO[estado] ?? GRIS
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${color}`}
    >
      <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${punto}`} />
      {estado}
    </span>
  )
}
