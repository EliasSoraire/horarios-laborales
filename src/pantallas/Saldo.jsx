import { useState } from 'react'
import { conteos } from '../lib/rueda.js'
import { diasDelMes, diaCorto, diaYNumero } from '../lib/fechas.js'
import { NavMes, MensajeError } from '../componentes/Comunes.jsx'
import { nombreDe, quien, textoDeuda, TEXTO_COMPENSACION, formatoPlata, CLASE_TURNO } from '../textos.js'
import { useAccion } from '../errores.js'
import { Segmentado } from '../componentes/Comunes.jsx'
import { leerTema, guardarTema } from '../tema.js'

export default function Saldo({ app }) {
  const { ctx, yo } = app
  const abiertas = ctx.deudas.filter((d) => d.estado === 'abierta').sort((a, b) => (a.fecha < b.fecha ? -1 : 1))
  const meDeben = abiertas.filter((d) => d.acreedor === yo)
  const debo = abiertas.filter((d) => d.deudor === yo)

  return (
    <div className="contenido">
      {meDeben.length === 0 && <h1 className="titulo">Saldo</h1>}
      {meDeben.map((d, i) => <DeudaAFavor key={d.id} app={app} deuda={d} primero={i === 0} />)}
      {debo.map((d) => <DeudaEnContra key={d.id} app={app} deuda={d} />)}
      {meDeben.length === 0 && debo.length === 0 && (
        <p className="vacio">Nadie te debe días y vos no le debés a nadie.</p>
      )}

      <Conteos app={app} />

      <h2 className="subtitulo">Quién le debe a quién</h2>
      {abiertas.length === 0
        ? <p className="vacio">Nadie le debe días a nadie.</p>
        : (
          <ul className="lista">
            {abiertas.map((d) => (
              <li key={d.id} className="lista-item lista-item-columna">
                <strong>
                  {d.deudor === yo ? 'Vos le debés' : `${nombreDe(ctx, d.deudor)} le debe`} un día a {d.acreedor === yo ? 'vos' : nombreDe(ctx, d.acreedor)}
                </strong>
                <span className="texto-secundario">
                  {textoDeuda(ctx, d, yo)} Eligió: {TEXTO_COMPENSACION[d.compensacion]}
                  {d.compensacion === 'pagar' && d.monto != null ? ` (${formatoPlata(d.monto)})` : ''}.
                </span>
              </li>
            ))}
          </ul>
        )}

      <Feriados app={app} />

      {app.backend.cambiarContrasena && <CambiarContrasena app={app} />}

      <Apariencia />

      <button className="boton boton-claro boton-salir" onClick={() => app.backend.salir()}>
        {app.backend.modo === 'demo' ? 'Cambiar de persona' : 'Cerrar sesión'}
      </button>
    </div>
  )
}

