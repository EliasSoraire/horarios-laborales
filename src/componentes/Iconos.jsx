const base = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }

export const IconoCalendario = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" {...base}>
    <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
  </svg>
)
export const IconoPedidos = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" {...base}>
    <path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4" />
  </svg>
)
export const IconoSaldo = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" {...base}>
    <path d="M6 20v-7M12 20V5M18 20v-10" />
  </svg>
)
export const IconoAtras = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" {...base}><path d="M15 5l-7 7 7 7" /></svg>
)
export const IconoAdelante = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" {...base}><path d="M9 5l7 7-7 7" /></svg>
)
export const IconoAviso = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" {...base} stroke="#D9480F">
    <path d="M12 4l9 16H3z" /><path d="M12 10v4M12 17.2v.1" />
  </svg>
)
