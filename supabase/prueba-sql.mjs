// Prueba los archivos SQL en un Postgres de prueba (PGlite), sin Supabase.
// Uso: npm run test:sql
// Imita lo mínimo de Supabase: los roles anon y authenticated, auth.users
// y auth.uid(). Después corre 01_esquema.sql y 02_mis_datos.sql.

import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { turnosBase } from '../src/lib/rueda.js'
import { sumarDias } from '../src/lib/fechas.js'

const db = new PGlite()
let fallas = 0
let pruebas = 0

function ok(cond, texto) {
  pruebas++
  if (!cond) fallas++
  console.log(`${cond ? '  ok   ' : '  FALLA'} ${texto}`)
}

async function q(sql, params = []) {
  return (await db.query(sql, params)).rows
}

/** Espera que falle con un mensaje que contenga `parte`. */
async function falla(sql, params, parte, texto) {
  try {
    await db.query(sql, params)
    ok(false, `${texto} (no falló)`)
  } catch (e) {
    ok(e.message.includes(parte), `${texto} → "${e.message}"`)
  }
}

const USUARIOS = {
  1: '11111111-1111-1111-1111-111111111111',
  2: '22222222-2222-2222-2222-222222222222',
  3: '33333333-3333-3333-3333-333333333333',
  extraño: '99999999-9999-9999-9999-999999999999',
}

async function como(quien) {
  await db.exec('reset role')
  if (quien === 'admin') return
  if (quien === 'anon') {
    await db.exec(`select set_config('request.jwt.claim.sub', '', false); set role anon`)
    return
  }
  await db.exec(`select set_config('request.jwt.claim.sub', '${USUARIOS[quien]}', false); set role authenticated`)
}

// ---------- Imitación de Supabase ----------
await db.exec(`
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable
    as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant usage on schema public to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  -- como en Supabase: las tablas nuevas quedan con permisos para anon y authenticated
  alter default privileges in schema public grant all on tables to anon, authenticated;
`)
try {
  await db.exec('create publication supabase_realtime')
} catch {
  console.log('  (PGlite no soporta publicaciones: se saltea la parte de tiempo real)')
}

console.log('\nCargando 01_esquema.sql y 02_mis_datos.sql…')
await db.exec(readFileSync(new URL('./01_esquema.sql', import.meta.url), 'utf8'))
await db.exec(readFileSync(new URL('./01_esquema.sql', import.meta.url), 'utf8')) // se puede correr dos veces
await db.exec(readFileSync(new URL('./02_mis_datos.sql', import.meta.url), 'utf8'))
ok(true, 'los dos archivos corren sin errores (el esquema, dos veces)')

// Datos de prueba: mails reales de prueba y una rueda que arrancó hace 30 días
await db.exec(`
  update public.personas set email = 'p' || id || '@prueba.com';
  insert into auth.users values
    ('${USUARIOS[1]}', 'P1@prueba.com'), ('${USUARIOS[2]}', 'p2@prueba.com'),
    ('${USUARIOS[3]}', 'p3@prueba.com'), ('${USUARIOS.extraño}', 'otro@prueba.com');
  update public.config set fecha_inicio = public.hoy() - 30;
`)
const [{ hoy, inicio }] = await q(`select public.hoy()::text as hoy, fecha_inicio::text as inicio from public.config`)
console.log(`  hoy (Argentina): ${hoy}, inicio de prueba: ${inicio}`)

/** Busca, desde hoy+desde, el primer día donde se cumpla la condición sobre la rueda base. */
function buscarDia(cond, desde = 1) {
  for (let i = desde; i < desde + 30; i++) {
    const f = sumarDias(hoy, i)
    const t = turnosBase(f, inicio)
    if (cond(t)) return { f, t }
  }
  throw new Error('no encontré día')
}
const turnosSQL = async (f) => (await q(`select * from public.turnos_del_dia($1)`, [f]))[0]

// ---------- La rueda ----------
console.log('\nLa rueda')
let iguales = true
for (let i = -40; i < 60; i++) {
  const f = sumarDias(hoy, i)
  const sql = await turnosSQL(f)
  const js = turnosBase(f, inicio)
  if (js === null ? sql.manana !== null : (sql.manana !== js.manana || sql.tarde !== js.tarde || sql.descansa !== js.descansa)) {
    iguales = false
  }
}
ok(iguales, 'el SQL calcula la misma rueda que la app (100 días, incluso antes del inicio)')

