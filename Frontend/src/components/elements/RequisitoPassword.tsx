// Requisito con tilde verde cuando se cumple (se actualiza mientras se escribe).
export function RequisitoPassword({ cumplido, texto }: { cumplido: boolean; texto: string }) {
  return (
    <li className={`flex items-center gap-2 text-sm ${cumplido ? 'text-emerald-700' : 'text-gray-500'}`}>
      <span aria-hidden className={`material-symbols-outlined text-lg! ${cumplido ? 'text-emerald-600' : 'text-gray-300'}`}>
        {cumplido ? 'check_circle' : 'radio_button_unchecked'}
      </span>
      {texto}
      <span className="sr-only">{cumplido ? '(cumplido)' : '(falta)'}</span>
    </li>
  )
}
