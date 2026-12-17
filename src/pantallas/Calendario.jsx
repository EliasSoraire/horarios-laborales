import { turnosDelDia, turnoDe } from '../lib/rueda.js'
import { diasDelMes, diaSemana, numeroDia, sumarDias, fechaLarga, fechaLargaMayus, diaCorto } from '../lib/fechas.js'
import { Segmentado, NavMes } from '../componentes/Comunes.jsx'
import { nombreDe, LETRA_TURNO, NOMBRE_TURNO, CLASE_TURNO } from '../textos.js'

const SEMANA = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']

export default function Calendario({ app }) {
  const { vista, setVista, mes, cambiarMes } = app
  return (
    <>
      {vista === 'mios'
        ? <FranjaHoy app={app} />
        : <header className="encabezado"><h1 className="titulo">Quién va cada día</h1></header>}
      <div className="contenido">
        <Segmentado
          etiqueta="Qué turnos ver"
          valor={vista}
          cambiar={setVista}
          opciones={[{ valor: 'mios', texto: 'Mis turnos' }, { valor: 'tres', texto: 'Los tres' }]}
        />
        <NavMes mes={mes} cambiar={cambiarMes} />
        {vista === 'mios' ? <GrillaMes app={app} /> : <TablaTres app={app} />}
        {vista === 'mios' && <Leyenda />}
      </div>
    </>
  )
}

function FranjaHoy({ app }) {
  const { ctx, yo, hoy } = app
  const t = turnosDelDia(ctx, hoy)
  const n = (id) => nombreDe(ctx, id)
  const feriado = ctx.feriadosPorFecha.get(hoy)

  if (!t) {
    const inicio = ctx.config.fechaInicio
    const primero = turnoDe(turnosDelDia(ctx, inicio), yo)
    const queToca = { manana: 'vas a la mañana', tarde: 'vas a la tarde', descansa: 'descansás' }[primero]
    return (
      <header className="franja c-neutro">
        <p className="franja-fecha">Hoy, {fechaLarga(hoy)}</p>
        <h1 className="franja-titulo">La rueda todavía no arrancó</h1>
        <p>Arranca el {fechaLarga(inicio)}. Ese día {queToca}.</p>
      </header>
    )
  }

  const mio = turnoDe(t, yo)
  const titulo = { manana: 'Vas a la mañana', tarde: 'Vas a la tarde', descansa: 'Hoy descansás' }[mio]
  const hora = mio === 'manana' ? ctx.config.horaManana : mio === 'tarde' ? ctx.config.horaTarde : null
  let otros
  if (mio === 'manana') otros = `${n(t.tarde)} va a la tarde y ${n(t.descansa)} descansa.`
  else if (mio === 'tarde') otros = `${n(t.manana)} va a la mañana y ${n(t.descansa)} descansa.`
  else otros = `${n(t.manana)} va a la mañana y ${n(t.tarde)} a la tarde.`
  const manana = turnoDe(turnosDelDia(ctx, sumarDias(hoy, 1)), yo)
  const textoManana = { manana: 'Mañana vas a la mañana.', tarde: 'Mañana te toca la tarde.', descansa: 'Mañana descansás.' }[manana]

  return (
    <header className={'franja ' + CLASE_TURNO[mio]}>
      <p className="franja-fecha">Hoy, {fechaLarga(hoy)}{feriado ? ` · ${feriado.nombre}` : ''}</p>
      <h1 className="franja-titulo">{titulo}</h1>
      {hora && <p className="franja-hora">{hora}</p>}
      <p>{otros}{textoManana && <><br />{textoManana}</>}</p>
    </header>
  )
}

function GrillaMes({ app }) {
  const { ctx, yo, hoy, mes, ir } = app
  const dias = diasDelMes(mes)
  const vacios = (diaSemana(dias[0]) + 6) % 7
  return (
    <div className="grilla" role="grid" aria-label="Mis turnos del mes">
      {SEMANA.map((d) => <span key={d} className="grilla-semana" aria-hidden="true">{d}</span>)}
      {Array.from({ length: vacios }, (_, i) => <span key={'v' + i} />)}
      {dias.map((f) => {
        const t = turnosDelDia(ctx, f)
        const mio = turnoDe(t, yo)
        const esHoy = f === hoy
        const etiqueta = `${fechaLargaMayus(f)}: ${mio ? NOMBRE_TURNO[mio] : 'sin turno'}`
          + (t?.cambiado ? ', cambiado' : '') + (esHoy ? ', hoy' : '')
        return (
          <button
            key={f}
            className={'celda ' + (mio ? CLASE_TURNO[mio] : 'celda-vacia') + (esHoy ? ' hoy' : '')}
            onClick={() => ir(`#/dia/${f}`)}
            aria-label={etiqueta}
          >
            <span className="celda-num">{numeroDia(f)}</span>
            {mio && <span className="celda-letra">{LETRA_TURNO[mio]}</span>}
            {t?.cambiado && <span className="punto" />}
          </button>
        )
      })}
    </div>
  )
}

function Leyenda() {
  return (
    <ul className="leyenda">
      <li><span className="ficha c-manana">M</span>Mañana</li>
      <li><span className="ficha c-tarde">T</span>Tarde</li>
      <li><span className="ficha c-descanso">D</span>Descanso</li>
      <li><span className="punto punto-leyenda" />Cambio</li>
    </ul>
  )
}

function TablaTres({ app }) {
  const { ctx, yo, hoy, mes, ir } = app
  const dias = diasDelMes(mes)
  const celda = (t, turno) => {
    const id = t[turno]
    if (id === yo) return <span className={'pastilla ' + CLASE_TURNO[turno]}>{nombreDe(ctx, id)}</span>
    return nombreDe(ctx, id)
  }
  return (
    <div className="tabla-tres">
      <div className="tabla-fila tabla-cabecera" aria-hidden="true">
        <span>Día</span><span>Mañana</span><span>Tarde</span><span>Descansa</span>
      </div>
      {dias.map((f) => {
        const t = turnosDelDia(ctx, f)
        const esHoy = f === hoy
        return (
          <button key={f} className={'tabla-fila' + (esHoy ? ' tabla-hoy' : '')} onClick={() => ir(`#/dia/${f}`)}>
            <span className="tabla-dia">
              {diaCorto(f)}{esHoy && ' · hoy'}
              {t?.cambiado && <span className="punto punto-fila" aria-label="cambiado" />}
            </span>
            {t
              ? <><span>{celda(t, 'manana')}</span><span>{celda(t, 'tarde')}</span><span>{celda(t, 'descansa')}</span></>
              : <span className="tabla-sin-rueda">Antes del inicio</span>}
          </button>
        )
      })}
    </div>
  )
}
