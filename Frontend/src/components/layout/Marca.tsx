import escudo from '../../assets/escudoTMR.png'

interface MarcaProps {
  tamanio?: 'chica' | 'grande'
  claro?: boolean // texto blanco, para fondos azul marino
  leyenda?: string
}

// Escudo + nombre del club: menú lateral, barra superior del celular y login.
export function Marca({ tamanio = 'chica', claro = false, leyenda = 'Gestión del club' }: MarcaProps) {
  const grande = tamanio === 'grande'
  return (
    <div className="flex items-center gap-3">
      <img src={escudo} alt="Escudo de TMR" className={grande ? 'h-14 w-auto' : 'h-9 w-auto'} />
      <div className="leading-tight">
        <p className={`font-bold tracking-tight ${grande ? 'text-2xl' : 'text-base'} ${claro ? 'text-white' : 'text-marino-800'}`}>
          TMR
        </p>
        <p className={`text-xs font-medium ${claro ? 'text-acento-300' : 'text-gray-500'}`}>{leyenda}</p>
      </div>
    </div>
  )
}