// ---------- Permisos ----------
console.log('\nPermisos')
await como('anon')
await falla(`select * from public.personas`, [], 'permission denied', 'sin login no se puede leer')
await falla(`select public.crear_pedido('cambio', current_date)`, [], 'permission denied', 'sin login no se puede pedir')

await como('extraño')
for (const t of ['personas', 'config', 'feriados', 'pedidos', 'deudas', 'excepciones']) {
  const filas = await q(`select * from public.${t}`)
  ok(filas.length === 0, `alguien con cuenta pero fuera del equipo no ve nada en ${t}`)
}
await falla(`select public.crear_pedido('cambio', $1::date)`, [sumarDias(hoy, 1)], 'No sos parte', 'alguien fuera del equipo no puede pedir')
await falla(`select public.agregar_feriado('2027-05-02', 'x')`, [], 'No sos parte', 'alguien fuera del equipo no agrega feriados')

await como(1)
ok((await q(`select * from public.personas`)).length === 3, 'alguien del equipo ve a los tres')
ok((await q(`select public.mi_persona() as p`))[0].p === 1, 'mi_persona reconoce el mail sin importar mayúsculas')
await falla(`insert into public.excepciones values (current_date, 1, 2, 3, null)`, [], 'permission denied', 'no se pueden escribir excepciones directo')
await falla(`update public.pedidos set estado = 'aceptado'`, [], 'permission denied', 'no se pueden modificar pedidos directo')
await falla(`delete from public.deudas`, [], 'permission denied', 'no se pueden borrar deudas directo')
await falla(`insert into public.feriados values (current_date, 'x')`, [], 'permission denied', 'no se pueden escribir feriados directo')
await falla(`update public.personas set nombre = 'x'`, [], 'permission denied', 'no se pueden cambiar personas directo')
await falla(`update public.config set fecha_inicio = current_date`, [], 'permission denied', 'no se puede mover la fecha de inicio desde la app')
await falla(`select * from public.turnos_del_dia(current_date)`, [], 'permission denied', 'las funciones internas no se pueden llamar desde la app')

// ---------- Pedidos ----------
console.log('\nPedidos')
// Día donde 1 va a la mañana, 2 a la tarde y 3 descansa
const A = buscarDia((t) => t.manana === 1)
const pedir = (tipo, f, deuda = null, msg = null) =>
  q(`select public.crear_pedido($1, $2::date, $3, $4::uuid) as id`, [tipo, f, msg, deuda]).then((r) => r[0].id)
const pedido = async (id) => (await q(`select * from public.pedidos where id = $1`, [id]))[0]
const responder = (id, acepta, comp = null, monto = null) =>
  q(`select public.responder_pedido($1::uuid, $2, $3, $4) as r`, [id, acepta, comp, monto]).then((r) => r[0].r)

await falla(`select public.crear_pedido('cambio', $1::date)`, [sumarDias(hoy, -1)], 'ya pasaron', 'no se puede pedir sobre días que ya pasaron')
await falla(`select public.crear_pedido('cambio', $1::date)`, [sumarDias(inicio, -1)], 'ya pasaron', 'tampoco antes del inicio')
await como(3)
await falla(`select public.crear_pedido('cubrir', $1::date)`, [A.f], 'descansás', 'el que descansa no puede pedir')

await como(1)
const p1 = await pedir('cambio', A.f, null, 'Tengo médico')
ok((await pedido(p1)).para === 2, 'cambiar mañana por tarde va a quien tiene la tarde')
await falla(`select public.crear_pedido('cubrir', $1::date)`, [A.f], 'esperando respuesta', 'no deja dos pedidos pendientes del mismo día')
await como(2)
const p2 = await pedir('cubrir', A.f)
ok((await pedido(p2)).para === 3, 'pedir que te cubran va a quien descansa')

await como(3)
await falla(`select public.responder_pedido($1::uuid, true)`, [p1], 'no es para vos', 'solo responde a quien va dirigido')
await falla(`select public.cancelar_pedido($1::uuid)`, [p1], 'Solo quien hizo', 'solo quien pidió puede cancelar')
await falla(`select public.responder_pedido($1::uuid, true)`, [p2], 'Elegí cómo', 'el cubrir necesita elegir compensación')
await falla(`select public.responder_pedido($1::uuid, true, 'pagar', -5)`, [p2], 'positivo', 'el monto no puede ser negativo')

