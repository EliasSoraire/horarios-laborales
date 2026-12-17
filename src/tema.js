// Tema claro / oscuro. Se guarda en este celular, cada uno elige el suyo.
const CLAVE = 'horarios-tema'
const oscuroDelSistema = window.matchMedia('(prefers-color-scheme: dark)')

/** 'claro' | 'oscuro' | 'sistema' */
export function leerTema() {
  return localStorage.getItem(CLAVE) || 'claro'
}

export function aplicarTema(preferencia = leerTema()) {
  const oscuro = preferencia === 'oscuro' || (preferencia === 'sistema' && oscuroDelSistema.matches)
  document.documentElement.dataset.tema = oscuro ? 'oscuro' : 'claro'
}

export function guardarTema(preferencia) {
  localStorage.setItem(CLAVE, preferencia)
  aplicarTema(preferencia)
}

// Si elegiste "Como el celular" y el celular cambia de modo, la app lo sigue
oscuroDelSistema.addEventListener('change', () => aplicarTema())
