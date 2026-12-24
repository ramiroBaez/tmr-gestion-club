import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { ErrorApi } from '../../hooks/apiCliente'
import type { PrecioPorEdadConTorneo } from '../../types/precioPorEdad'
import { precioPorEdadFormSchema, type PrecioPorEdadFormInput } from '../../types/schemas/precioPorEdad.schema'
import type { TorneoConResumen } from '../../types/torneo'
import { Boton } from '../elements/Boton'
import { CampoSelect } from '../elements/CampoSelect'
import { CampoTexto } from '../elements/CampoTexto'
import { ModalBase } from './ModalBase'

interface PrecioPorEdadModalProps {
  abierto: boolean
  precio: PrecioPorEdadConTorneo | null
  torneos: TorneoConResumen[] // solo torneos "Por edad"
  categorias: string[]
  torneoInicial?: string
  alCerrar: () => void
  alGuardar: (datos: PrecioPorEdadFormInput) => Promise<void>
}

const numeroOpcional = (valor: unknown) => (valor === '' || valor === null ? undefined : Number(valor))

// En alta los montos arrancan vacíos (zod pide el precio al guardar).
function valoresIniciales(precio: PrecioPorEdadConTorneo | null, torneoInicial?: string): Partial<PrecioPorEdadFormInput> {
  if (!precio) return { torneoId: torneoInicial ?? '', categoriaEdad: '' }
  return {
    torneoId: precio.torneoId,
    categoriaEdad: precio.categoriaEdad,
    precio: precio.precio,
    precioDosCategorias: precio.precioDosCategorias ?? undefined,
  }
}

function FormularioPrecioPorEdad({ precio, torneos, categorias, torneoInicial, alCerrar, alGuardar }: Omit<PrecioPorEdadModalProps, 'abierto'>) {
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<PrecioPorEdadFormInput>({ resolver: zodResolver(precioPorEdadFormSchema), defaultValues: valoresIniciales(precio, torneoInicial) })

  async function alEnviar(datos: PrecioPorEdadFormInput) {
    setErrorEnvio(null)
    try {
      await alGuardar(datos)
      alCerrar()
    } catch (error) {
      setErrorEnvio(error instanceof ErrorApi ? error.message : 'No se pudo guardar el precio')
    }
  }

  return (
          <form onSubmit={handleSubmit(alEnviar)}>
        <CampoSelect
          id="torneoId"
          etiqueta="Torneo"
          opciones={torneos.map((t) => ({ valor: t.id, etiqueta: `${t.nombre} (${t.fecha.slice(0, 4)})` }))}
          textoVacio="Elegir torneo…"
          error={errors.torneoId?.message}
          {...register('torneoId')}
        />
        <CampoSelect
          id="categoriaEdad"
          etiqueta="Categoría de edad"
          opciones={categorias}
          textoVacio="Elegir categoría…"
          error={errors.categoriaEdad?.message}
          {...register('categoriaEdad')}
        />
        <CampoTexto
          id="precio"
          etiqueta="Precio"
          type="number"
          step="0.01"
          error={errors.precio?.message}
          {...register('precio', { setValueAs: numeroOpcional })}
        />
        <CampoTexto
          id="precioDosCategorias"
          etiqueta="Precio 2 categorías (opcional)"
          type="number"
          step="0.01"
          error={errors.precioDosCategorias?.message}
          {...register('precioDosCategorias', { setValueAs: numeroOpcional })}
        />
        <p className="mb-3 text-xs text-gray-500">
          Precio 2 categorías: el total si se anota en 2. Va en la fila de su 1ª categoría. Si no está cargado, se
          suman los precios de las dos categorías.
        </p>

        {errorEnvio && <p className="mb-3 text-xs text-red-600">{errorEnvio}</p>}

        <div className="mt-4 flex justify-end gap-2">
          <Boton variante="secundario" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Guardando…' : 'Guardar'}
          </Boton>
        </div>
      </form>
  )
}

// El formulario se monta de cero cada vez que se abre el modal (ModalBase no renderiza nada cerrado),
// así los valores por defecto se toman siempre del registro elegido. `reset` de react-hook-form
// ignora los campos en undefined y dejaba valores de la apertura anterior.
export function PrecioPorEdadModal(props: PrecioPorEdadModalProps) {
  return (
    <ModalBase titulo={props.precio ? 'Editar precio por edad' : 'Nuevo precio por edad'} abierto={props.abierto} alCerrar={props.alCerrar}>
      <FormularioPrecioPorEdad {...props} />
    </ModalBase>
  )
}
