import { describe, it, expect } from 'vitest'
import {
  crearContexto, turnosBase, turnosDelDia, turnoDe, calcularPedido, opcionesDelDia,
  calcularAvisos, conteos, sugerirDevolucion, controlarRespuesta, estadoVisible, turnosDespues,
} from './rueda.js'
import {
  crearPedido, responderPedido, cancelarPedido, cambiarCompensacion, marcarPagado,
  agregarFeriado, quitarFeriado,
} from './operaciones.js'
import { sumarDias, esDomingo, hoyArgentina, diasDelMes, sumarMeses, fechaLarga, nombreMes } from './fechas.js'

const INICIO = '2027-01-01'
const HOY = '2027-01-10'

function datosVacios(extra = {}) {
  return {
    personas: [{ id: 1, nombre: 'Elias' }, { id: 2, nombre: 'Beto' }, { id: 3, nombre: 'Caro' }],
    config: { fechaInicio: INICIO, avisoDiasSeguidos: 4 },
    feriados: [], excepciones: [], pedidos: [], deudas: [],
    ...extra,
  }
}

let contador = 0
const ids = () => ({ id: `p${++contador}`, nuevoId: `d${++contador}`, ahora: '2027-01-10T12:00:00Z' })

describe('la rueda base', () => {
  it('respeta la tabla de los 3 días', () => {
    expect(turnosBase('2027-01-01', INICIO)).toEqual({ manana: 1, tarde: 2, descansa: 3 })
    expect(turnosBase('2027-01-02', INICIO)).toEqual({ manana: 3, tarde: 1, descansa: 2 })
    expect(turnosBase('2027-01-03', INICIO)).toEqual({ manana: 2, tarde: 3, descansa: 1 })
    expect(turnosBase('2027-01-04', INICIO)).toEqual({ manana: 1, tarde: 2, descansa: 3 })
  })

  it('antes del inicio no hay turnos', () => {
    expect(turnosBase('2026-12-31', INICIO)).toBeNull()
  })

  it('cada persona hace siempre mañana, tarde, descanso', () => {
    for (const p of [1, 2, 3]) {
      const seq = []
      for (let i = 0; i < 9; i++) seq.push(turnoDe(turnosBase(sumarDias(INICIO, i), INICIO), p))
      const desde = seq.indexOf('manana')
      const ciclo = seq.slice(desde, desde + 6)
      expect(ciclo).toEqual(['manana', 'tarde', 'descansa', 'manana', 'tarde', 'descansa'])
    }
  })

  it('cada 21 días: 7 mañanas, 7 tardes y 7 descansos para cada uno', () => {
    const ctx = crearContexto(datosVacios())
    for (const desde of [INICIO, '2027-03-15', '2028-02-27']) {
      const c = conteos(ctx, desde, sumarDias(desde, 20))
      for (const p of [1, 2, 3]) {
        expect(c[p]).toMatchObject({ mananas: 7, tardes: 7, descansos: 7 })
      }
    }
  })

  it('uno de cada tres domingos libre', () => {
    let domingo = INICIO
    while (!esDomingo(domingo)) domingo = sumarDias(domingo, 1)
    const libres = { 1: 0, 2: 0, 3: 0 }
    for (let i = 0; i < 30; i++) libres[turnosBase(sumarDias(domingo, i * 7), INICIO).descansa]++
    expect(libres).toEqual({ 1: 10, 2: 10, 3: 10 })
  })

  it('una excepción cambia solo ese día y no corre los siguientes', () => {
    const ctx = crearContexto(datosVacios({
      excepciones: [{ fecha: '2027-01-05', manana: 2, tarde: 3, descansa: 1 }],
    }))
    expect(turnosDelDia(ctx, '2027-01-05')).toMatchObject({ manana: 2, tarde: 3, descansa: 1, cambiado: true })
    expect(turnosDelDia(ctx, '2027-01-06')).toMatchObject({ ...turnosBase('2027-01-06', INICIO), cambiado: false })
    expect(turnosDelDia(ctx, '2027-01-04').cambiado).toBe(false)
  })
})