await como(2)
ok((await responder(p1, true)).resultado === 'aceptado', 'aceptar el cambio')
const ex = (await q(`select * from public.excepciones where fecha = $1`, [A.f]))[0]
ok(ex && ex.manana === 2 && ex.tarde === 1 && ex.descansa === 3, 'el cambio queda guardado como excepción de ese día')
ok((await q(`select count(*)::int as n from public.excepciones`))[0].n === 1, 'no se tocan los demás días')
ok((await pedido(p2)).estado === 'vencido', 'el otro pedido pendiente de ese día queda vencido')
await como(3)
await falla(`select public.responder_pedido($1::uuid, true, 'despues')`, [p2], 'ya no está esperando', 'un vencido ya no se puede aceptar')

// Rechazar deja todo igual
const B = buscarDia((t) => t.manana === 1, 4)
await como(1)
const p3 = await pedir('cubrir', B.f)
await como(3)
ok((await responder(p3, false)).resultado === 'rechazado', 'rechazar')
ok((await q(`select count(*)::int as n from public.excepciones where fecha = $1`, [B.f]))[0].n === 0, 'al rechazar, el día queda igual')

// Si los turnos cambiaron desde el pedido, al aceptar vence
await como(1)
const p4 = await pedir('cambio', B.f)
await como('admin')
await db.query(`insert into public.excepciones values ($1, $2, $3, $4, null)`, [B.f, B.t.tarde, B.t.manana, B.t.descansa])
await como(2)
const r4 = await responder(p4, true)
ok(r4.resultado === 'vencido' && r4.motivo.includes('cambiaron'), 'si los turnos cambiaron desde el pedido, vence y no se aplica')
await como('admin')
await db.query(`delete from public.excepciones where fecha = $1`, [B.f])

// Un pedido de un día que ya pasó no se puede aceptar
const C = buscarDia((t) => t.manana === 1, 8)
await como(1)
const p5 = await pedir('cambio', C.f)
await como('admin')
const ayer = sumarDias(hoy, -1)
const tAyer = turnosBase(ayer, inicio)
await db.query(`update public.pedidos set fecha = $2, de = $3, para = $4, antes_manana = $5, antes_tarde = $6, antes_descansa = $7 where id = $1`,
  [p5, ayer, tAyer.manana, tAyer.tarde, tAyer.manana, tAyer.tarde, tAyer.descansa])
await como(tAyer.tarde)
const r5 = await responder(p5, true)
ok(r5.resultado === 'vencido' && r5.motivo.includes('pasó'), 'no se acepta un pedido de un día que ya pasó')

// Un cambio que deja el día como la rueda borra la excepción
await como(1)
const p6 = await pedir('cambio', A.f) // ahora 1 está a la tarde ese día
ok((await pedido(p6)).para === 2, 'se puede volver a pedir sobre un día cambiado')
await como(2)
await responder(p6, true)
ok((await q(`select count(*)::int as n from public.excepciones where fecha = $1`, [A.f]))[0].n === 0, 'si el día vuelve a ser como la rueda, se borra la excepción')

// ---------- Cubrir, deuda y devolución ----------
console.log('\nCubrir y devolver')
const D = buscarDia((t) => t.manana === 1, 10) // 1 mañana, 3 descansa
await como(1)
const p7 = await pedir('cubrir', D.f, null, 'Cumpleaños')
await como(3)
ok((await responder(p7, true, 'devolver')).resultado === 'aceptado', 'Persona 3 cubre a Persona 1')
const ex7 = (await q(`select * from public.excepciones where fecha = $1`, [D.f]))[0]
ok(ex7.manana === 3 && ex7.descansa === 1, 'quien cubre toma el turno y quien pidió descansa')
const deuda = (await q(`select * from public.deudas where pedido_id = $1`, [p7]))[0]
ok(deuda && deuda.acreedor === 3 && deuda.deudor === 1 && deuda.turno === 'manana' && deuda.estado === 'abierta',
  'queda anotado que Persona 1 le debe un día a Persona 3')

