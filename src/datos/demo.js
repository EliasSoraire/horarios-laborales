// Modo de prueba: los datos viven en este navegador (localStorage).
// Cada pestaña puede ser una persona distinta, así se prueba pedir en una
// y aceptar en otra; los cambios se ven en vivo entre pestañas.

import { PERSONAS_POR_DEFECTO, CONFIG_POR_DEFECTO, FERIADOS_2027 } from '../config.js'
import * as op from '../lib/operaciones.js'
import { obtenerHoy } from '../hoy.js'

const CLAVE_DATOS = 'horarios-demo-datos-v1'
const CLAVE_PERSONA = 'horarios-demo-persona'

const nuevoId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()))
const ahora = () => new Date().toISOString()

function datosDeEjemplo() {
  const t = '2026-12-01T12:00:00.000Z'
  return {
    personas: PERSONAS_POR_DEFECTO,
    config: CONFIG_POR_DEFECTO,
    feriados: FERIADOS_2027,
    excepciones: [
      // Persona 3 y Elias cambiaron mañana por tarde el viernes 8
      { fecha: '2027-01-08', manana: 1, tarde: 3, descansa: 2, pedidoId: 'ej-1' },
      // Elias cubrió a Persona 3 el miércoles 6 a la tarde
      { fecha: '2027-01-06', manana: 2, tarde: 1, descansa: 3, pedidoId: 'ej-2' },
    ],
    pedidos: [
      {
        id: 'ej-1', tipo: 'cambio', fecha: '2027-01-08', de: 3, para: 1, mensaje: null,
        estado: 'aceptado', antes: { manana: 3, tarde: 1, descansa: 2 }, deudaId: null,
        compensacion: null, monto: null, creadoEn: t, respondidoEn: t,
      },
      {
        id: 'ej-2', tipo: 'cubrir', fecha: '2027-01-06', de: 3, para: 1, mensaje: 'Tengo turno con el médico.',
        estado: 'aceptado', antes: { manana: 2, tarde: 3, descansa: 1 }, deudaId: null,
        compensacion: 'despues', monto: null, creadoEn: t, respondidoEn: t,
      },
      {
        id: 'ej-3', tipo: 'cubrir', fecha: '2027-01-24', de: 2, para: 1, mensaje: 'Tengo un almuerzo familiar.',
        estado: 'pendiente', antes: { manana: 2, tarde: 3, descansa: 1 }, deudaId: null,
        compensacion: null, monto: null, creadoEn: t, respondidoEn: null,
      },
      {
        id: 'ej-4', tipo: 'cambio', fecha: '2027-01-20', de: 1, para: 3, mensaje: null,
        estado: 'pendiente', antes: { manana: 3, tarde: 1, descansa: 2 }, deudaId: null,
        compensacion: null, monto: null, creadoEn: t, respondidoEn: null,
      },
    ],
    deudas: [
      {
        id: 'ej-deuda-1', pedidoId: 'ej-2', acreedor: 1, deudor: 3, fecha: '2027-01-06', turno: 'tarde',
        compensacion: 'despues', monto: null, estado: 'abierta', saldadaCon: null,
        saldadaPedidoId: null, creadaEn: t, saldadaEn: null,
      },
    ],
  }
}

function leer() {
  try {
    const guardado = localStorage.getItem(CLAVE_DATOS)
    if (guardado) return JSON.parse(guardado)
  } catch { /* datos rotos: se vuelve al ejemplo */ }
  const d = datosDeEjemplo()
  localStorage.setItem(CLAVE_DATOS, JSON.stringify(d))
  return d
}

const oyentes = new Set()
const oyentesSesion = new Set()

function guardar(d) {
  localStorage.setItem(CLAVE_DATOS, JSON.stringify(d))
  oyentes.forEach((cb) => cb())
}

window.addEventListener('storage', (e) => {
  if (e.key === CLAVE_DATOS) oyentes.forEach((cb) => cb())
})

function persona() {
  const p = Number(sessionStorage.getItem(CLAVE_PERSONA))
  if (!p) throw new Error('Elegí quién sos.')
  return p
}

// Pequeña espera para que se vean los estados de "cargando"
const esperar = (v) => new Promise((r) => setTimeout(() => r(v), 150))

export const backendDemo = {
  modo: 'demo',

  async obtenerSesion() {
    const p = Number(sessionStorage.getItem(CLAVE_PERSONA))
    return p ? { persona: p } : null
  },
  alCambiarSesion(cb) {
    oyentesSesion.add(cb)
    return () => oyentesSesion.delete(cb)
  },
  async ingresarDemo(p) {
    sessionStorage.setItem(CLAVE_PERSONA, String(p))
    oyentesSesion.forEach((cb) => cb({ persona: p }))
  },
  async salir() {
    sessionStorage.removeItem(CLAVE_PERSONA)
    oyentesSesion.forEach((cb) => cb(null))
  },
  personasDemo() {
    return leer().personas
  },
  reiniciarEjemplo() {
    guardar(datosDeEjemplo())
  },

  async cargar() {
    return esperar(leer())
  },
  suscribir(cb) {
    oyentes.add(cb)
    return () => oyentes.delete(cb)
  },

  async crearPedido({ tipo, fecha, mensaje, deudaId }) {
    guardar(op.crearPedido(leer(), persona(), { tipo, fecha, mensaje, deudaId }, obtenerHoy(), { id: nuevoId(), ahora: ahora() }))
    return esperar()
  },
  async responderPedido({ id, acepta, compensacion, monto }) {
    const r = op.responderPedido(leer(), persona(), { id, acepta, compensacion, monto }, obtenerHoy(), { nuevoId: nuevoId(), ahora: ahora() })
    guardar(r.datos)
    return esperar({ resultado: r.resultado, motivo: r.motivo })
  },
  async cancelarPedido(id) {
    guardar(op.cancelarPedido(leer(), persona(), id, ahora()))
    return esperar()
  },
  async cambiarCompensacion({ deudaId, compensacion, monto }) {
    guardar(op.cambiarCompensacion(leer(), persona(), { deudaId, compensacion, monto }, ahora()))
    return esperar()
  },
  async marcarPagado(deudaId) {
    guardar(op.marcarPagado(leer(), persona(), deudaId, ahora()))
    return esperar()
  },
  async agregarFeriado({ fecha, nombre }) {
    guardar(op.agregarFeriado(leer(), { fecha, nombre }))
    return esperar()
  },
  async quitarFeriado(fecha) {
    guardar(op.quitarFeriado(leer(), fecha))
    return esperar()
  },
}
