import { useState } from 'react'
import { pedidosParaResponder, estadoVisible, controlarRespuesta, calcularAvisos } from '../lib/rueda.js'
import { diaYNumeroMayus, diaYNumero } from '../lib/fechas.js'
import { Opcion, CajaAvisos, MensajeError } from '../componentes/Comunes.jsx'
import {
  nombreDe, textoAviso, tituloPedidoRecibido, turnoQueTomo, resumenPedidoPropio, resumenHistorial,
  TEXTO_ESTADO, A_LA, CLASE_TURNO,
} from '../textos.js'
import { useAccion } from '../errores.js'

export default function Pedidos({ app }) {
  const { ctx, yo, hoy } = app
  const recibidos = pedidosParaResponder(ctx, yo, hoy)
  const mios = ctx.pedidos
    .filter((p) => p.de === yo && estadoVisible(p, hoy) === 'pendiente')
    .sort((a, b) => (a.fecha < b.fecha ? -1 : 1))
  const historial = ctx.pedidos
    .filter((p) => (p.de === yo || p.para === yo) && estadoVisible(p, hoy) !== 'pendiente')
    .sort((a, b) => ((b.respondidoEn || b.fecha) > (a.respondidoEn || a.fecha) ? 1 : -1))
    .slice(0, 30)

  return (
    <div className="contenido">
      {recibidos.length === 0 && (
        <>
          <h1 className="titulo">Pedidos</h1>
          <p className="vacio">No tenés pedidos para responder.</p>
        </>
      )}
      {recibidos.map((p, i) => <PedidoRecibido key={p.id} app={app} pedido={p} primero={i === 0} />)}

      <h2 className="subtitulo">Lo que pediste</h2>
      {mios.length === 0
        ? <p className="vacio">No tenés pedidos esperando respuesta.</p>
        : mios.map((p) => <PedidoPropio key={p.id} app={app} pedido={p} />)}

      <h2 className="subtitulo">Historial</h2>
      {historial.length === 0
        ? <p className="vacio">Todavía no hay pedidos respondidos.</p>
        : (
          <ul className="lista">
            {historial.map((p) => {
              const estado = estadoVisible(p, hoy)
              return (
                <li key={p.id} className="lista-item">
                  <span>{resumenHistorial(ctx, p, yo)}</span>
                  <span className={'estado estado-' + estado}>{TEXTO_ESTADO[estado]}</span>
                </li>
              )
            })}
          </ul>
        )}
    </div>
  )
}

function PedidoRecibido({ app, pedido: p, primero }) {
  const { ctx, yo, hoy, backend, avisar } = app
  const [compensacion, setCompensacion] = useState('devolver')
  const [monto, setMonto] = useState('')
  const { ocupado, error, hacer } = useAccion(app)
  const n = (id) => nombreDe(ctx, id)
  const Titulo = primero ? 'h1' : 'h2'

  const control = controlarRespuesta(ctx, p, yo, hoy)
  const avisos = control.ok ? calcularAvisos(ctx, p.fecha, control.despues) : []
  const turno = turnoQueTomo(p)
  const deuda = p.tipo === 'devolver' ? ctx.deudas.find((d) => d.id === p.deudaId) : null

  async function responder(acepta) {
    const r = await hacer(() => backend.responderPedido({
      id: p.id, acepta, compensacion: p.tipo === 'cubrir' ? compensacion : null,
      monto: compensacion === 'pagar' && monto !== '' ? monto : null,
    }))
    if (!r) return
    if (r.resultado === 'aceptado') avisar('Listo, el calendario ya está actualizado.')
    else if (r.resultado === 'rechazado') avisar(`Le avisamos a ${n(p.de)} que no podés.`)
    else avisar(`Ya no se puede: ${r.motivo || 'el pedido venció.'}`)
  }

  return (
    <section className="pedido-recibido">
      <Titulo className="titulo">{tituloPedidoRecibido(ctx, p)}</Titulo>
      <div className={'tarjeta-pedido ' + CLASE_TURNO[turno]}>
        <p className="tarjeta-pedido-titulo">{diaYNumeroMayus(p.fecha)}, {A_LA[turno]}</p>
        {p.tipo === 'cambio' && <p>{n(p.de)} pasa {turno === 'manana' ? 'a la tarde' : 'a la mañana'}.</p>}
        {deuda && <p>Con esto saldás el día que te cubrió el {diaYNumero(deuda.fecha)}.</p>}
        {p.mensaje && <p className="cita">“{p.mensaje}”</p>}
      </div>

      {!control.ok && (
        <p className="vacio">Esto ya no vale: {control.motivo || control.error}</p>
      )}
      <CajaAvisos textos={avisos.map((a) => textoAviso(ctx, a, yo))} />

      {control.ok && p.tipo === 'cubrir' && (
        <>
          <h3 className="subtitulo-chico">Si lo cubrís, ¿cómo lo arreglan?</h3>
          <div className="opciones" role="radiogroup">
            <Opcion nombre={'comp-' + p.id} valor="devolver" elegida={compensacion === 'devolver'} cambiar={setCompensacion}
              titulo="Que me devuelva el día" detalle="Después elegís cuándo descansar." />
            <Opcion nombre={'comp-' + p.id} valor="pagar" elegida={compensacion === 'pagar'} cambiar={setCompensacion}
              titulo="Que me lo pague" detalle="Podés anotar el monto." />
            {compensacion === 'pagar' && (
              <input className="input-monto" type="number" inputMode="decimal" min="0" placeholder="Monto (opcional)"
                aria-label="Monto" value={monto} onChange={(e) => setMonto(e.target.value)} />
            )}
            <Opcion nombre={'comp-' + p.id} valor="despues" elegida={compensacion === 'despues'} cambiar={setCompensacion}
              titulo="Lo decido después" detalle="Queda como día a favor tuyo." />
          </div>
        </>
      )}

      <MensajeError texto={error} />
      {control.ok ? (
        <div className="botones-par">
          <button className="boton boton-claro" onClick={() => responder(false)} disabled={ocupado}>No puedo</button>
          <button className="boton boton-oscuro" onClick={() => responder(true)} disabled={ocupado}>
            {ocupado ? 'Guardando…' : p.tipo === 'cubrir' ? 'Lo cubro' : 'Acepto'}
          </button>
        </div>
      ) : (
        <button className="boton boton-claro" onClick={() => responder(true)} disabled={ocupado}>Entendido</button>
      )}
    </section>
  )
}

function PedidoPropio({ app, pedido: p }) {
  const { ctx, backend, avisar } = app
  const { ocupado, error, hacer } = useAccion(app)
  async function cancelar() {
    const ok = await hacer(() => backend.cancelarPedido(p.id))
    if (ok) avisar('Cancelaste el pedido.')
  }
  return (
    <div className="pedido-propio">
      <div>
        <p className="pedido-propio-titulo">{resumenPedidoPropio(ctx, p)}</p>
        <p className="texto-secundario">Falta que responda {nombreDe(ctx, p.para)}</p>
        <MensajeError texto={error} />
      </div>
      <button className="boton-texto" onClick={cancelar} disabled={ocupado}>Cancelar</button>
    </div>
  )
}
