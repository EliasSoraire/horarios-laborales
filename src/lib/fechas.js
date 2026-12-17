// Fechas como texto 'AAAA-MM-DD'. Toda la cuenta se hace en UTC para que
// el horario de verano o la zona del celular no corran los días.

export const ZONA = 'America/Argentina/Buenos_Aires'

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const DIAS_CORTOS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
  'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

export function aUTC(fecha) {
  const [a, m, d] = fecha.split('-').map(Number)
  return Date.UTC(a, m - 1, d)
}

export function desdeUTC(ms) {
  return new Date(ms).toISOString().slice(0, 10)
}

export function sumarDias(fecha, n) {
  return desdeUTC(aUTC(fecha) + n * 86400000)
}

export function diferenciaDias(a, b) {
  return Math.round((aUTC(a) - aUTC(b)) / 86400000)
}

/** 0 = domingo ... 6 = sábado */
export function diaSemana(fecha) {
  return new Date(aUTC(fecha)).getUTCDay()
}

export function esDomingo(fecha) {
  return diaSemana(fecha) === 0
}

/** Hoy en Argentina, sin importar la zona horaria del celular. */
export function hoyArgentina(ahora = new Date()) {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(ahora)
  const v = (t) => partes.find((p) => p.type === t).value
  return `${v('year')}-${v('month')}-${v('day')}`
}

export function primerDiaDelMes(fecha) {
  return fecha.slice(0, 8) + '01'
}

export function sumarMeses(fecha, n) {
  const [a, m] = fecha.split('-').map(Number)
  const total = a * 12 + (m - 1) + n
  const na = Math.floor(total / 12)
  const nm = (total % 12) + 1
  return `${na}-${String(nm).padStart(2, '0')}-01`
}

export function diasDelMes(fecha) {
  const inicio = primerDiaDelMes(fecha)
  const fin = sumarMeses(inicio, 1)
  const lista = []
  for (let f = inicio; f < fin; f = sumarDias(f, 1)) lista.push(f)
  return lista
}

export function numeroDia(fecha) {
  return Number(fecha.slice(8, 10))
}

const mayus = (t) => t.charAt(0).toUpperCase() + t.slice(1)

/** "Enero 2027" */
export function nombreMes(fecha) {
  const [a, m] = fecha.split('-').map(Number)
  return `${mayus(MESES[m - 1])} ${a}`
}

/** "sábado 16 de enero" */
export function fechaLarga(fecha) {
  const [, m, d] = fecha.split('-').map(Number)
  return `${DIAS[diaSemana(fecha)]} ${d} de ${MESES[m - 1]}`
}

/** "Sábado 16 de enero" */
export function fechaLargaMayus(fecha) {
  return mayus(fechaLarga(fecha))
}

/** "sábado 16" */
export function diaYNumero(fecha) {
  return `${DIAS[diaSemana(fecha)]} ${numeroDia(fecha)}`
}

export function diaYNumeroMayus(fecha) {
  return mayus(diaYNumero(fecha))
}

/** "Sáb 16" */
export function diaCorto(fecha) {
  return `${DIAS_CORTOS[diaSemana(fecha)]} ${numeroDia(fecha)}`
}

/** "sábado" */
export function nombreDia(fecha) {
  return DIAS[diaSemana(fecha)]
}

/** "16/1/2027" */
export function fechaNumerica(fecha) {
  const [a, m, d] = fecha.split('-').map(Number)
  return `${d}/${m}/${a}`
}
