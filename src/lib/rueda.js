// Reglas de la rueda: quién va cada día, qué pedidos se pueden hacer,
// los avisos y los conteos. No sabe nada de pantallas ni de Supabase.
//
// La rueda base nunca se guarda: se calcula desde la fecha de inicio.
// Cada cambio aceptado es una "excepción" de ese día que va por encima.

import { diferenciaDias, sumarDias, esDomingo } from './fechas.js'

export const TURNOS = ['manana', 'tarde', 'descansa']

// Día 1, 2 y 3 del ciclo (persona 1, 2 y 3 = posición en la rueda)
const CICLO = [
  { manana: 1, tarde: 2, descansa: 3 },
  { manana: 3, tarde: 1, descansa: 2 },
  { manana: 2, tarde: 3, descansa: 1 },
]

export const AVISO_DIAS_SEGUIDOS = 4
const TOPE_RACHA = 60

/** Arma el contexto con índices para buscar rápido. */
export function crearContexto(datos) {
  const excepcionesPorFecha = new Map()
  for (const e of datos.excepciones || []) excepcionesPorFecha.set(e.fecha, e)
  const feriadosPorFecha = new Map()
  for (const f of datos.feriados || []) feriadosPorFecha.set(f.fecha, f)
  return {
    personas: datos.personas || [],
    config: { avisoDiasSeguidos: AVISO_DIAS_SEGUIDOS, ...(datos.config || {}) },
    feriados: datos.feriados || [],
    excepciones: datos.excepciones || [],
    pedidos: datos.pedidos || [],
    deudas: datos.deudas || [],
    excepcionesPorFecha,
    feriadosPorFecha,
  }
}

/** Quién va cada turno según la rueda pura, o null antes del inicio. */
export function turnosBase(fecha, fechaInicio) {
  const dif = diferenciaDias(fecha, fechaInicio)
  if (dif < 0) return null
  return { ...CICLO[dif % 3] }
}

/** Quién va cada turno ese día, con los cambios aceptados aplicados. */
export function turnosDelDia(ctx, fecha) {
  const base = turnosBase(fecha, ctx.config.fechaInicio)
  if (!base) return null
  const ex = ctx.excepcionesPorFecha.get(fecha)
  if (ex) {
    return { manana: ex.manana, tarde: ex.tarde, descansa: ex.descansa, cambiado: true, base }
  }
  return { ...base, cambiado: false, base }
}

/** 'manana' | 'tarde' | 'descansa' | null */
export function turnoDe(turnos, persona) {
  if (!turnos) return null
  for (const t of TURNOS) if (turnos[t] === persona) return t
  return null
}

export function mismosTurnos(a, b) {
  return !!a && !!b && a.manana === b.manana && a.tarde === b.tarde && a.descansa === b.descansa
}

const soloTurnos = (t) => ({ manana: t.manana, tarde: t.tarde, descansa: t.descansa })

/** Cómo queda el día si se acepta el pedido. */
export function turnosDespues(tipo, antes, de, para) {
  const mio = turnoDe(antes, de)
  const nuevo = soloTurnos(antes)
  if (tipo === 'cambio') {
    nuevo.manana = antes.tarde
    nuevo.tarde = antes.manana
  } else {
    // cubrir o devolver: el otro toma mi turno y yo descanso
    nuevo[mio] = para
    nuevo.descansa = de
  }
  return nuevo
}

export function esPasado(fecha, hoy) {
  return fecha < hoy
}

function pedidoPendienteDe(ctx, persona, fecha) {
  return ctx.pedidos.find((p) => p.estado === 'pendiente' && p.de === persona && p.fecha === fecha)
}

/**
 * Controla si se puede hacer un pedido y calcula a quién va y cómo queda el día.
 * Devuelve { ok: true, para, antes, despues } o { ok: false, error }.
 */