describe('pedidos', () => {
  const ctx = crearContexto(datosVacios())

  it('cambiar mañana por tarde va a quien tiene el otro turno', () => {
    // 13/1: mañana 1, tarde 2, descansa 3
    const r = calcularPedido(ctx, { tipo: 'cambio', fecha: '2027-01-13', de: 1 }, HOY)
    expect(r).toMatchObject({ ok: true, para: 2, despues: { manana: 2, tarde: 1, descansa: 3 } })
  })

  it('pedir que te cubran va a quien descansa', () => {
    const r = calcularPedido(ctx, { tipo: 'cubrir', fecha: '2027-01-13', de: 2 }, HOY)
    expect(r).toMatchObject({ ok: true, para: 3, despues: { manana: 1, tarde: 3, descansa: 2 } })
  })

  it('no se puede pedir sobre días que ya pasaron', () => {
    const r = calcularPedido(ctx, { tipo: 'cambio', fecha: '2027-01-09', de: 1 }, HOY)
    expect(r.ok).toBe(false)
    expect(r.error).toMatch(/ya pasaron/)
    expect(calcularPedido(ctx, { tipo: 'cambio', fecha: HOY, de: 1 }, HOY).ok).toBe(true)
  })

  it('el que descansa no puede pedir', () => {
    expect(calcularPedido(ctx, { tipo: 'cubrir', fecha: '2027-01-13', de: 3 }, HOY).ok).toBe(false)
    expect(opcionesDelDia(ctx, '2027-01-13', 3, HOY).motivo).toBe('descanso')
  })

  it('antes del inicio de la rueda no se puede pedir', () => {
    const r = calcularPedido(ctx, { tipo: 'cambio', fecha: '2026-12-31', de: 1 }, '2026-12-01')
    expect(r.ok).toBe(false)
  })

  it('no deja dos pedidos pendientes del mismo día de la misma persona', () => {
    let d = crearPedido(datosVacios(), 1, { tipo: 'cambio', fecha: '2027-01-13' }, HOY, ids())
    expect(() => crearPedido(d, 1, { tipo: 'cubrir', fecha: '2027-01-13' }, HOY, ids())).toThrow(/esperando/)
    d = crearPedido(d, 2, { tipo: 'cubrir', fecha: '2027-01-13' }, HOY, ids())
    expect(d.pedidos).toHaveLength(2)
  })

  it('opciones del día', () => {
    const o = opcionesDelDia(ctx, '2027-01-13', 1, HOY)
    expect(o.opciones.map((x) => [x.tipo, x.para])).toEqual([['cambio', 2], ['cubrir', 3]])
    expect(opcionesDelDia(ctx, '2027-01-02', 1, HOY).motivo).toBe('pasado')
  })
})

