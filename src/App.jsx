import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { obtenerBackend } from './datos/index.js'
import { crearContexto, pedidosParaResponder } from './lib/rueda.js'
import { primerDiaDelMes, sumarMeses } from './lib/fechas.js'
import { obtenerHoy } from './hoy.js'
import { BarraAbajo, Cargando, Aviso, Mosaico } from './componentes/Comunes.jsx'
import Ingresar from './pantallas/Ingresar.jsx'
import Calendario from './pantallas/Calendario.jsx'
import Dia from './pantallas/Dia.jsx'
import Pedidos from './pantallas/Pedidos.jsx'
import Saldo from './pantallas/Saldo.jsx'
import Devolver from './pantallas/Devolver.jsx'
import { mensajeDeError } from './errores.js'

function leerRuta() {
  const h = location.hash.replace(/^#/, '') || '/calendario'
  const [camino, query] = h.split('?')
  const partes = camino.split('/').filter(Boolean)
  return { pantalla: partes[0] || 'calendario', param: partes[1], query: new URLSearchParams(query || '') }
}

export default function App() {
  const [backend, setBackend] = useState(null)
  const [sesion, setSesion] = useState(undefined)
  const [datos, setDatos] = useState(null)
  const [errorCarga, setErrorCarga] = useState('')
  const [ruta, setRuta] = useState(leerRuta)
  const [hoy, setHoy] = useState(obtenerHoy)
  const [mes, setMes] = useState(null)
  const [vista, setVistaEstado] = useState(() => localStorage.getItem('horarios-vista') || 'mios')
  const [toast, setToast] = useState('')
  const pasosAdentro = useRef(0)

  // Elegir Supabase o modo de prueba, y leer la sesión
  useEffect(() => {
    let cancelar = () => {}
    obtenerBackend()
      .then((b) => {
        setBackend(b)
        cancelar = b.alCambiarSesion((s) => {
          setSesion(s)
          if (!s) setDatos(null)
        })
        return b.obtenerSesion().then(setSesion)
      })
      .catch((e) => {
        setErrorCarga(mensajeDeError(e))
        setSesion(null)
      })
    return () => cancelar()
  }, [])

  const persona = sesion?.persona
  // Solo vale la última carga: si una vieja llega tarde, no pisa datos más nuevos
  const ultimaCarga = useRef(0)
  const recargar = useCallback(async () => {
    if (!backend || !persona) return
    const numero = ++ultimaCarga.current
    try {
      const nuevos = await backend.cargar()
      if (numero !== ultimaCarga.current) return
      setDatos(nuevos)
      setErrorCarga('')
    } catch (e) {
      if (numero === ultimaCarga.current) setErrorCarga(mensajeDeError(e))
    }
  }, [backend, persona])

  // Cargar datos y escuchar cambios en vivo
  useEffect(() => {
    if (!backend || !persona) return
    recargar()
    const desuscribir = backend.suscribir(recargar)
    const alVolver = () => {
      if (document.visibilityState === 'visible') {
        setHoy(obtenerHoy())
        recargar()
      }
    }
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      desuscribir()
      document.removeEventListener('visibilitychange', alVolver)
    }
  }, [backend, persona, recargar])

  // Rutas con # (así funciona el botón "atrás" del celular)
  useEffect(() => {
    const alCambiar = () => {
      setRuta(leerRuta())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', alCambiar)
    return () => window.removeEventListener('hashchange', alCambiar)
  }, [])

  // Si pasa la medianoche con la app abierta
  useEffect(() => {
    const id = setInterval(() => setHoy(obtenerHoy()), 60000)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(''), 3500)
    return () => clearTimeout(id)
  }, [toast])

  const ctx = useMemo(() => (datos ? crearContexto(datos) : null), [datos])

  useEffect(() => {
    if (ctx && !mes) {
      const inicio = ctx.config.fechaInicio
      setMes(primerDiaDelMes(hoy > inicio ? hoy : inicio))
    }
  }, [ctx, mes, hoy])

  const ir = useCallback((hash) => {
    pasosAdentro.current++
    location.hash = hash
  }, [])
  const volver = useCallback((porDefecto = '#/calendario') => {
    if (pasosAdentro.current > 0) {
      pasosAdentro.current--
      history.back()
    } else {
      location.replace(porDefecto)
    }
  }, [])
  // Vuelve todo lo que se avanzó dentro de la app y termina en otra pantalla
  const salirA = useCallback((hash) => {
    const pasos = pasosAdentro.current
    pasosAdentro.current = 0
    if (pasos === 0) return location.replace(hash)
    const alVolver = () => {
      window.removeEventListener('popstate', alVolver)
      location.replace(hash)
    }
    window.addEventListener('popstate', alVolver)
    history.go(-pasos)
  }, [])
  const setVista = (v) => {
    setVistaEstado(v)
    localStorage.setItem('horarios-vista', v)
  }

  if (!backend || sesion === undefined) return <Cargando />

  if (!persona) return <Ingresar backend={backend} sesion={sesion} errorInicial={errorCarga} />

  if (!ctx || !mes) {
    if (errorCarga) {
      return (
        <div className="pantalla-centro">
          <Mosaico chico />
          <h1 className="titulo">No pudimos cargar los turnos</h1>
          <p className="texto-secundario">{errorCarga}</p>
          <button className="boton boton-oscuro" onClick={recargar}>Probar de nuevo</button>
        </div>
      )
    }
    return <Cargando />
  }

  const app = {
    ctx, yo: persona, hoy, backend, ir, volver, salirA, recargar, avisar: setToast,
    mes, cambiarMes: (n) => setMes(sumarMeses(mes, n)), vista, setVista, ruta,
  }
  const porResponder = pedidosParaResponder(ctx, persona, hoy).length

  let pantalla
  let conBarra = true
  switch (ruta.pantalla) {
    case 'dia':
      pantalla = <Dia app={app} fecha={ruta.param} deudaId={ruta.query.get('deuda')} />
      conBarra = false
      break
    case 'devolver':
      pantalla = <Devolver app={app} deudaId={ruta.param} />
      conBarra = false
      break
    case 'pedidos':
      pantalla = <Pedidos app={app} />
      break
    case 'saldo':
      pantalla = <Saldo app={app} />
      break
    default:
      pantalla = <Calendario app={app} />
  }

  return (
    <div className={'app' + (conBarra ? ' con-barra' : '')}>
      {errorCarga && <p className="sin-conexion" role="alert">{errorCarga}</p>}
      {pantalla}
      {conBarra && <BarraAbajo actual={ruta.pantalla === 'pedidos' || ruta.pantalla === 'saldo' ? ruta.pantalla : 'calendario'} porResponder={porResponder} ir={(h) => location.replace(h)} />}
      <Aviso texto={toast} />
    </div>
  )
}