function DeudaAFavor({ app, deuda: d, primero }) {
  const { ctx, yo, backend, ir, avisar } = app
  const [monto, setMonto] = useState(d.monto ?? '')
  const { ocupado, error, hacer } = useAccion(app)
  const n = nombreDe(ctx, d.deudor)
  const Titulo = primero ? 'h1' : 'h2'
  const enCurso = ctx.pedidos.find((p) => p.estado === 'pendiente' && p.tipo === 'devolver' && p.deudaId === d.id)

  const cambiar = (compensacion, montoNuevo = null) =>
    hacer(() => backend.cambiarCompensacion({ deudaId: d.id, compensacion, monto: montoNuevo }))

  async function pagado() {
    const ok = await hacer(() => backend.marcarPagado(d.id))
    if (ok) avisar('Listo, quedaron a mano.')
  }

  return (
    <section className="deuda">
      <Titulo className="titulo">{n} te debe un día</Titulo>
      <div className={'tarjeta-deuda ' + CLASE_TURNO[d.turno]}>
        <p>{textoDeuda(ctx, d, yo)}{' '}
          {d.compensacion === 'pagar'
            ? `Elegiste cobrarlo${d.monto != null ? ` (${formatoPlata(d.monto)})` : ''}.`
            : 'Podés usarlo para descansar o cobrarlo.'}
        </p>
        {d.compensacion !== 'pagar' ? (
          <>
            {enCurso ? (
              <p className="tarjeta-deuda-nota">
                Pediste descansar el {diaYNumero(enCurso.fecha)}. Falta que responda {n}.
              </p>
            ) : (
              <button className="boton boton-oscuro" onClick={() => ir(`#/devolver/${d.id}`)}>Elegir qué día descanso</button>
            )}
            <button className="boton boton-blanco" onClick={() => cambiar('pagar')} disabled={ocupado}>Prefiero cobrarlo</button>
          </>
        ) : (
          <>
            <div className="fila-monto">
              <input className="input-monto" type="number" inputMode="decimal" min="0" placeholder="Monto (opcional)"
                aria-label="Monto" value={monto} onChange={(e) => setMonto(e.target.value)} />
              <button className="boton boton-blanco boton-chico" disabled={ocupado}
                onClick={() => cambiar('pagar', monto === '' ? null : monto)}>Guardar</button>
            </div>
            <button className="boton boton-oscuro" onClick={pagado} disabled={ocupado}>Ya me pagaron</button>
            <button className="boton boton-blanco" onClick={() => cambiar('devolver')} disabled={ocupado}>
              Mejor que me devuelva el día
            </button>
          </>
        )}
        <MensajeError texto={error} />
      </div>
    </section>
  )
}

function DeudaEnContra({ app, deuda: d }) {
  const { ctx, yo } = app
  const n = nombreDe(ctx, d.acreedor)
  return (
    <section className="deuda">
      <h2 className="subtitulo">Le debés un día a {n}</h2>
      <div className="tarjeta-borde">
        <p>{textoDeuda(ctx, d, yo)}</p>
        <p className="texto-secundario">
          {d.compensacion === 'despues' ? `${n} lo decide después.`
            : d.compensacion === 'pagar' ? `${n} prefiere que se lo pagues${d.monto != null ? ` (${formatoPlata(d.monto)})` : ''}.`
              : `${n} quiere que le devuelvas el día. Te lo va a pedir.`}
        </p>
      </div>
    </section>
  )
}

function Conteos({ app }) {
  const { ctx, yo, mes, cambiarMes } = app
  const dias = diasDelMes(mes)
  const c = conteos(ctx, dias[0], dias.at(-1))
  const orden = [yo, ...[1, 2, 3].filter((p) => p !== yo)]
  const hayTurnos = orden.some((p) => c[p].mananas + c[p].tardes + c[p].descansos > 0)

  return (
    <section>
      <NavMes mes={mes} cambiar={cambiarMes} />
      {!hayTurnos ? <p className="vacio">Este mes la rueda todavía no arrancó.</p> : (
        <>
          <ul className="leyenda leyenda-saldo">
            <li><span className="cuadrito c-manana" />Mañanas</li>
            <li><span className="cuadrito c-tarde" />Tardes</li>
            <li><span className="cuadrito c-descanso" />Descansos</li>
          </ul>
          {orden.map((p) => {
            const x = c[p]
            const soyYo = p === yo
            const partes = [`${x.domingos} domingo${x.domingos === 1 ? '' : 's'}`]
            if (x.feriados) partes.push(`${x.feriados} feriado${x.feriados === 1 ? '' : 's'}`)
            return (
              <div key={p} className="conteo">
                <div className="conteo-cabecera">
                  <strong>{quien(ctx, p, yo)}</strong>
                  <span className="texto-secundario">{soyYo ? 'Trabajás' : 'Trabaja'} {partes.join(' y ')}</span>
                </div>
                <div className="barra" role="img"
                  aria-label={`${x.mananas} mañanas, ${x.tardes} tardes, ${x.descansos} descansos`}>
                  {[['mananas', 'c-manana'], ['tardes', 'c-tarde'], ['descansos', 'c-descanso']].map(([k, clase]) => (
                    x[k] > 0 && <span key={k} className={'barra-parte ' + clase} style={{ flexGrow: x[k] }}>{x[k]}</span>
                  ))}
                </div>
              </div>
            )
          })}
        </>
      )}
    </section>
  )
}

