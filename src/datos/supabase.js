// Conexión con Supabase: login, lectura de datos, funciones de la base
// y actualización en vivo. Solo usa la clave pública (anon/publishable).

import { createClient } from '@supabase/supabase-js'

const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true },
})

const TABLAS = ['personas', 'config', 'feriados', 'excepciones', 'pedidos', 'deudas']
const numero = (v) => (v === null || v === undefined ? null : Number(v))

const aPedido = (p) => ({
  id: p.id, tipo: p.tipo, fecha: p.fecha, de: p.de, para: p.para, mensaje: p.mensaje, estado: p.estado,
  antes: { manana: p.antes_manana, tarde: p.antes_tarde, descansa: p.antes_descansa },
  deudaId: p.deuda_id, compensacion: p.compensacion, monto: numero(p.monto),
  creadoEn: p.creado_en, respondidoEn: p.respondido_en,
})

const aDeuda = (d) => ({
  id: d.id, pedidoId: d.pedido_id, acreedor: d.acreedor, deudor: d.deudor, fecha: d.fecha, turno: d.turno,
  compensacion: d.compensacion, monto: numero(d.monto), estado: d.estado, saldadaCon: d.saldada_con,
  saldadaPedidoId: d.saldada_pedido_id, creadaEn: d.creada_en, saldadaEn: d.saldada_en,
})

async function rpc(nombre, args) {
  const { data, error } = await supabase.rpc(nombre, args)
  if (error) throw new Error(error.message)
  return data
}

async function leer(tabla, orden) {
  const { data, error } = await supabase.from(tabla).select('*').order(orden)
  if (error) throw new Error(error.message)
  return data
}

async function sesionActual() {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return null
  const persona = await rpc('mi_persona')
  if (!persona) return { persona: null, fueraDelEquipo: true, email: session.user.email }
  return { persona }
}

export const backendSupabase = {
  modo: 'supabase',

  obtenerSesion: sesionActual,
  alCambiarSesion(cb) {
    const { data } = supabase.auth.onAuthStateChange((evento) => {
      if (evento !== 'SIGNED_IN' && evento !== 'SIGNED_OUT') return
      // fuera del callback, como pide Supabase, para no trabar la sesión
      setTimeout(() => {
        sesionActual().then(cb).catch(() => cb(null))
      }, 0)
    })
    return () => data.subscription.unsubscribe()
  },
  async ingresar({ email, password }) {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw error
  },
  async cambiarContrasena(nueva) {
    const { error } = await supabase.auth.updateUser({ password: nueva })
    if (error) throw error
  },
  async salir() {
    await supabase.auth.signOut()
  },

  async cargar() {
    const [personas, config, feriados, excepciones, pedidos, deudas] = await Promise.all([
      leer('personas', 'id'), leer('config', 'id'), leer('feriados', 'fecha'),
      leer('excepciones', 'fecha'), leer('pedidos', 'creado_en'), leer('deudas', 'creada_en'),
    ])
    const c = config[0]
    if (!c) throw new Error('Falta cargar la configuración (archivo 02_mis_datos.sql).')
    return {
      personas,
      config: {
        fechaInicio: c.fecha_inicio, avisoDiasSeguidos: c.aviso_dias_seguidos,
        horaManana: c.hora_manana, horaTarde: c.hora_tarde,
      },
      feriados,
      excepciones: excepciones.map((e) => ({
        fecha: e.fecha, manana: e.manana, tarde: e.tarde, descansa: e.descansa, pedidoId: e.pedido_id,
      })),
      pedidos: pedidos.map(aPedido),
      deudas: deudas.map(aDeuda),
    }
  },

  // Cuando otro celular cambia algo, la base avisa y se recarga todo
  suscribir(cb) {
    let espera
    const avisar = () => {
      clearTimeout(espera)
      espera = setTimeout(cb, 250)
    }
    let canal = supabase.channel('cambios')
    for (const table of TABLAS) {
      canal = canal.on('postgres_changes', { event: '*', schema: 'public', table }, avisar)
    }
    let primeraVez = true
    canal.subscribe((estado) => {
      // al reconectarse (por ejemplo, el celular volvió de estar bloqueado) se recarga
      if (estado === 'SUBSCRIBED') {
        if (!primeraVez) avisar()
        primeraVez = false
      }
    })
    return () => {
      clearTimeout(espera)
      supabase.removeChannel(canal)
    }
  },

  crearPedido: ({ tipo, fecha, mensaje, deudaId }) =>
    rpc('crear_pedido', { p_tipo: tipo, p_fecha: fecha, p_mensaje: mensaje || null, p_deuda_id: deudaId || null }),
  responderPedido: ({ id, acepta, compensacion, monto }) =>
    rpc('responder_pedido', {
      p_id: id, p_acepta: acepta, p_compensacion: compensacion || null,
      p_monto: monto === null || monto === undefined || monto === '' ? null : Number(monto),
    }),
  cancelarPedido: (id) => rpc('cancelar_pedido', { p_id: id }),
  cambiarCompensacion: ({ deudaId, compensacion, monto }) =>
    rpc('cambiar_compensacion', {
      p_deuda_id: deudaId, p_compensacion: compensacion,
      p_monto: monto === null || monto === undefined || monto === '' ? null : Number(monto),
    }),
  marcarPagado: (deudaId) => rpc('marcar_pagado', { p_deuda_id: deudaId }),
  agregarFeriado: ({ fecha, nombre }) => rpc('agregar_feriado', { p_fecha: fecha, p_nombre: nombre || null }),
  quitarFeriado: (fecha) => rpc('quitar_feriado', { p_fecha: fecha }),
}
