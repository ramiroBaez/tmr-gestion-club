import { z } from 'zod';
import { VALORES_MES } from '../../constants/mes.constants';
import { VALORES_CATEGORIA_DIVISION_ALUMNO } from '../../constants/categoriaDivisionAlumno.constants';
import { TIPOS_CUOTA, VALORES_TIPO_CUOTA } from '../../constants/tipoCuota.constants';

export const alumnoSchema = z.object({
  id: z.uuid(),
  nombreCompleto: z.string().min(1, 'El nombre es obligatorio'),
  telefono: z.string().optional(), // opcional, como en el Excel
  grupoFamiliar: z.string().optional(),
  esFamiliar: z.boolean(),
  anioIngreso: z.number().int().min(2000),
  mesIngreso: z.enum(VALORES_MES),
  activo: z.boolean(),
  categoriaDivision: z.enum(VALORES_CATEGORIA_DIVISION_ALUMNO),
});

export type AlumnoInput = z.infer<typeof alumnoSchema>;

// Para el formulario de alta/edición: el id lo genera el backend, nunca se carga a mano.
export const FORMAS_BECA = ['Monto fijo ($)', 'Descuento (%)'] as const;

// La beca se carga como una forma (monto o porcentaje) y un valor; al guardar se convierte a
// becaMonto / becaPorcentaje (ver aPayloadAlumno).
export const alumnoFormSchema = alumnoSchema
  .omit({ id: true })
  .extend({
    tipoCuota: z.enum(VALORES_TIPO_CUOTA),
    formaBeca: z.enum(FORMAS_BECA),
    valorBeca: z.number().nonnegative('No puede ser negativo').optional(),
    motivoCuota: z.string().optional(),
  })
  .superRefine((d, contexto) => {
    if (d.tipoCuota !== TIPOS_CUOTA.BECADA) return;
    if (d.valorBeca === undefined) {
      contexto.addIssue({ code: 'custom', path: ['valorBeca'], message: 'Ingresá el monto o el porcentaje de la beca' });
    } else if (d.formaBeca === FORMAS_BECA[1] && d.valorBeca > 100) {
      contexto.addIssue({ code: 'custom', path: ['valorBeca'], message: 'El descuento no puede pasar de 100%' });
    }
  });
export type AlumnoFormInput = z.infer<typeof alumnoFormSchema>;

// Lo que espera la API: solo la Becada lleva monto o porcentaje (el porcentaje va como proporción 0..1).
export function aPayloadAlumno({ formaBeca, valorBeca, ...resto }: AlumnoFormInput) {
  const becada = resto.tipoCuota === TIPOS_CUOTA.BECADA && valorBeca !== undefined;
  return {
    ...resto,
    becaMonto: becada && formaBeca === FORMAS_BECA[0] ? valorBeca : null,
    becaPorcentaje: becada && formaBeca === FORMAS_BECA[1] ? valorBeca / 100 : null,
  };
}
