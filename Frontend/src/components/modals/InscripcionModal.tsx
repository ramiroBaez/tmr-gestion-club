import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { FORMATO_PESOS, fechaDeHoyIso } from '../../constants/formato.constants'
import { TIPOS_INSCRIPCION_TORNEO } from '../../constants/tipoInscripcionTorneo.constants'
import { ErrorApi } from '../../hooks/apiCliente'
import type { Alumno } from '../../types/alumno'
import type { InscripcionConRelaciones } from '../../types/inscripcion'
import { inscripcionFormSchema, type InscripcionFormInput } from '../../types/schemas/inscripcion.schema'
import type { TorneoConResumen } from '../../types/torneo'
import { Boton } from '../elements/Boton'
import { CampoCheckbox } from '../elements/CampoCheckbox'
import { CampoSelect } from '../elements/CampoSelect'
import { SelectorAlumno } from '../elements/SelectorAlumno'
import { CampoTexto } from '../elements/CampoTexto'
import { ModalBase } from './ModalBase'

interface InscripcionModalProps {
  abierto: boolean
  inscripcion: InscripcionConRelaciones | null
  torneos: TorneoConResumen[]
  alumnos: Alumno[]
  categorias: string[]
  alCerrar: () => void
  alGuardar: (datos: InscripcionFormInput) => Promise<void>
}

function valoresIniciales(inscripcion: InscripcionConRelaciones | null): InscripcionFormInput {
  if (!inscripcion) return { torneoId: '', alumnoId: '', pagoTotal: false }
  return {
    torneoId: inscripcion.torneoId,
    alumnoId: inscripcion.alumnoId,
    categoriaEdad1: inscripcion.categoriaEdad1 ?? undefined,
    categoriaEdad2: inscripcion.categoriaEdad2 ?? undefined,
    pagoTotal: inscripcion.pagoTotal,
    pagoParcial: inscripcion.pagoParcial ?? undefined,
    fechaPago: inscripcion.fechaPago ?? undefined,
  }
}

const numeroOpcional = (valor: unknown) => (valor === '' || valor === null ? undefined : Number(valor))
const textoOpcional = (valor: unknown) => (valor === '' || valor === null ? undefined : valor)

function FormularioInscripcion({ inscripcion, torneos, alumnos, categorias, alCerrar, alGuardar }: Omit<InscripcionModalProps, 'abierto'>) {
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<InscripcionFormInput>({ resolver: zodResolver(inscripcionFormSchema), defaultValues: valoresIniciales(inscripcion) })

  const torneoElegido = torneos.find((t) => t.id === watch('torneoId'))
  const porEdad = torneoElegido?.tipoInscripcion === TIPOS_INSCRIPCION_TORNEO.POR_EDAD
  const pagoTotal = watch('pagoTotal')
  const registroPagoTotal = register('pagoTotal')

  async function alEnviar(datos: InscripcionFormInput) {
    setErrorEnvio(null)
    try {
      // En torneos "Por categoría" no van categorías; sin "Pagó todo" no va fecha.
      await alGuardar({
        ...datos,
        categoriaEdad1: porEdad ? datos.categoriaEdad1 : undefined,
        categoriaEdad2: porEdad ? datos.categoriaEdad2 : undefined,
        pagoParcial: datos.pagoTotal ? undefined : datos.pagoParcial,
        fechaPago: datos.pagoTotal ? datos.fechaPago : undefined,
      })
      alCerrar()
    } catch (error) {
      setErrorEnvio(error instanceof ErrorApi ? error.message : 'No se pudo guardar la inscripción')
    }
  }

  // Como la lista "ListaTorneosActivos" del Excel: para inscribir solo torneos activos, por fecha.
  // Al editar se mantiene el torneo actual aunque esté cerrado (se pueden seguir registrando pagos).
  const opcionesTorneo = torneos
    .filter((t) => !t.cerrado || t.id === inscripcion?.torneoId)
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
    .map((t) => ({ valor: t.id, etiqueta: `${t.nombre} (${t.fecha.split('-').reverse().join('/')})${t.cerrado ? ' — cerrado' : ''}` }))

  return (
          <form onSubmit={handleSubmit(alEnviar)}>
        <CampoSelect
          id="torneoId"
          etiqueta="Torneo"
          opciones={opcionesTorneo}
          textoVacio="Elegir torneo…"
          error={errors.torneoId?.message}
          {...register('torneoId')}
        />
        <SelectorAlumno
          alumnos={alumnos}
          valorActual={watch('alumnoId')}
          error={errors.alumnoId?.message}
          {...register('alumnoId')}
        />
        {porEdad && (
          <div className="grid grid-cols-2 gap-x-3">
            <CampoSelect
              id="categoriaEdad1"
              etiqueta="1ª categoría"
              opciones={categorias}
              textoVacio="Sin elegir"
              error={errors.categoriaEdad1?.message}
              {...register('categoriaEdad1', { setValueAs: textoOpcional })}
            />
            <CampoSelect
              id="categoriaEdad2"
              etiqueta="2ª categoría (opcional)"
              opciones={categorias}
              textoVacio="Ninguna"
              error={errors.categoriaEdad2?.message}
              {...register('categoriaEdad2', { setValueAs: textoOpcional })}
            />
          </div>
        )}
        {inscripcion && (
          <p className="mb-3 text-sm text-gray-700">
            Monto a pagar: <span className="font-semibold">{FORMATO_PESOS.format(inscripcion.montoAPagar)}</span>
            {!inscripcion.pagoTotal && !inscripcion.pagoParcial && (
              <span className="text-xs text-gray-500"> (queda fijo con el primer pago)</span>
            )}
          </p>
        )}
        <CampoCheckbox
          id="pagoTotal"
          etiqueta="Pagó todo"
          {...registroPagoTotal}
          onChange={(evento) => {
            registroPagoTotal.onChange(evento)
            // Como en el Excel: al marcar "Pagó todo" la fecha se completa sola con hoy.
            if (evento.target.checked && !getValues('fechaPago')) setValue('fechaPago', fechaDeHoyIso())
          }}
        />
        {pagoTotal ? (
          <CampoTexto
            id="fechaPago"
            etiqueta="Fecha de pago"
            type="date"
            error={errors.fechaPago?.message}
            {...register('fechaPago', { setValueAs: textoOpcional })}
          />
        ) : (
          <CampoTexto
            id="pagoParcial"
            etiqueta="Pago parcial (si pagó una parte)"
            type="number"
            step="0.01"
            error={errors.pagoParcial?.message}
            {...register('pagoParcial', { setValueAs: numeroOpcional })}
          />
        )}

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
export function InscripcionModal(props: InscripcionModalProps) {
  return (
    <ModalBase titulo={props.inscripcion ? 'Editar inscripción' : 'Nueva inscripción'} abierto={props.abierto} alCerrar={props.alCerrar}>
      <FormularioInscripcion {...props} />
    </ModalBase>
  )
}
