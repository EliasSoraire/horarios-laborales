// Frases que se repiten en varias pantallas.
import { nombreDia, diaYNumero, diaYNumeroMayus } from './lib/fechas.js'
import { turnoDe } from './lib/rueda.js'

export const NOMBRE_TURNO = { manana: 'Mañana', tarde: 'Tarde', descansa: 'Descanso' }
export const LETRA_TURNO = { manana: 'M', tarde: 'T', descansa: 'D' }
export const A_LA = { manana: 'a la mañana', tarde: 'a la tarde' }
export const CLASE_TURNO = { manana: 'c-manana', tarde: 'c-tarde', descansa: 'c-descanso' }

export function nombreDe(ctx, id) {
  return ctx.personas.find((p) => p.id === id)?.nombre || `Persona ${id}`
}

/** "Vos" si soy yo, si no el nombre. */
export function quien(ctx, id, yo) {
  return id === yo ? 'Vos' : nombreDe(ctx, id)
}

export function textoAviso(ctx, aviso, yo) {
  const soyYo = aviso.persona === yo
  const n = nombreDe(ctx, aviso.persona)
  if (aviso.tipo === 'tardeManana') {
    const d = nombreDia(aviso.desde)
    const h = nombreDia(aviso.hasta)
    return soyYo
      ? `Saldrías el ${d} a la tarde y entrarías el ${h} a la mañana.`
      : `${n} saldría el ${d} a la tarde y entraría el ${h} a la mañana.`
  }
  return soyYo ? `Trabajarías ${aviso.dias} días seguidos.` : `${n} trabajaría ${aviso.dias} días seguidos.`
}

export const TEXTO_COMPENSACION = {
  devolver: 'que le devuelvan el día',
  pagar: 'que se lo paguen',
  despues: 'lo decide después',
}

export function formatoPlata(monto) {
  if (monto === null || monto === undefined) return ''
  return '$' + Number(monto).toLocaleString('es-AR', { maximumFractionDigits: 2 })
}

/** Título del pedido visto por quien lo tiene que responder. */
export function tituloPedidoRecibido(ctx, p) {
  const n = nombreDe(ctx, p.de)
  if (p.tipo === 'cambio') return `${n} te pide cambiar el turno`
  if (p.tipo === 'cubrir') return `${n} te pide que lo cubras`
  return `${n} te pide que le devuelvas el día`
}

/** Qué turno haría yo (quien responde) si acepto. */
export function turnoQueTomo(p) {
  return turnoDe(p.antes, p.de)
}

/** "Miércoles 20: pasar a la mañana" para pedidos que hice yo. */
export function resumenPedidoPropio(ctx, p) {
  const mio = turnoDe(p.antes, p.de)
  const dia = diaYNumeroMayus(p.fecha)
  if (p.tipo === 'cambio') return `${dia}: pasar ${mio === 'manana' ? 'a la tarde' : 'a la mañana'}`
  if (p.tipo === 'cubrir') return `${dia}: que te cubran ${A_LA[mio]}`
  return `${dia}: descansar con el día que te debe ${nombreDe(ctx, p.para)}`
}

/** Una línea para el historial, desde mi punto de vista. */
export function resumenHistorial(ctx, p, yo) {
  const dia = diaYNumeroMayus(p.fecha)
  const turno = A_LA[turnoDe(p.antes, p.de)]
  const de = p.de === yo ? 'Vos' : nombreDe(ctx, p.de)
  const para = p.para === yo ? 'vos' : nombreDe(ctx, p.para)
  if (p.tipo === 'cambio') return `${dia}: ${de} pidió cambiar turno con ${para}`
  if (p.tipo === 'cubrir') return `${dia}: ${de} pidió que ${p.para === yo ? 'lo cubras' : `lo cubra ${para}`} ${turno}`
  return `${dia}: ${de} pidió que ${p.para === yo ? 'le devuelvas' : `le devuelva ${para}`} el día`
}

export const TEXTO_ESTADO = {
  pendiente: 'Esperando',
  aceptado: 'Aceptado',
  rechazado: 'Rechazado',
  cancelado: 'Cancelado',
  vencido: 'Vencido',
}

/** "La cubriste el miércoles 6 a la tarde." */
export function textoDeuda(ctx, d, yo) {
  const dia = diaYNumero(d.fecha)
  if (d.acreedor === yo) return `Cubriste a ${nombreDe(ctx, d.deudor)} el ${dia} ${A_LA[d.turno]}.`
  if (d.deudor === yo) return `${nombreDe(ctx, d.acreedor)} te cubrió el ${dia} ${A_LA[d.turno]}.`
  return `${nombreDe(ctx, d.acreedor)} cubrió a ${nombreDe(ctx, d.deudor)} el ${dia} ${A_LA[d.turno]}.`
}
