import { hoyArgentina } from './lib/fechas.js'
import { HAY_SUPABASE } from './config.js'

// En modo de prueba se puede simular otro día abriendo la app con
// ?hoy=2027-01-13 en la dirección. Con Supabase siempre es el día real.
export function obtenerHoy() {
  if (!HAY_SUPABASE && typeof location !== 'undefined') {
    const simulado = new URLSearchParams(location.search).get('hoy')
    if (/^\d{4}-\d{2}-\d{2}$/.test(simulado || '')) return simulado
  }
  return hoyArgentina()
}