describe('responder pedidos', () => {
  it('aceptar un cubrir actualiza el día y anota la deuda', () => {
    let d = crearPedido(datosVacios(), 2, { tipo: 'cubrir', fecha: '2027-01-13', mensaje: 'Cumple' }, HOY, ids())
    const id = d.pedidos[0].id
    const r = responderPedido(d, 3, { id, acepta: true, compensacion: 'pagar', monto: '5000' }, HOY, ids())
    expect(r.resultado).toBe('aceptado')
    d = r.datos
    const ctx = crearContexto(d)
    expect(turnosDelDia(ctx, '2027-01-13')).toMatchObject({ manana: 1, tarde: 3, descansa: 2, cambiado: true })
    expect(d.deudas).toHaveLength(1)
    expect(d.deudas[0]).toMatchObject({ acreedor: 3, deudor: 2, turno: 'tarde', compensacion: 'pagar', monto: 5000, estado: 'abierta' })
    // los días siguientes no se mueven
    expect(turnosDelDia(ctx, '2027-01-14').cambiado).toBe(false)
  })

  it('rechazar deja todo igual', () => {
    let d = crearPedido(datosVacios(), 2, { tipo: 'cubrir', fecha: '2027-01-13' }, HOY, ids())
    const r = responderPedido(d, 3, { id: d.pedidos[0].id, acepta: false }, HOY, ids())
    expect(r.resultado).toBe('rechazado')
    expect(r.datos.excepciones).toHaveLength(0)
    expect(r.datos.deudas).toHaveLength(0)
  })

  it('solo responde a quien va dirigido', () => {
    const d = crearPedido(datosVacios(), 2, { tipo: 'cubrir', fecha: '2027-01-13' }, HOY, ids())
    expect(() => responderPedido(d, 1, { id: d.pedidos[0].id, acepta: true, compensacion: 'despues' }, HOY, ids()))
      .toThrow(/no es para vos/)
  })

  it('el cubrir necesita elegir la compensación', () => {
    const d = crearPedido(datosVacios(), 2, { tipo: 'cubrir', fecha: '2027-01-13' }, HOY, ids())
    expect(() => responderPedido(d, 3, { id: d.pedidos[0].id, acepta: true }, HOY, ids())).toThrow(/Elegí/)
  })

  it('al aceptar, controla que los turnos no hayan cambiado y vence los otros pedidos del día', () => {
    let d = datosVacios()
    d = crearPedido(d, 1, { tipo: 'cambio', fecha: '2027-01-13' }, HOY, ids()) // a Beto
    d = crearPedido(d, 2, { tipo: 'cubrir', fecha: '2027-01-13' }, HOY, ids()) // a Caro
    const [cambio, cubrir] = d.pedidos
    d = responderPedido(d, 2, { id: cambio.id, acepta: true }, HOY, ids()).datos
    expect(d.pedidos.find((p) => p.id === cubrir.id).estado).toBe('vencido')
    // aunque alguien intente responder el vencido, no se puede
    expect(() => responderPedido(d, 3, { id: cubrir.id, acepta: true, compensacion: 'despues' }, HOY, ids())).toThrow()
  })

  it('si los turnos cambiaron desde el pedido, el pedido vence y no se aplica', () => {
    let d = crearPedido(datosVacios(), 2, { tipo: 'cubrir', fecha: '2027-01-13' }, HOY, ids())
    // otro cambio se metió por otra vía
    d = { ...d, excepciones: [{ fecha: '2027-01-13', manana: 2, tarde: 1, descansa: 3 }] }
    const r = responderPedido(d, 3, { id: d.pedidos[0].id, acepta: true, compensacion: 'despues' }, HOY, ids())
    expect(r.resultado).toBe('vencido')
    expect(r.datos.excepciones[0]).toMatchObject({ manana: 2, tarde: 1 })
    expect(r.datos.deudas).toHaveLength(0)
  })

  it('no se acepta un pedido de un día que ya pasó', () => {
    const d = crearPedido(datosVacios(), 2, { tipo: 'cubrir', fecha: '2027-01-13' }, HOY, ids())
    const r = responderPedido(d, 3, { id: d.pedidos[0].id, acepta: true, compensacion: 'despues' }, '2027-01-14', ids())
    expect(r.resultado).toBe('vencido')
    expect(estadoVisible(d.pedidos[0], '2027-01-14')).toBe('vencido')
  })

  it('un cambio que vuelve el día a la rueda borra la excepción', () => {
    let d = crearPedido(datosVacios(), 1, { tipo: 'cambio', fecha: '2027-01-13' }, HOY, ids())
    d = responderPedido(d, 2, { id: d.pedidos[0].id, acepta: true }, HOY, ids()).datos
    expect(d.excepciones).toHaveLength(1)
    d = crearPedido(d, 1, { tipo: 'cambio', fecha: '2027-01-13' }, HOY, ids())
    d = responderPedido(d, 2, { id: d.pedidos[1].id, acepta: true }, HOY, ids()).datos
    expect(d.excepciones).toHaveLength(0)
  })

  it('solo quien hizo el pedido lo cancela', () => {
    const d = crearPedido(datosVacios(), 1, { tipo: 'cambio', fecha: '2027-01-13' }, HOY, ids())
    expect(() => cancelarPedido(d, 2, d.pedidos[0].id, 'x')).toThrow()
    expect(cancelarPedido(d, 1, d.pedidos[0].id, 'x').pedidos[0].estado).toBe('cancelado')
  })
})

