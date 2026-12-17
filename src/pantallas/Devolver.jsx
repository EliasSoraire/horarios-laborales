import { sugerirDevolucion } from '../lib/rueda.js'
import { fechaLargaMayus, diaYNumero, esDomingo } from '../lib/fechas.js'
import { Volver } from '../componentes/Comunes.jsx'
import { nombreDe, A_LA, CLASE_TURNO, LETRA_TURNO } from '../textos.js'

export default function Devolver({ app, deudaId }) {
  const { ctx, yo, hoy, ir, volver } = app
  const deuda = ctx.deudas.find((d) => d.id === deudaId)

  if (!deuda || deuda.acreedor !== yo || deuda.estado !== 'abierta') {
    return (
      <div className="contenido">
        <Volver texto="Saldo" alVolver={() => volver('#/saldo')} />
        <h1 className="titulo">Ese día a favor ya no está</h1>
        <p className="vacio">Puede que ya se haya usado o cobrado.</p>
      </div>
    )
  }

  const n = nombreDe(ctx, deuda.deudor)
  const candidatos = sugerirDevolucion(ctx, deuda, hoy, 60)
  const sugeridos = candidatos.filter((c) => c.sugerido)
  const resto = candidatos.filter((c) => !c.sugerido)

  const fila = (c) => {
    const feriado = ctx.feriadosPorFecha.get(c.fecha)
    return (
      <li key={c.fecha}>
        <button className="fila-devolver" onClick={() => ir(`#/dia/${c.fecha}?deuda=${deuda.id}`)}>
          <span className={'ficha ficha-grande ' + CLASE_TURNO[c.turno]}>{LETRA_TURNO[c.turno]}</span>
          <span className="fila-devolver-textos">
            <strong>{fechaLargaMayus(c.fecha)}</strong>
            <span className="texto-secundario">
              No vas {A_LA[c.turno]}; va {n}.
              {(esDomingo(c.fecha) || feriado) && ` Es ${feriado ? 'feriado' : 'domingo'}.`}
              {c.avisos.length === 0 && ' Sin avisos.'}
            </span>
          </span>
        </button>
      </li>
    )
  }

  return (
    <div className="contenido">
      <Volver texto="Saldo" alVolver={() => volver('#/saldo')} />
      <h1 className="titulo">Elegí qué día descansás</h1>
      <p className="bajada">
        Son días en que vos trabajás y {n} descansa. {n} hace tu turno y quedan a mano
        por el {diaYNumero(deuda.fecha)}.
      </p>
      {candidatos.length === 0 ? <p className="vacio">No hay días posibles en los próximos dos meses.</p> : (
        <>
          <h2 className="subtitulo">Sugeridos</h2>
          <ul className="lista-devolver">{sugeridos.map(fila)}</ul>
          {resto.length > 0 && (
            <>
              <h2 className="subtitulo">Otros días</h2>
              <ul className="lista-devolver">{resto.map(fila)}</ul>
            </>
          )}
        </>
      )}
    </div>
  )
}