export function calcularPedido(ctx, { tipo, fecha, de, deudaId }, hoy) {
  if (!['cambio', 'cubrir', 'devolver'].includes(tipo)) {
    return { ok: false, error: 'Ese tipo de pedido no existe.' }
  }
  if (!fecha || esPasado(fecha, hoy)) {
    return { ok: false, error: 'No se puede pedir sobre días que ya pasaron.' }
  }
  const turnos = turnosDelDia(ctx, fecha)
  if (!turnos) return { ok: false, error: 'Ese día la rueda todavía no arrancó.' }
  const mio = turnoDe(turnos, de)
  if (!mio) return { ok: false, error: 'No sos parte del equipo.' }
  if (mio === 'descansa') return { ok: false, error: 'Ese día descansás: no hay nada para cambiar.' }
  if (pedidoPendienteDe(ctx, de, fecha)) {
    return { ok: false, error: 'Ya tenés un pedido esperando respuesta para ese día.' }
  }

  let para
  if (tipo === 'cambio') {
    para = mio === 'manana' ? turnos.tarde : turnos.manana
  } else if (tipo === 'cubrir') {
    para = turnos.descansa
  } else {
    const deuda = ctx.deudas.find((d) => d.id === deudaId)
    if (!deuda) return { ok: false, error: 'No encontramos ese día a favor.' }
    if (deuda.acreedor !== de) return { ok: false, error: 'Solo quien cubrió puede usar ese día a favor.' }
    if (deuda.estado !== 'abierta') return { ok: false, error: 'Ese día a favor ya se usó.' }
    if (deuda.compensacion === 'pagar') {
      return { ok: false, error: 'Elegiste cobrar ese día. Si preferís descansar, cambialo en Saldo.' }
    }
    const enCurso = ctx.pedidos.find(
      (p) => p.estado === 'pendiente' && p.tipo === 'devolver' && p.deudaId === deudaId,
    )
    if (enCurso) {
      return { ok: false, error: 'Ya pediste usar ese día a favor. Esperá la respuesta o cancelá ese pedido.' }
    }
    if (turnos.descansa !== deuda.deudor) {
      return { ok: false, error: 'Ese día no descansa quien te debe el día.' }
    }
    para = deuda.deudor
  }

  const antes = soloTurnos(turnos)
  return { ok: true, para, antes, despues: turnosDespues(tipo, antes, de, para) }
}

/**
 * Qué pedidos puedo hacer ese día. Devuelve { motivo } si no hay ninguno,
 * o { opciones: [{ tipo, para, despues, deudaId? }] }.
 */
export function opcionesDelDia(ctx, fecha, yo, hoy) {
  if (esPasado(fecha, hoy)) return { opciones: [], motivo: 'pasado' }
  const turnos = turnosDelDia(ctx, fecha)
  if (!turnos) return { opciones: [], motivo: 'antesDelInicio' }
  if (turnoDe(turnos, yo) === 'descansa') return { opciones: [], motivo: 'descanso' }
  const pendiente = pedidoPendienteDe(ctx, yo, fecha)
  if (pendiente) return { opciones: [], motivo: 'pendiente', pedido: pendiente }

  const opciones = []
  for (const tipo of ['cambio', 'cubrir']) {
    const r = calcularPedido(ctx, { tipo, fecha, de: yo }, hoy)
    if (r.ok) opciones.push({ tipo, para: r.para, despues: r.despues })
  }
  const deudas = ctx.deudas.filter(
    (d) => d.estado === 'abierta' && d.acreedor === yo && d.deudor === turnos.descansa,
  )
  for (const d of deudas) {
    const r = calcularPedido(ctx, { tipo: 'devolver', fecha, de: yo, deudaId: d.id }, hoy)
    if (r.ok) {
      opciones.push({ tipo: 'devolver', para: r.para, despues: r.despues, deudaId: d.id })
      break // con un día a favor alcanza
    }
  }
  return { opciones }
}

/**
 * Controla, al momento de responder, que el pedido siga valiendo.
 * { ok: true, despues } | { ok: false, error } | { ok: false, vencido: true, motivo }
 */
export function controlarRespuesta(ctx, pedido, responde, hoy) {
  if (!pedido) return { ok: false, error: 'No encontramos ese pedido.' }
  if (pedido.estado !== 'pendiente') return { ok: false, error: 'Ese pedido ya no está esperando respuesta.' }
  if (pedido.para !== responde) return { ok: false, error: 'Ese pedido no es para vos.' }
  if (esPasado(pedido.fecha, hoy)) {
    return { ok: false, vencido: true, motivo: 'El día ya pasó.' }
  }
  const ahora = turnosDelDia(ctx, pedido.fecha)
  if (!mismosTurnos(ahora, pedido.antes)) {
    return { ok: false, vencido: true, motivo: 'Los turnos de ese día cambiaron desde que se hizo el pedido.' }
  }
  if (pedido.tipo === 'devolver') {
    const deuda = ctx.deudas.find((d) => d.id === pedido.deudaId)
    if (!deuda || deuda.estado !== 'abierta') {
      return { ok: false, vencido: true, motivo: 'Ese día a favor ya se usó.' }
    }
  }
  return { ok: true, despues: turnosDespues(pedido.tipo, pedido.antes, pedido.de, pedido.para) }
}

/** Función para leer turnos con un día "imaginado" encima. */
function lectorCon(ctx, fecha, despues) {
  return (f) => (f === fecha ? despues : turnosDelDia(ctx, f))
}

function trabaja(turnos, persona) {
  const t = turnoDe(turnos, persona)
  return t === 'manana' || t === 'tarde'
}

/** Cuántos días seguidos trabaja la persona alrededor de la fecha. */
export function rachaDeTrabajo(leer, persona, fecha) {
  if (!trabaja(leer(fecha), persona)) return 0
  let n = 1
  for (let i = 1; i <= TOPE_RACHA && trabaja(leer(sumarDias(fecha, -i)), persona); i++) n++
  for (let i = 1; i <= TOPE_RACHA && trabaja(leer(sumarDias(fecha, i)), persona); i++) n++
  return n
}

