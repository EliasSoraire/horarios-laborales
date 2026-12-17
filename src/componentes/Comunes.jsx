import { IconoCalendario, IconoPedidos, IconoSaldo, IconoAtras, IconoAdelante, IconoAviso } from './Iconos.jsx'
import { nombreMes } from '../lib/fechas.js'

export function BarraAbajo({ actual, porResponder, ir }) {
  const items = [
    { id: 'calendario', texto: 'Calendario', Icono: IconoCalendario },
    { id: 'pedidos', texto: 'Pedidos', Icono: IconoPedidos },
    { id: 'saldo', texto: 'Saldo', Icono: IconoSaldo },
  ]
  return (
    <nav className="barra-abajo" aria-label="Secciones">
      {items.map(({ id, texto, Icono }) => (
        <button
          key={id}
          className={'barra-item' + (actual === id ? ' activo' : '')}
          aria-current={actual === id ? 'page' : undefined}
          onClick={() => ir(`#/${id}`)}
        >
          <span className="barra-icono">
            <Icono />
            {id === 'pedidos' && porResponder > 0 && (
              <span className="globito" aria-label={`${porResponder} por responder`}>{porResponder}</span>
            )}
          </span>
          {texto}
        </button>
      ))}
    </nav>
  )
}

export function Segmentado({ opciones, valor, cambiar, etiqueta }) {
  return (
    <div className="segmentado" role="tablist" aria-label={etiqueta}>
      {opciones.map((o) => (
        <button
          key={o.valor}
          role="tab"
          aria-selected={valor === o.valor}
          className={valor === o.valor ? 'activo' : ''}
          onClick={() => cambiar(o.valor)}
        >
          {o.texto}
        </button>
      ))}
    </div>
  )
}

export function NavMes({ mes, cambiar, titulo = nombreMes(mes) }) {
  return (
    <div className="nav-mes">
      <h2>{titulo}</h2>
      <div className="nav-mes-flechas">
        <button className="boton-icono" onClick={() => cambiar(-1)} aria-label="Mes anterior"><IconoAtras /></button>
        <button className="boton-icono" onClick={() => cambiar(1)} aria-label="Mes siguiente"><IconoAdelante /></button>
      </div>
    </div>
  )
}

export function CajaAvisos({ textos }) {
  if (!textos.length) return null
  return (
    <div className="caja-avisos" role="note">
      <IconoAviso />
      <div>{textos.map((t, i) => <p key={i}>{t}</p>)}</div>
    </div>
  )
}

export function Opcion({ nombre, valor, elegida, cambiar, titulo, detalle, children }) {
  return (
    <label className={'opcion' + (elegida ? ' elegida' : '')}>
      <input type="radio" name={nombre} value={valor} checked={elegida} onChange={() => cambiar(valor)} />
      <span className="opcion-circulo" aria-hidden="true" />
      <span className="opcion-textos">
        <span className="opcion-titulo">{titulo}</span>
        {detalle && <span className="opcion-detalle">{detalle}</span>}
        {children}
      </span>
    </label>
  )
}

export function Volver({ texto, alVolver }) {
  return (
    <button className="volver" onClick={alVolver}>
      <IconoAtras /> {texto}
    </button>
  )
}

export function MensajeError({ texto }) {
  if (!texto) return null
  return <p className="error" role="alert">{texto}</p>
}

export function Mosaico({ chico }) {
  const colores = [
    'b', 't', 'd', 'b', 't', 'd', 'b',
    'd', 'b', 't', 'd', 'b', 't', 'd',
    't', 'd', 'b', 't', 'd', 'b', 't',
  ]
  return (
    <div className={'mosaico' + (chico ? ' chico' : '')} aria-hidden="true">
      {colores.map((c, i) => <span key={i} className={'mosaico-' + c} />)}
    </div>
  )
}

export function Cargando({ texto = 'Cargando…' }) {
  return (
    <div className="pantalla-centro" role="status">
      <Mosaico chico />
      <p className="texto-secundario">{texto}</p>
    </div>
  )
}

export function Aviso({ texto }) {
  if (!texto) return null
  return <div className="toast" role="status">{texto}</div>
}
