import { useState } from 'react'
import { turnosDelDia, turnoDe, opcionesDelDia, calcularAvisos, pedidosParaResponder } from '../lib/rueda.js'
import { fechaLargaMayus, fechaLarga } from '../lib/fechas.js'
import { Volver, Opcion, CajaAvisos, MensajeError } from '../componentes/Comunes.jsx'
import { nombreDe, quien, textoAviso, NOMBRE_TURNO, CLASE_TURNO, resumenPedidoPropio } from '../textos.js'
import { useAccion } from '../errores.js'

const FECHA_OK = /^\d{4}-\d{2}-\d{2}$/

export default function Dia({ app, fecha, deudaId }) {
  const { ctx, hoy, volver } = app
  if (!FECHA_OK.test(fecha || '')) {
    return (
      <div className="contenido">
        <Volver texto="Calendario" alVolver={() => volver()} />
        <h1 className="titulo">Ese día no existe</h1>
      </div>
    )
  }
  const t = turnosDelDia(ctx, fecha)
  const feriado = ctx.feriadosPorFecha.get(fecha)
  return (
    <div className="contenido con-boton-fijo">
      <Volver texto="Calendario" alVolver={() => volver()} />
      <h1 className="titulo">{fechaLargaMayus(fecha)}</h1>
      {(feriado || fecha === hoy) && (
        <p className="etiquetas">
          {fecha === hoy && <span className="etiqueta">Hoy</span>}
          {feriado && <span className="etiqueta">Feriado: {feriado.nombre}</span>}
        </p>
      )}
      {t ? <DiaConRueda app={app} fecha={fecha} t={t} deudaId={deudaId} />
        : <p className="vacio">La rueda arranca el {fechaLarga(ctx.config.fechaInicio)}. Este día no tiene turnos.</p>}
    </div>
  )
}

function Tarjetas({ app, t }) {
  const { ctx, yo } = app
  return (
    <div className="tarjetas-dia">
      {['manana', 'tarde', 'descansa'].map((turno) => (
        <div key={turno} className={'tarjeta-turno ' + CLASE_TURNO[turno]}>
          <span className="tarjeta-turno-titulo">{NOMBRE_TURNO[turno]}</span>
          <span className="tarjeta-turno-nombre">{quien(ctx, t[turno], yo)}</span>
        </div>
      ))}
    </div>
  )
}

function DiaConRueda({ app, fecha, t, deudaId }) {
  const { ctx, yo, hoy, backend, ir, volver, salirA, avisar } = app
  const { opciones, motivo, pedido } = opcionesDelDia(ctx, fecha, yo, hoy)
  const inicial = (deudaId && opciones.find((o) => o.tipo === 'devolver')) || opciones[0]
  const [elegida, setElegida] = useState(inicial?.tipo)
  const [mensaje, setMensaje] = useState('')
  const { ocupado, error, hacer } = useAccion(app)
  const n = (id) => nombreDe(ctx, id)

  const sel = opciones.find((o) => o.tipo === elegida) || opciones[0]
  const avisos = sel ? calcularAvisos(ctx, fecha, sel.despues) : []
  const mio = turnoDe(t, yo)
  const recibidos = pedidosParaResponder(ctx, yo, hoy).filter((p) => p.fecha === fecha)

  async function pedir() {
    const ok = await hacer(() => backend.crearPedido({ tipo: sel.tipo, fecha, mensaje, deudaId: sel.deudaId }))
    if (ok) {
      avisar(`Listo, le pediste a ${n(sel.para)}.`)
      if (sel.tipo === 'devolver') salirA('#/saldo')
      else volver()
    }
  }

  async function cancelar() {
    const ok = await hacer(() => backend.cancelarPedido(pedido.id))
    if (ok) avisar('Cancelaste el pedido.')
  }

  return (
    <>
      <Tarjetas app={app} t={t} />
      {t.cambiado && (
        <p className="nota-cambio">
          <span className="punto" /> Este día cambió. En la rueda iban {n(t.base.manana)} a la mañana
          y {n(t.base.tarde)} a la tarde, y descansaba {n(t.base.descansa)}.
        </p>
      )}

      {recibidos.length > 0 && (
        <button className="tarjeta-link" onClick={() => ir('#/pedidos')}>
          {n(recibidos[0].de)} te pidió algo para este día. Tocá para responder.
        </button>
      )}

      {motivo === 'pasado' && <p className="vacio">Este día ya pasó. No se pueden hacer pedidos.</p>}
      {motivo === 'descanso' && (
        <p className="vacio">Este día descansás. Si alguien necesita que lo cubras, te lo va a pedir.</p>
      )}
      {motivo === 'pendiente' && (
        <div className="pedido-propio">
          <div>
            <p className="pedido-propio-titulo">Ya pediste: {resumenPedidoPropio(ctx, pedido).split(': ')[1]}</p>
            <p className="texto-secundario">Falta que responda {n(pedido.para)}</p>
          </div>
          <button className="boton-texto" onClick={cancelar} disabled={ocupado}>Cancelar</button>
        </div>
      )}

      {opciones.length > 0 && (
        <>
          <h2 className="subtitulo">¿Qué necesitás?</h2>
          <div className="opciones" role="radiogroup">
            {opciones.map((o) => (
              <Opcion
                key={o.tipo}
                nombre="tipo"
                valor={o.tipo}
                elegida={sel.tipo === o.tipo}
                cambiar={setElegida}
                titulo={
                  o.tipo === 'cambio' ? (mio === 'manana' ? 'Pasar a la tarde' : 'Pasar a la mañana')
                    : o.tipo === 'cubrir' ? 'Que me cubran'
                      : `Usar el día que me debe ${n(o.para)}`
                }
                detalle={
                  o.tipo === 'cambio' ? `Cambiás con ${n(o.para)}. Nadie pierde su descanso.`
                    : o.tipo === 'cubrir' ? `Va ${n(o.para)}, que ese día descansa.`
                      : `Descansás vos y ${n(o.para)} hace tu turno. Así quedan a mano.`
                }
              />
            ))}
          </div>
          <CajaAvisos textos={avisos.map((a) => textoAviso(ctx, a, yo))} />
          <label className="campo">
            <span>Mensaje (opcional)</span>
            <textarea rows={3} maxLength={300} value={mensaje} onChange={(e) => setMensaje(e.target.value)}
              placeholder="Contale para qué lo necesitás" />
          </label>
          <MensajeError texto={error} />
          <div className="boton-fijo">
            <button className="boton boton-oscuro" onClick={pedir} disabled={ocupado}>
              {ocupado ? 'Enviando…' : `Pedirle a ${n(sel.para)}`}
            </button>
          </div>
        </>
      )}
      {opciones.length === 0 && <MensajeError texto={error} />}
    </>
  )
}