// Devolver: un día donde 3 trabaja y 1 descansa
const E = buscarDia((t) => t.descansa === 1, 12) // ese día 3 va a la tarde
const F = buscarDia((t) => t.descansa === 1, 20)
await como(2)
await falla(`select public.crear_pedido('devolver', $1::date, null, $2::uuid)`, [E.f, deuda.id], 'Solo quien cubrió puede usar', 'otra persona no puede usar ese día a favor')
await como(1)
await falla(`select public.cambiar_compensacion($1::uuid, 'pagar')`, [deuda.id], 'Solo quien cubrió', 'solo quien cubrió cambia la compensación')
await falla(`select public.marcar_pagado($1::uuid)`, [deuda.id], 'Solo quien cubrió', 'solo quien cubrió marca que le pagaron')
await como(3)
const G = buscarDia((t) => t.descansa === 2 && t.manana === 3, 12)
await falla(`select public.crear_pedido('devolver', $1::date, null, $2::uuid)`, [G.f, deuda.id], 'no descansa quien te debe', 'tiene que ser un día en que el otro descansa')
const p8 = await pedir('devolver', E.f, deuda.id)
ok((await pedido(p8)).para === 1, 'la devolución va a quien debe el día')
await falla(`select public.crear_pedido('devolver', $1::date, null, $2::uuid)`, [F.f, deuda.id], 'Ya pediste usar', 'el mismo día a favor no se usa dos veces a la vez')
await como(1)
ok((await responder(p8, true)).resultado === 'aceptado', 'Persona 1 acepta devolver el día')
const deuda2 = (await q(`select * from public.deudas where id = $1`, [deuda.id]))[0]
ok(deuda2.estado === 'saldada' && deuda2.saldada_con === 'devolucion', 'la deuda queda saldada')
const ex8 = (await q(`select * from public.excepciones where fecha = $1`, [E.f]))[0]
ok(ex8.tarde === 1 && ex8.descansa === 3, 'ese día Persona 1 hace el turno y Persona 3 descansa')
await como(3)
await falla(`select public.crear_pedido('devolver', $1::date, null, $2::uuid)`, [F.f, deuda.id], 'ya se usó', 'un día a favor ya usado no se puede volver a usar')

// Cobrar
console.log('\nCobrar')
const H = buscarDia((t) => t.tarde === 2, 14) // 2 tarde; descansa alguien
await como(2)
const p9 = await pedir('cubrir', H.f)
const quienCubre = (await pedido(p9)).para
await como(quienCubre)
await responder(p9, true, 'pagar', 5000)
const deuda3 = (await q(`select * from public.deudas where pedido_id = $1`, [p9]))[0]
ok(deuda3.compensacion === 'pagar' && Number(deuda3.monto) === 5000, 'se anota el monto (opcional)')
await falla(`select public.crear_pedido('devolver', $1::date, null, $2::uuid)`,
  [buscarDia((t) => t.descansa === 2 && t.manana !== 2 && (t.manana === quienCubre || t.tarde === quienCubre), 15).f, deuda3.id],
  'Elegiste cobrar', 'si eligió cobrar, no pide devolución')
await q(`select public.cambiar_compensacion($1::uuid, 'devolver')`, [deuda3.id])
ok((await q(`select monto from public.deudas where id = $1`, [deuda3.id]))[0].monto === null, 'cambiar a devolver borra el monto')
const I = buscarDia((t) => t.descansa === 2 && (t.manana === quienCubre || t.tarde === quienCubre), 15)
const p10 = await pedir('devolver', I.f, deuda3.id)
await q(`select public.marcar_pagado($1::uuid)`, [deuda3.id])
ok((await q(`select estado, saldada_con from public.deudas where id = $1`, [deuda3.id]))[0].saldada_con === 'pago', 'marcar que le pagaron salda la deuda')
ok((await pedido(p10)).estado === 'vencido', 'y la devolución que estaba pendiente queda vencida')
await falla(`select public.marcar_pagado($1::uuid)`, [deuda3.id], 'ya está saldado', 'no se marca dos veces')

// Cancelar
await como(1)
const J = buscarDia((t) => t.manana === 1 || t.tarde === 1, 25)
const p11 = await pedir('cambio', J.f)
await q(`select public.cancelar_pedido($1::uuid)`, [p11])
ok((await pedido(p11)).estado === 'cancelado', 'quien pidió puede cancelar')

// Feriados
console.log('\nFeriados')
await q(`select public.agregar_feriado('2027-05-02', 'Prueba')`)
ok((await q(`select * from public.feriados where fecha = '2027-05-02'`)).length === 1, 'alguien del equipo agrega un feriado')
await q(`select public.quitar_feriado('2027-05-02')`)
ok((await q(`select * from public.feriados where fecha = '2027-05-02'`)).length === 0, 'y lo quita')
ok((await q(`select count(*)::int as n from public.feriados`))[0].n === 16, 'están los 16 feriados de 2027')

// Tiempo real
await como('admin')
try {
  const pub = await q(`select tablename from pg_publication_tables where pubname = 'supabase_realtime'`)
  ok(pub.length === 6, 'las 6 tablas están en tiempo real')
} catch { /* PGlite sin publicaciones */ }

console.log(`\n${pruebas - fallas} de ${pruebas} pruebas bien${fallas ? `, ${fallas} FALLAS` : ''}.`)
process.exit(fallas ? 1 : 0)
