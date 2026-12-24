// Abre wa.me con el recordatorio armado: lo revisa y lo envía la persona.
export function EnlaceWhatsApp({ href }: { href: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-full bg-emerald-50 px-3 py-1.5 text-sm font-semibold text-emerald-700 ring-1 ring-emerald-600/20 transition-colors ring-inset hover:bg-emerald-600 hover:text-white"
    >
      <span aria-hidden className="material-symbols-outlined text-lg!">chat</span>
      WhatsApp
    </a>
  )
}
