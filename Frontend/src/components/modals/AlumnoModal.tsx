import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { VALORES_CATEGORIA_DIVISION_ALUMNO } from '../../constants/categoriaDivisionAlumno.constants'
import { VALORES_MES, type Mes } from '../../constants/mes.constants'
import { TIPOS_CUOTA, VALORES_TIPO_CUOTA } from '../../constants/tipoCuota.constants'
import { ErrorApi } from '../../hooks/apiCliente'
import type { Alumno } from '../../types/alumno'
import { FORMAS_BECA, alumnoFormSchema, type AlumnoFormInput } from '../../types/schemas/alumno.schema'
import { Boton } from '../elements/Boton'
import { CampoCheckbox } from '../elements/CampoCheckbox'
import { CampoSelect } from '../elements/CampoSelect'
import { CampoTexto } from '../elements/CampoTexto'
import { ModalBase } from './ModalBase'

interface AlumnoModalProps {
  abierto: boolean
  alumno: Alumno | null
  alCerrar: () => void
  alGuardar: (datos: AlumnoFormInput) => Promise<void>
}

const VALORES_POR_DEFECTO: AlumnoFormInput = {
  nombreCompleto: '',
  telefono: '',
  grupoFamiliar: '',
  esFamiliar: false,
  anioIngreso: new Date().getFullYear(),
  mesIngreso: VALORES_MES[new Date().getMonth()], // por defecto el mes actual: elegir Enero haría que deba los meses anteriores
  activo: true,
  categoriaDivision: VALORES_CATEGORIA_DIVISION_ALUMNO[VALORES_CATEGORIA_DIVISION_ALUMNO.length - 1],
  tipoCuota: TIPOS_CUOTA.NORMAL,
  formaBeca: FORMAS_BECA[0],
  valorBeca: undefined,
  motivoCuota: '',
}

const MES_ACTUAL: Mes = VALORES_MES[new Date().getMonth()]

export function AlumnoModal({ abierto, alumno, alCerrar, alGuardar }: AlumnoModalProps) {
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<AlumnoFormInput>({
    resolver: zodResolver(alumnoFormSchema),
    defaultValues: VALORES_POR_DEFECTO,
  })

  useEffect(() => {
    if (!abierto) return
    setErrorEnvio(null)
    reset(
      alumno
        ? {
            nombreCompleto: alumno.nombreCompleto,
            telefono: alumno.telefono ?? '',
            grupoFamiliar: alumno.grupoFamiliar ?? '',
            esFamiliar: alumno.esFamiliar,
            anioIngreso: alumno.anioIngreso,
            mesIngreso: alumno.mesIngreso,
            activo: alumno.activo,
            categoriaDivision: alumno.categoriaDivision,
            tipoCuota: alumno.tipoCuota ?? TIPOS_CUOTA.NORMAL,
            formaBeca: alumno.becaPorcentaje != null ? FORMAS_BECA[1] : FORMAS_BECA[0],
            valorBeca: alumno.becaPorcentaje != null ? Math.round(alumno.becaPorcentaje * 10000) / 100 : (alumno.becaMonto ?? undefined),
            motivoCuota: alumno.motivoCuota ?? '',
          }
        : VALORES_POR_DEFECTO,
    )
  }, [abierto, alumno, reset])

  const tipoCuota = watch('tipoCuota')
  const formaBeca = watch('formaBeca')

  async function alEnviar(datos: AlumnoFormInput) {
    setErrorEnvio(null)
    try {
      await alGuardar(datos)
      alCerrar()
    } catch (error) {
      setErrorEnvio(error instanceof ErrorApi ? error.message : 'No se pudo guardar el alumno')
    }
  }

  return (
    <ModalBase titulo={alumno ? 'Editar alumno' : 'Nuevo alumno'} abierto={abierto} alCerrar={alCerrar}>
      <form onSubmit={handleSubmit(alEnviar)}>
        <CampoTexto
          id="nombreCompleto"
          etiqueta="Alumno (Apellido, Nombre)"
          error={errors.nombreCompleto?.message}
          {...register('nombreCompleto')}
        />
        <CampoTexto id="telefono" etiqueta="Teléfono (opcional)" error={errors.telefono?.message} {...register('telefono')} />
        <CampoTexto
          id="grupoFamiliar"
          etiqueta="Grupo familiar (opcional)"
          error={errors.grupoFamiliar?.message}
          {...register('grupoFamiliar')}
        />
        <CampoCheckbox id="esFamiliar" etiqueta="Aplica descuento familiar" {...register('esFamiliar')} />
        <CampoTexto
          id="anioIngreso"
          etiqueta="Año de ingreso"
          type="number"
          error={errors.anioIngreso?.message}
          {...register('anioIngreso', { valueAsNumber: true })}
        />
        <CampoSelect
          id="mesIngreso"
          etiqueta="Mes de ingreso"
          opciones={VALORES_MES}
          error={errors.mesIngreso?.message}
          {...register('mesIngreso')}
        />
        <CampoSelect
          id="categoriaDivision"
          etiqueta="Categoría / división"
          opciones={VALORES_CATEGORIA_DIVISION_ALUMNO}
          error={errors.categoriaDivision?.message}
          {...register('categoriaDivision')}
        />
        <CampoCheckbox id="activo" etiqueta="Activo" {...register('activo')} />

        <fieldset className="mb-4 rounded-lg border border-gray-200 p-3">
          <legend className="px-1 text-sm font-medium text-gray-700">Cuota mensual</legend>
          <CampoSelect id="tipoCuota" etiqueta="Tipo de cuota" opciones={VALORES_TIPO_CUOTA} error={errors.tipoCuota?.message} {...register('tipoCuota')} />
          {tipoCuota === TIPOS_CUOTA.BECADA && (
            <>
              <CampoSelect id="formaBeca" etiqueta="La beca se define como" opciones={FORMAS_BECA} {...register('formaBeca')} />
              <CampoTexto
                id="valorBeca"
                etiqueta={formaBeca === FORMAS_BECA[1] ? 'Descuento sobre la cuota (%)' : 'Monto que paga por mes ($)'}
                type="number"
                step="0.01"
                error={errors.valorBeca?.message}
                {...register('valorBeca', { setValueAs: (valor) => (valor === '' || valor == null ? undefined : Number(valor)) })}
              />
              <p className="mb-3 text-xs text-gray-500">La beca reemplaza al descuento familiar: no se suman.</p>
            </>
          )}
          {tipoCuota === TIPOS_CUOTA.EXENTA && (
            <p className="mb-3 text-xs text-gray-500">No paga cuota: sigue activo pero no aparece en Cobrar ni suma deuda.</p>
          )}
          {tipoCuota !== TIPOS_CUOTA.NORMAL && (
            <CampoTexto id="motivoCuota" etiqueta="Motivo (opcional)" error={errors.motivoCuota?.message} {...register('motivoCuota')} />
          )}
          <p className="text-xs text-gray-500">Un cambio de tipo o de monto rige desde {MES_ACTUAL} en adelante; los meses anteriores quedan como estaban.</p>
        </fieldset>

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
    </ModalBase>
  )
}