describe('devolver un día', () => {
  function conDeuda() {
    // 13/1: Beto (2) tarde, Caro (3) descansa. Caro cubre a Beto.
    let d = crearPedido(datosVacios(), 2, { tipo: 'cubrir', fecha: '2027-01-13' }, HOY, ids())
    d = responderPedido(d, 3, { id: d.pedidos[0].id, acepta: true, compensacion: 'devolver' }, HOY, ids()).datos
    return d
  }

  it('el que cubrió elige un día donde él trabaja y el otro descansa', () => {
    let d = conDeuda()
    const deuda = d.deudas[0]
    const ctx = crearContexto(d)
    // 17/1: descansa Beto (2). Caro (3) trabaja.
    expect(turnosDelDia(ctx, '2027-01-17').descansa).toBe(2)
    const o = opcionesDelDia(ctx, '2027-01-17', 3, HOY)
    expect(o.opciones.map((x) => x.tipo)).toContain('devolver')
    // un día donde Beto no descansa no sirve
    expect(calcularPedido(ctx, { tipo: 'devolver', fecha: '2027-01-16', de: 3, deudaId: deuda.id }, HOY).ok).toBe(false)
    // solo el acreedor
    expect(calcularPedido(ctx, { tipo: 'devolver', fecha: '2027-01-17', de: 1, deudaId: deuda.id }, HOY).ok).toBe(false)

    d = crearPedido(d, 3, { tipo: 'devolver', fecha: '2027-01-17', deudaId: deuda.id }, HOY, ids())
    const pedido = d.pedidos.at(-1)
    expect(pedido.para).toBe(2)
    // no se puede usar dos veces mientras está pendiente
    expect(() => crearPedido(d, 3, { tipo: 'devolver', fecha: '2027-01-20', deudaId: deuda.id }, HOY, ids()))
      .toThrow(/Ya pediste/)
    d = responderPedido(d, 2, { id: pedido.id, acepta: true }, HOY, ids()).datos
    expect(d.deudas[0]).toMatchObject({ estado: 'saldada', saldadaCon: 'devolucion' })
    expect(turnosDelDia(crearContexto(d), '2027-01-17').descansa).toBe(3)
    // ni después de saldada
    expect(() => crearPedido(d, 3, { tipo: 'devolver', fecha: '2027-01-20', deudaId: deuda.id }, HOY, ids()))
      .toThrow(/ya se usó/)
  })

  it('si la deuda se saldó mientras tanto, la devolución vence', () => {
    let d = conDeuda()
    const deuda = d.deudas[0]
    d = crearPedido(d, 3, { tipo: 'devolver', fecha: '2027-01-17', deudaId: deuda.id }, HOY, ids())
    const pedido = d.pedidos.at(-1)
    d = marcarPagado(d, 3, deuda.id, 'x')
    expect(d.pedidos.find((p) => p.id === pedido.id).estado).toBe('vencido')
  })

  it('solo quien cubrió cambia la compensación o marca que le pagaron', () => {
    let d = conDeuda()
    const deuda = d.deudas[0]
    expect(() => cambiarCompensacion(d, 2, { deudaId: deuda.id, compensacion: 'pagar' }, 'x')).toThrow(/Solo quien cubrió/)
    expect(() => marcarPagado(d, 2, deuda.id, 'x')).toThrow(/Solo quien cubrió/)
    d = cambiarCompensacion(d, 3, { deudaId: deuda.id, compensacion: 'pagar', monto: 3000 }, 'x')
    expect(d.deudas[0]).toMatchObject({ compensacion: 'pagar', monto: 3000 })
    // si eligió cobrar, no puede pedir la devolución
    expect(() => crearPedido(d, 3, { tipo: 'devolver', fecha: '2027-01-17', deudaId: deuda.id }, HOY, ids()))
      .toThrow(/cobrar/)
    d = marcarPagado(d, 3, deuda.id, 'x')
    expect(d.deudas[0]).toMatchObject({ estado: 'saldada', saldadaCon: 'pago' })
    expect(() => marcarPagado(d, 3, deuda.id, 'x')).toThrow(/saldado/)
  })

  it('sugiere fechas donde el deudor descansa y el acreedor trabaja', () => {
    const d = conDeuda()
    const ctx = crearContexto(d)
    const s = sugerirDevolucion(ctx, d.deudas[0], HOY, 30)
    expect(s.length).toBeGreaterThan(5)
    for (const c of s) {
      const t = turnosDelDia(ctx, c.fecha)
      expect(t.descansa).toBe(2)
      expect(turnoDe(t, 3)).not.toBe('descansa')
      expect(c.fecha >= HOY).toBe(true)
    }
    expect(s.filter((c) => c.sugerido)).toHaveLength(3)
  })
})

