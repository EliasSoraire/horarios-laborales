import { useState } from 'react'

/** Pasa cualquier error a un texto corto para mostrar. */
export function mensajeDeError(e) {
  const m = (e && (e.message || e.error_description || String(e))) || ''
  if (/Failed to fetch|NetworkError|Load failed|network/i.test(m)) {
    return 'No hay conexión. Revisá internet y probá de nuevo.'
  }
  if (/Invalid login credentials/i.test(m)) return 'El mail o la contraseña no son correctos.'
  if (/Email not confirmed/i.test(m)) return 'Falta confirmar el mail de esta cuenta.'
  if (/should be different/i.test(m)) return 'La contraseña nueva tiene que ser distinta de la anterior.'
  if (/at least \d+ characters|weak|too short/i.test(m)) return 'La contraseña es muy corta o muy fácil. Usá una más larga.'
  if (/JWT|token/i.test(m)) return 'Tu sesión venció. Volvé a entrar.'
  return m || 'Algo salió mal. Probá de nuevo.'
}

/** Para botones que llaman a la base: maneja "ocupado" y el mensaje de error. */
export function useAccion(app) {
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  async function hacer(fn) {
    setOcupado(true)
    setError('')
    try {
      const r = await fn()
      await app?.recargar()
      return r ?? true
    } catch (e) {
      setError(mensajeDeError(e))
      return null
    } finally {
      setOcupado(false)
    }
  }
  return { ocupado, error, setError, hacer }
}
