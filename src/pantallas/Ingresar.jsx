import { useState } from 'react'
import { Mosaico, MensajeError } from '../componentes/Comunes.jsx'
import { useAccion } from '../errores.js'

export default function Ingresar({ backend, sesion, errorInicial }) {
  return (
    <div className="ingresar">
      <div className="ingresar-contenido">
        <Mosaico />
        <h1 className="ingresar-titulo">Horarios laborales</h1>
        <p className="ingresar-bajada">Quién va, quién descansa y quién cubre a quién.</p>
        {backend.modo === 'demo'
          ? <ElegirPersona backend={backend} />
          : <FormularioIngreso backend={backend} sesion={sesion} errorInicial={errorInicial} />}
      </div>
    </div>
  )
}

function FormularioIngreso({ backend, sesion, errorInicial }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const { ocupado, error, hacer } = useAccion(null)

  if (sesion?.fueraDelEquipo) {
    return (
      <div className="formulario">
        <p className="error" role="alert">
          Tu cuenta ({sesion.email}) no está en el equipo. Pedile a Elias que revise los mails cargados.
        </p>
        <button className="boton boton-oscuro" onClick={() => backend.salir()}>Salir</button>
      </div>
    )
  }

  async function entrar(e) {
    e.preventDefault()
    await hacer(() => backend.ingresar({ email: email.trim(), password }))
  }

  return (
    <form className="formulario" onSubmit={entrar}>
      <label className="campo">
        <span>Mail</span>
        <input type="email" autoComplete="email" inputMode="email" required value={email}
          onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="campo">
        <span>Contraseña</span>
        <input type="password" autoComplete="current-password" required value={password}
          onChange={(e) => setPassword(e.target.value)} />
      </label>
      <MensajeError texto={error || errorInicial} />
      <button className="boton boton-oscuro" disabled={ocupado}>{ocupado ? 'Entrando…' : 'Entrar'}</button>
    </form>
  )
}

function ElegirPersona({ backend }) {
  const personas = backend.personasDemo()
  return (
    <div className="formulario">
      <p className="nota-prueba">
        <strong>Modo de prueba.</strong> Todavía no hay conexión con Supabase: los datos son de ejemplo
        y quedan en este navegador. Abrí otra pestaña para ser otra persona.
      </p>
      <p className="campo-titulo">¿Quién sos?</p>
      {personas.map((p) => (
        <button key={p.id} className="boton boton-oscuro" onClick={() => backend.ingresarDemo(p.id)}>
          Soy {p.nombre}
        </button>
      ))}
      <button className="boton-texto" onClick={() => {
        if (confirm('¿Borrar los cambios y volver a los datos de ejemplo?')) backend.reiniciarEjemplo()
      }}>
        Volver a los datos de ejemplo
      </button>
    </div>
  )
}
