import { HAY_SUPABASE } from '../config.js'

// Si hay .env con los datos de Supabase, usa Supabase. Si no, el modo de prueba.
export async function obtenerBackend() {
  if (HAY_SUPABASE) return (await import('./supabase.js')).backendSupabase
  return (await import('./demo.js')).backendDemo
}