function Feriados({ app }) {
  const { ctx, mes, backend, avisar } = app
  const anio = mes.slice(0, 4)
  const lista = ctx.feriados.filter((f) => f.fecha.startsWith(anio))
  const [fecha, setFecha] = useState('')
  const [nombre, setNombre] = useState('')
  const { ocupado, error, hacer } = useAccion(app)

  async function agregar(e) {
    e.preventDefault()
    const ok = await hacer(() => backend.agregarFeriado({ fecha, nombre }))
    if (ok) {
      setFecha('')
      setNombre('')
      avisar('Feriado agregado.')
    }
  }
  async function quitar(f) {
    if (!confirm(`¿Quitar el feriado del ${diaCorto(f.fecha)} (${f.nombre})?`)) return
    const ok = await hacer(() => backend.quitarFeriado(f.fecha))
    if (ok) avisar('Feriado quitado.')
  }

  return (
    <details className="desplegable">
      <summary className="subtitulo">Feriados {anio} ({lista.length})</summary>
      {lista.length === 0 ? <p className="vacio">No hay feriados cargados para {anio}.</p> : (
        <ul className="lista">
          {lista.map((f) => (
            <li key={f.fecha} className="lista-item">
              <span><strong>{diaCorto(f.fecha)}/{Number(f.fecha.slice(5, 7))}</strong> · {f.nombre}</span>
              <button className="boton-texto" onClick={() => quitar(f)} disabled={ocupado}>Quitar</button>
            </li>
          ))}
        </ul>
      )}
      <form className="form-feriado" onSubmit={agregar}>
        <label className="campo">
          <span>Fecha</span>
          <input type="date" required value={fecha} onChange={(e) => setFecha(e.target.value)} />
        </label>
        <label className="campo">
          <span>Nombre</span>
          <input type="text" maxLength={80} value={nombre} placeholder="Ej.: Día del Trabajador"
            onChange={(e) => setNombre(e.target.value)} />
        </label>
        <MensajeError texto={error} />
        <button className="boton boton-claro" disabled={ocupado}>Agregar feriado</button>
      </form>
    </details>
  )
}

function CambiarContrasena({ app }) {
  const [nueva, setNueva] = useState('')
  const [repetida, setRepetida] = useState('')
  const { ocupado, error, setError, hacer } = useAccion(null)

  async function guardar(e) {
    e.preventDefault()
    if (nueva.length < 8) return setError('Usá al menos 8 letras o números.')
    if (nueva !== repetida) return setError('Las dos contraseñas no son iguales.')
    const ok = await hacer(() => app.backend.cambiarContrasena(nueva))
    if (ok) {
      setNueva('')
      setRepetida('')
      app.avisar('Listo, cambiaste tu contraseña.')
    }
  }

  return (
    <details className="desplegable">
      <summary className="subtitulo">Cambiar contraseña</summary>
      <form className="form-feriado" onSubmit={guardar}>
        <label className="campo">
          <span>Contraseña nueva</span>
          <input type="password" autoComplete="new-password" required value={nueva}
            onChange={(e) => setNueva(e.target.value)} />
        </label>
        <label className="campo">
          <span>Repetila</span>
          <input type="password" autoComplete="new-password" required value={repetida}
            onChange={(e) => setRepetida(e.target.value)} />
        </label>
        <MensajeError texto={error} />
        <button className="boton boton-claro" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar contraseña'}</button>
      </form>
    </details>
  )
}

function Apariencia() {
  const [tema, setTema] = useState(leerTema)
  const cambiar = (t) => {
    setTema(t)
    guardarTema(t)
  }
  return (
    <section className="apariencia">
      <h2 className="subtitulo">Apariencia</h2>
      <Segmentado
        etiqueta="Tema de la app"
        valor={tema}
        cambiar={cambiar}
        opciones={[
          { valor: 'claro', texto: 'Claro' },
          { valor: 'oscuro', texto: 'Oscuro' },
          { valor: 'sistema', texto: 'Como el celular' },
        ]}
      />
    </section>
  )
}