describe('avisos', () => {
  const ctx = crearContexto(datosVacios())

  it('un cambio de mañana por tarde suelto no avisa nada', () => {
    for (let i = 0; i < 3; i++) {
      const fecha = sumarDias('2027-01-13', i)
      const t = turnosDelDia(ctx, fecha)
      expect(calcularAvisos(ctx, fecha, turnosDespues('cambio', t, t.manana, t.tarde))).toEqual([])
    }
  })

  it('cubrir un día suelto: 5 días seguidos y una tarde seguida de mañana', () => {
    for (let i = 0; i < 3; i++) {
      const fecha = sumarDias('2027-01-13', i)
      for (const turno of ['manana', 'tarde']) {
        const t = turnosDelDia(ctx, fecha)
        const despues = turnosDespues('cubrir', t, t[turno], t.descansa)
        const avisos = calcularAvisos(ctx, fecha, despues)
        expect(avisos).toContainEqual({ tipo: 'seguidos', persona: t.descansa, dias: 5 })
        expect(avisos.filter((a) => a.tipo === 'tardeManana' && a.persona === t.descansa)).toHaveLength(1)
        // el que pidió descansa: no tiene avisos
        expect(avisos.filter((a) => a.persona === t[turno])).toEqual([])
      }
    }
  })

  it('el límite de días seguidos se puede configurar', () => {
    const ctx6 = crearContexto(datosVacios({ config: { fechaInicio: INICIO, avisoDiasSeguidos: 6 } }))
    const t = turnosDelDia(ctx6, '2027-01-13')
    const avisos = calcularAvisos(ctx6, '2027-01-13', turnosDespues('cubrir', t, 1, 3))
    expect(avisos.filter((a) => a.tipo === 'seguidos')).toEqual([])
  })

  it('el aviso de tarde seguida de mañana indica los dos días', () => {
    // 13/1 Caro (3) descansa; el 12 hizo tarde. Si cubre la mañana del 13:
    const t = turnosDelDia(ctx, '2027-01-13')
    const avisos = calcularAvisos(ctx, '2027-01-13', turnosDespues('cubrir', t, 1, 3))
    expect(avisos).toContainEqual({ tipo: 'tardeManana', persona: 3, desde: '2027-01-12', hasta: '2027-01-13' })
  })
})

describe('conteos', () => {
  it('cuenta domingos y feriados trabajados', () => {
    const ctx = crearContexto(datosVacios({ feriados: [{ fecha: '2027-01-01', nombre: 'Año Nuevo' }] }))
    const c = conteos(ctx, '2027-01-01', '2027-01-31')
    const total = (k) => c[1][k] + c[2][k] + c[3][k]
    expect(total('mananas')).toBe(31)
    expect(total('tardes')).toBe(31)
    expect(total('descansos')).toBe(31)
    expect(total('domingos')).toBe(2 * 5) // 5 domingos, 2 personas trabajan cada uno
    expect(c[1].feriados + c[2].feriados).toBe(2) // el 1/1 trabajan 1 y 2
    expect(c[3].feriados).toBe(0)
  })

  it('cuenta los días cambiados', () => {
    const ctx = crearContexto(datosVacios({ excepciones: [{ fecha: '2027-01-01', manana: 3, tarde: 2, descansa: 1 }] }))
    const c = conteos(ctx, '2027-01-01', '2027-01-01')
    expect(c[3].mananas).toBe(1)
    expect(c[1].descansos).toBe(1)
  })
})

describe('feriados', () => {
  it('se agregan y se quitan', () => {
    let d = agregarFeriado(datosVacios(), { fecha: '2027-05-25', nombre: 'Revolución de Mayo' })
    d = agregarFeriado(d, { fecha: '2027-01-01', nombre: '' })
    expect(d.feriados.map((f) => f.fecha)).toEqual(['2027-01-01', '2027-05-25'])
    expect(d.feriados[0].nombre).toBe('Feriado')
    d = quitarFeriado(d, '2027-01-01')
    expect(d.feriados).toHaveLength(1)
    expect(() => agregarFeriado(d, { fecha: 'mal' })).toThrow()
  })
})

describe('fechas', () => {
  it('formatea en español', () => {
    expect(fechaLarga('2027-01-16')).toBe('sábado 16 de enero')
    expect(nombreMes('2027-01-16')).toBe('Enero 2027')
    expect(diasDelMes('2027-02-10')).toHaveLength(28)
    expect(sumarMeses('2027-12-01', 1)).toBe('2028-01-01')
    expect(sumarMeses('2027-01-01', -1)).toBe('2026-12-01')
  })

  it('hoy es el día de Argentina aunque en UTC ya sea mañana', () => {
    expect(hoyArgentina(new Date('2027-01-14T02:30:00Z'))).toBe('2027-01-13')
  })

  it('controlarRespuesta detecta un pedido inexistente', () => {
    expect(controlarRespuesta(crearContexto(datosVacios()), undefined, 1, HOY).ok).toBe(false)
  })
})