function tardesSeguidasDeManana(leer, persona, fecha) {
  const pares = []
  const ayer = sumarDias(fecha, -1)
  const manana = sumarDias(fecha, 1)
  if (turnoDe(leer(ayer), persona) === 'tarde' && turnoDe(leer(fecha), persona) === 'manana') {
    pares.push({ desde: ayer, hasta: fecha })
  }
  if (turnoDe(leer(fecha), persona) === 'tarde' && turnoDe(leer(manana), persona) === 'manana') {
    pares.push({ desde: fecha, hasta: manana })
  }
  return pares
}

/**
 * Avisos (no prohíben) para un cambio en un día. Solo avisa lo que el cambio
 * genera o empeora:
 *  - { tipo: 'tardeManana', persona, desde, hasta }
 *  - { tipo: 'seguidos', persona, dias }
 */
export function calcularAvisos(ctx, fecha, despues) {
  const antes = turnosDelDia(ctx, fecha)
  if (!antes) return []
  const leerAntes = (f) => turnosDelDia(ctx, f)
  const leerDespues = lectorCon(ctx, fecha, despues)
  const limite = ctx.config.avisoDiasSeguidos || AVISO_DIAS_SEGUIDOS
  const avisos = []
  for (const persona of [1, 2, 3]) {
    if (turnoDe(antes, persona) === turnoDe(despues, persona)) continue
    const previos = tardesSeguidasDeManana(leerAntes, persona, fecha)
    for (const par of tardesSeguidasDeManana(leerDespues, persona, fecha)) {
      if (!previos.some((p) => p.desde === par.desde)) avisos.push({ tipo: 'tardeManana', persona, ...par })
    }
    const rachaAntes = rachaDeTrabajo(leerAntes, persona, fecha)
    const rachaDespues = rachaDeTrabajo(leerDespues, persona, fecha)
    if (rachaDespues >= limite && rachaDespues > rachaAntes) {
      avisos.push({ tipo: 'seguidos', persona, dias: rachaDespues })
    }
  }
  return avisos
}

/** Conteos por persona entre dos fechas (inclusive). */
export function conteos(ctx, desde, hasta) {
  const res = {}
  for (const p of [1, 2, 3]) res[p] = { mananas: 0, tardes: 0, descansos: 0, domingos: 0, feriados: 0 }
  for (let f = desde; f <= hasta; f = sumarDias(f, 1)) {
    const t = turnosDelDia(ctx, f)
    if (!t) continue
    res[t.manana].mananas++
    res[t.tarde].tardes++
    res[t.descansa].descansos++
    const domingo = esDomingo(f)
    const feriado = ctx.feriadosPorFecha.has(f)
    for (const p of [t.manana, t.tarde]) {
      if (domingo) res[p].domingos++
      if (feriado) res[p].feriados++
    }
  }
  return res
}

/** Días posibles para devolver un día, los mejores primero. */
export function sugerirDevolucion(ctx, deuda, hoy, cantidadDias = 60) {
  const inicio = hoy > ctx.config.fechaInicio ? hoy : ctx.config.fechaInicio
  const candidatos = []
  for (let i = 0; i < cantidadDias; i++) {
    const fecha = sumarDias(inicio, i)
    const t = turnosDelDia(ctx, fecha)
    if (!t || t.descansa !== deuda.deudor || !trabaja(t, deuda.acreedor)) continue
    const despues = turnosDespues('devolver', t, deuda.acreedor, deuda.deudor)
    const avisos = calcularAvisos(ctx, fecha, despues)
    const racha = rachaDeTrabajo(lectorCon(ctx, fecha, despues), deuda.deudor, fecha)
    const especial = esDomingo(fecha) || ctx.feriadosPorFecha.has(fecha) ? 0 : 1
    candidatos.push({ fecha, turno: turnoDe(t, deuda.acreedor), avisos, racha, especial, orden: i })
  }
  const ordenados = [...candidatos].sort(
    // primero menos avisos, después domingos y feriados (descansar ahí vale más), después lo más cercano
    (a, b) => a.avisos.length - b.avisos.length || a.racha - b.racha || a.especial - b.especial || a.orden - b.orden,
  )
  const mejores = new Set(ordenados.slice(0, 3).map((c) => c.fecha))
  return candidatos.map((c) => ({ ...c, sugerido: mejores.has(c.fecha) }))
}

/** Estado para mostrar: un pendiente de un día que ya pasó se ve como vencido. */
export function estadoVisible(pedido, hoy) {
  if (pedido.estado === 'pendiente' && esPasado(pedido.fecha, hoy)) return 'vencido'
  return pedido.estado
}

export function pedidosParaResponder(ctx, yo, hoy) {
  return ctx.pedidos
    .filter((p) => p.para === yo && estadoVisible(p, hoy) === 'pendiente')
    .sort((a, b) => (a.fecha < b.fecha ? -1 : 1))
}
