// Las mismas operaciones que hacen las funciones SQL de Supabase, pero sobre
// datos en memoria. Las usa el modo de prueba. Cada una devuelve datos nuevos
// (no modifica los que recibe) o tira un Error con un mensaje para mostrar.

import {
  crearContexto, calcularPedido, controlarRespuesta, turnosBase, turnoDe, mismosTurnos,
} from './rueda.js'

const COMPENSACIONES = ['devolver', 'pagar', 'despues']

function error(msg) {
  return new Error(msg)
}

function controlarMonto(monto) {
  if (monto === null || monto === undefined || monto === '') return null
  const n = Number(monto)
  if (!Number.isFinite(n) || n < 0) throw error('El monto tiene que ser un número positivo.')
  return n
}

export function crearPedido(datos, yo, { tipo, fecha, mensaje, deudaId }, hoy, { id, ahora }) {
  const ctx = crearContexto(datos)
  const r = calcularPedido(ctx, { tipo, fecha, de: yo, deudaId }, hoy)
  if (!r.ok) throw error(r.error)
  const texto = (mensaje || '').trim()
  if (texto.length > 300) throw error('El mensaje es muy largo (máximo 300 letras).')
  const pedido = {
    id, tipo, fecha, de: yo, para: r.para, mensaje: texto || null, estado: 'pendiente',
    antes: r.antes, deudaId: tipo === 'devolver' ? deudaId : null,
    compensacion: null, monto: null, creadoEn: ahora, respondidoEn: null,
  }
  return { ...datos, pedidos: [...datos.pedidos, pedido] }
}

export function responderPedido(datos, yo, { id, acepta, compensacion, monto }, hoy, { nuevoId, ahora }) {
  const ctx = crearContexto(datos)
  const pedido = datos.pedidos.find((p) => p.id === id)
  const control = controlarRespuesta(ctx, pedido, yo, hoy)
  if (!control.ok && !control.vencido) throw error(control.error)

  const actualizar = (cambios) => datos.pedidos.map((p) => (p.id === id ? { ...p, ...cambios } : p))

  if (!acepta) {
    return { datos: { ...datos, pedidos: actualizar({ estado: 'rechazado', respondidoEn: ahora }) }, resultado: 'rechazado' }
  }
  if (control.vencido) {
    return {
      datos: { ...datos, pedidos: actualizar({ estado: 'vencido', respondidoEn: ahora }) },
      resultado: 'vencido', motivo: control.motivo,
    }
  }

  let comp = null
  let montoFinal = null
  if (pedido.tipo === 'cubrir') {
    if (!COMPENSACIONES.includes(compensacion)) throw error('Elegí cómo lo arreglan.')
    comp = compensacion
    montoFinal = comp === 'pagar' ? controlarMonto(monto) : null
  }

  const despues = control.despues
  const base = turnosBase(pedido.fecha, ctx.config.fechaInicio)
  const excepciones = datos.excepciones.filter((e) => e.fecha !== pedido.fecha)
  if (!mismosTurnos(despues, base)) excepciones.push({ fecha: pedido.fecha, ...despues, pedidoId: id })

  const pedidos = datos.pedidos.map((p) => {
    if (p.id === id) return { ...p, estado: 'aceptado', respondidoEn: ahora, compensacion: comp, monto: montoFinal }
    if (p.estado === 'pendiente' && p.fecha === pedido.fecha) return { ...p, estado: 'vencido', respondidoEn: ahora }
    return p
  })

  let deudas = datos.deudas
  if (pedido.tipo === 'cubrir') {
    deudas = [...deudas, {
      id: nuevoId, pedidoId: id, acreedor: pedido.para, deudor: pedido.de, fecha: pedido.fecha,
      turno: turnoDe(pedido.antes, pedido.de), compensacion: comp, monto: montoFinal,
      estado: 'abierta', saldadaCon: null, saldadaPedidoId: null, creadaEn: ahora, saldadaEn: null,
    }]
  } else if (pedido.tipo === 'devolver') {
    deudas = deudas.map((d) => (d.id === pedido.deudaId
      ? { ...d, estado: 'saldada', saldadaCon: 'devolucion', saldadaPedidoId: id, saldadaEn: ahora }
      : d))
  }

  return { datos: { ...datos, excepciones, pedidos, deudas }, resultado: 'aceptado' }
}

export function cancelarPedido(datos, yo, id, ahora) {
  const pedido = datos.pedidos.find((p) => p.id === id)
  if (!pedido) throw error('No encontramos ese pedido.')
  if (pedido.de !== yo) throw error('Solo quien hizo el pedido lo puede cancelar.')
  if (pedido.estado !== 'pendiente') throw error('Ese pedido ya no está esperando respuesta.')
  return {
    ...datos,
    pedidos: datos.pedidos.map((p) => (p.id === id ? { ...p, estado: 'cancelado', respondidoEn: ahora } : p)),
  }
}

function deudaDelAcreedor(datos, yo, deudaId) {
  const deuda = datos.deudas.find((d) => d.id === deudaId)
  if (!deuda) throw error('No encontramos ese día a favor.')
  if (deuda.acreedor !== yo) throw error('Solo quien cubrió puede cambiar esto.')
  if (deuda.estado !== 'abierta') throw error('Ese día a favor ya está saldado.')
  return deuda
}

function vencerDevoluciones(pedidos, deudaId, ahora) {
  return pedidos.map((p) => (p.estado === 'pendiente' && p.tipo === 'devolver' && p.deudaId === deudaId
    ? { ...p, estado: 'vencido', respondidoEn: ahora }
    : p))
}

export function cambiarCompensacion(datos, yo, { deudaId, compensacion, monto }, ahora) {
  deudaDelAcreedor(datos, yo, deudaId)
  if (!COMPENSACIONES.includes(compensacion)) throw error('Esa forma de arreglar no existe.')
  const montoFinal = compensacion === 'pagar' ? controlarMonto(monto) : null
  return {
    ...datos,
    deudas: datos.deudas.map((d) => (d.id === deudaId ? { ...d, compensacion, monto: montoFinal } : d)),
    pedidos: compensacion === 'pagar' ? vencerDevoluciones(datos.pedidos, deudaId, ahora) : datos.pedidos,
  }
}

export function marcarPagado(datos, yo, deudaId, ahora) {
  deudaDelAcreedor(datos, yo, deudaId)
  return {
    ...datos,
    deudas: datos.deudas.map((d) => (d.id === deudaId
      ? { ...d, compensacion: 'pagar', estado: 'saldada', saldadaCon: 'pago', saldadaEn: ahora }
      : d)),
    pedidos: vencerDevoluciones(datos.pedidos, deudaId, ahora),
  }
}

export function agregarFeriado(datos, { fecha, nombre }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha || '')) throw error('Elegí una fecha.')
  const texto = (nombre || '').trim() || 'Feriado'
  if (texto.length > 80) throw error('El nombre es muy largo.')
  const feriados = datos.feriados.filter((f) => f.fecha !== fecha)
  feriados.push({ fecha, nombre: texto })
  feriados.sort((a, b) => (a.fecha < b.fecha ? -1 : 1))
  return { ...datos, feriados }
}

export function quitarFeriado(datos, fecha) {
  return { ...datos, feriados: datos.feriados.filter((f) => f.fecha !== fecha) }
}
