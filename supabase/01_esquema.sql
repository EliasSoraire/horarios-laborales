-- =====================================================================
-- Horarios laborales: tablas, funciones y permisos.
-- Pegalo entero en Supabase > SQL Editor y tocá "Run". Se corre una vez
-- en un proyecto nuevo (si lo volvés a correr, actualiza las funciones).
--
-- Idea general:
--  * La rueda base no se guarda: se calcula desde config.fecha_inicio.
--  * Cada cambio aceptado se guarda como una excepción de ese día.
--  * Desde la app solo se puede LEER. Todo cambio pasa por las funciones
--    de abajo, que controlan quién pide y quién acepta.
-- =====================================================================

-- ---------- Tablas ----------

create table if not exists public.personas (
  id smallint primary key check (id between 1 and 3),       -- lugar en la rueda
  nombre text not null check (length(trim(nombre)) between 1 and 40),
  email text not null unique
);

create table if not exists public.config (
  id boolean primary key default true check (id),            -- una sola fila
  fecha_inicio date not null,
  aviso_dias_seguidos smallint not null default 4 check (aviso_dias_seguidos between 2 and 14),
  hora_manana text,
  hora_tarde text
);

create table if not exists public.feriados (
  fecha date primary key,
  nombre text not null check (length(nombre) between 1 and 80)
);

create table if not exists public.pedidos (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('cambio', 'cubrir', 'devolver')),
  fecha date not null,
  de smallint not null references public.personas (id),
  para smallint not null references public.personas (id),
  mensaje text check (length(mensaje) <= 300),
  estado text not null default 'pendiente'
    check (estado in ('pendiente', 'aceptado', 'rechazado', 'cancelado', 'vencido')),
  -- cómo estaba el día cuando se pidió (para controlar al aceptar)
  antes_manana smallint not null,
  antes_tarde smallint not null,
  antes_descansa smallint not null,
  deuda_id uuid,
  compensacion text check (compensacion in ('devolver', 'pagar', 'despues')),
  monto numeric(12, 2) check (monto >= 0),
  creado_en timestamptz not null default now(),
  respondido_en timestamptz,
  check (de <> para)
);

create table if not exists public.deudas (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null unique references public.pedidos (id),
  acreedor smallint not null references public.personas (id),   -- el que cubrió
  deudor smallint not null references public.personas (id),     -- el que debe el día
  fecha date not null,
  turno text not null check (turno in ('manana', 'tarde')),
  compensacion text not null check (compensacion in ('devolver', 'pagar', 'despues')),
  monto numeric(12, 2) check (monto >= 0),
  estado text not null default 'abierta' check (estado in ('abierta', 'saldada')),
  saldada_con text check (saldada_con in ('devolucion', 'pago')),
  saldada_pedido_id uuid unique references public.pedidos (id),  -- un día a favor se usa una sola vez
  creada_en timestamptz not null default now(),
  saldada_en timestamptz,
  check (acreedor <> deudor)
);

do $$ begin
  alter table public.pedidos
    add constraint pedidos_deuda_fk foreign key (deuda_id) references public.deudas (id);
exception when duplicate_object then null;
end $$;

create table if not exists public.excepciones (
  fecha date primary key,
  manana smallint not null references public.personas (id),
  tarde smallint not null references public.personas (id),
  descansa smallint not null references public.personas (id),
  pedido_id uuid references public.pedidos (id),
  check (manana <> tarde and tarde <> descansa and manana <> descansa)
);

create index if not exists pedidos_pendientes_por_fecha on public.pedidos (fecha) where estado = 'pendiente';
-- una persona no puede tener dos pedidos pendientes para el mismo día
create unique index if not exists pedidos_uno_pendiente_por_dia on public.pedidos (de, fecha) where estado = 'pendiente';
-- un mismo día a favor no puede estar en dos devoluciones a la vez
create unique index if not exists pedidos_una_devolucion_pendiente on public.pedidos (deuda_id)
  where estado = 'pendiente' and tipo = 'devolver';

-- ---------- Funciones de ayuda ----------

-- Hoy en Argentina
create or replace function public.hoy() returns date
language sql stable set search_path = public
as $$ select (now() at time zone 'America/Argentina/Buenos_Aires')::date $$;

-- Qué persona soy (por el mail de mi cuenta), o null si no soy del equipo
create or replace function public.mi_persona() returns smallint
language sql stable security definer set search_path = public, auth
as $$
  select p.id from public.personas p
  join auth.users u on lower(u.email) = lower(p.email)
  where u.id = auth.uid()
$$;

create or replace function public.es_del_equipo() returns boolean
language sql stable security definer set search_path = public
as $$ select public.mi_persona() is not null $$;

-- La rueda pura (null antes del inicio)
create or replace function public.turnos_base(p_fecha date,
  out manana smallint, out tarde smallint, out descansa smallint)
language plpgsql stable security definer set search_path = public
as $$
declare
  v_inicio date;
  v_dia int;
begin
  select c.fecha_inicio into v_inicio from public.config c;
  if v_inicio is null or p_fecha < v_inicio then
    return;
  end if;
  v_dia := (p_fecha - v_inicio) % 3;
  if v_dia = 0 then manana := 1; tarde := 2; descansa := 3;
  elsif v_dia = 1 then manana := 3; tarde := 1; descansa := 2;
  else manana := 2; tarde := 3; descansa := 1;
  end if;
end $$;

-- La rueda con los cambios aceptados
create or replace function public.turnos_del_dia(p_fecha date,
  out manana smallint, out tarde smallint, out descansa smallint)
language plpgsql stable security definer set search_path = public
as $$
begin
  select b.manana, b.tarde, b.descansa into manana, tarde, descansa from public.turnos_base(p_fecha) b;
  if manana is null then
    return;
  end if;
  select e.manana, e.tarde, e.descansa into manana, tarde, descansa
  from public.excepciones e where e.fecha = p_fecha;
  if not found then
    select b.manana, b.tarde, b.descansa into manana, tarde, descansa from public.turnos_base(p_fecha) b;
  end if;
end $$;

-- ---------- Funciones que usa la app ----------

create or replace function public.crear_pedido(
  p_tipo text, p_fecha date, p_mensaje text default null, p_deuda_id uuid default null)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_yo smallint := public.mi_persona();
  v_t record;
  v_mio text;
  v_para smallint;
  v_deuda public.deudas%rowtype;
  v_mensaje text := nullif(trim(p_mensaje), '');
  v_id uuid;
begin
  if v_yo is null then raise exception 'No sos parte del equipo.'; end if;
  if p_tipo is null or p_tipo not in ('cambio', 'cubrir', 'devolver') then
    raise exception 'Ese tipo de pedido no existe.';
  end if;
  if p_fecha is null or p_fecha < public.hoy() then
    raise exception 'No se puede pedir sobre días que ya pasaron.';
  end if;
  if length(v_mensaje) > 300 then raise exception 'El mensaje es muy largo (máximo 300 letras).'; end if;

  perform pg_advisory_xact_lock(hashtext('dia:' || p_fecha::text));
  select * into v_t from public.turnos_del_dia(p_fecha);
  if v_t.manana is null then raise exception 'Ese día la rueda todavía no arrancó.'; end if;
  v_mio := case v_yo when v_t.manana then 'manana' when v_t.tarde then 'tarde' else 'descansa' end;
  if v_mio = 'descansa' then raise exception 'Ese día descansás: no hay nada para cambiar.'; end if;
  if exists (select 1 from public.pedidos where de = v_yo and fecha = p_fecha and estado = 'pendiente') then
    raise exception 'Ya tenés un pedido esperando respuesta para ese día.';
  end if;

  if p_tipo = 'cambio' then
    v_para := case v_mio when 'manana' then v_t.tarde else v_t.manana end;
  elsif p_tipo = 'cubrir' then
    v_para := v_t.descansa;
  else
    select * into v_deuda from public.deudas where id = p_deuda_id for update;
    if not found then raise exception 'No encontramos ese día a favor.'; end if;
    if v_deuda.acreedor <> v_yo then raise exception 'Solo quien cubrió puede usar ese día a favor.'; end if;
    if v_deuda.estado <> 'abierta' then raise exception 'Ese día a favor ya se usó.'; end if;
    if v_deuda.compensacion = 'pagar' then
      raise exception 'Elegiste cobrar ese día. Si preferís descansar, cambialo en Saldo.';
    end if;
    if exists (select 1 from public.pedidos
               where deuda_id = v_deuda.id and tipo = 'devolver' and estado = 'pendiente') then
      raise exception 'Ya pediste usar ese día a favor. Esperá la respuesta o cancelá ese pedido.';
    end if;
    if v_t.descansa <> v_deuda.deudor then
      raise exception 'Ese día no descansa quien te debe el día.';
    end if;
    v_para := v_deuda.deudor;
  end if;

  insert into public.pedidos (tipo, fecha, de, para, mensaje, antes_manana, antes_tarde, antes_descansa, deuda_id)
  values (p_tipo, p_fecha, v_yo, v_para, v_mensaje, v_t.manana, v_t.tarde, v_t.descansa,
          case when p_tipo = 'devolver' then p_deuda_id end)
  returning id into v_id;
  return v_id;
end $$;

-- Devuelve {"resultado": "aceptado" | "rechazado" | "vencido", "motivo": "..."}
create or replace function public.responder_pedido(
  p_id uuid, p_acepta boolean, p_compensacion text default null, p_monto numeric default null)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_yo smallint := public.mi_persona();
  v_p public.pedidos%rowtype;
  v_t record;
  v_b record;
  v_mio text;
  v_m smallint; v_ta smallint; v_d smallint;
  v_deuda public.deudas%rowtype;
  v_motivo text;
begin
  if v_yo is null then raise exception 'No sos parte del equipo.'; end if;
  select * into v_p from public.pedidos where id = p_id for update;
  if not found then raise exception 'No encontramos ese pedido.'; end if;
  if v_p.estado <> 'pendiente' then raise exception 'Ese pedido ya no está esperando respuesta.'; end if;
  if v_p.para <> v_yo then raise exception 'Ese pedido no es para vos.'; end if;

  if not coalesce(p_acepta, false) then
    update public.pedidos set estado = 'rechazado', respondido_en = now() where id = p_id;
    return jsonb_build_object('resultado', 'rechazado');
  end if;

  perform pg_advisory_xact_lock(hashtext('dia:' || v_p.fecha::text));

  -- ¿Sigue valiendo?
  select * into v_t from public.turnos_del_dia(v_p.fecha);
  if v_p.fecha < public.hoy() then
    v_motivo := 'El día ya pasó.';
  elsif v_t.manana is distinct from v_p.antes_manana or v_t.tarde is distinct from v_p.antes_tarde
     or v_t.descansa is distinct from v_p.antes_descansa then
    v_motivo := 'Los turnos de ese día cambiaron desde que se hizo el pedido.';
  elsif v_p.tipo = 'devolver' then
    select * into v_deuda from public.deudas where id = v_p.deuda_id for update;
    if not found or v_deuda.estado <> 'abierta' then v_motivo := 'Ese día a favor ya se usó.'; end if;
  end if;
  if v_motivo is not null then
    update public.pedidos set estado = 'vencido', respondido_en = now() where id = p_id;
    return jsonb_build_object('resultado', 'vencido', 'motivo', v_motivo);
  end if;

  if v_p.tipo = 'cubrir' then
    if p_compensacion is null or p_compensacion not in ('devolver', 'pagar', 'despues') then
      raise exception 'Elegí cómo lo arreglan.';
    end if;
    if p_monto is not null and p_monto < 0 then raise exception 'El monto tiene que ser un número positivo.'; end if;
  end if;

  -- Cómo queda el día
  v_mio := case v_p.de when v_p.antes_manana then 'manana' else 'tarde' end;
  if v_p.tipo = 'cambio' then
    v_m := v_p.antes_tarde; v_ta := v_p.antes_manana; v_d := v_p.antes_descansa;
  else
    v_d := v_p.de;
    if v_mio = 'manana' then v_m := v_p.para; v_ta := v_p.antes_tarde;
    else v_m := v_p.antes_manana; v_ta := v_p.para;
    end if;
  end if;

  -- Se guarda como excepción de ese día (si quedó igual a la rueda, se borra)
  select * into v_b from public.turnos_base(v_p.fecha);
  delete from public.excepciones where fecha = v_p.fecha;
  if not (v_m = v_b.manana and v_ta = v_b.tarde) then
    insert into public.excepciones (fecha, manana, tarde, descansa, pedido_id)
    values (v_p.fecha, v_m, v_ta, v_d, v_p.id);
  end if;

  update public.pedidos
  set estado = 'aceptado', respondido_en = now(),
      compensacion = case when v_p.tipo = 'cubrir' then p_compensacion end,
      monto = case when v_p.tipo = 'cubrir' and p_compensacion = 'pagar' then p_monto end
  where id = v_p.id;

  -- Los otros pedidos pendientes de ese día quedan vencidos
  update public.pedidos set estado = 'vencido', respondido_en = now()
  where fecha = v_p.fecha and estado = 'pendiente' and id <> v_p.id;

  if v_p.tipo = 'cubrir' then
    insert into public.deudas (pedido_id, acreedor, deudor, fecha, turno, compensacion, monto)
    values (v_p.id, v_p.para, v_p.de, v_p.fecha, v_mio, p_compensacion,
            case when p_compensacion = 'pagar' then p_monto end);
  elsif v_p.tipo = 'devolver' then
    update public.deudas
    set estado = 'saldada', saldada_con = 'devolucion', saldada_pedido_id = v_p.id, saldada_en = now()
    where id = v_p.deuda_id;
  end if;

  return jsonb_build_object('resultado', 'aceptado');
end $$;

create or replace function public.cancelar_pedido(p_id uuid) returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_yo smallint := public.mi_persona();
  v_p public.pedidos%rowtype;
begin
  if v_yo is null then raise exception 'No sos parte del equipo.'; end if;
  select * into v_p from public.pedidos where id = p_id for update;
  if not found then raise exception 'No encontramos ese pedido.'; end if;
  if v_p.de <> v_yo then raise exception 'Solo quien hizo el pedido lo puede cancelar.'; end if;
  if v_p.estado <> 'pendiente' then raise exception 'Ese pedido ya no está esperando respuesta.'; end if;
  update public.pedidos set estado = 'cancelado', respondido_en = now() where id = p_id;
end $$;

-- Busca la deuda y controla que yo sea quien cubrió y que siga abierta
create or replace function public.deuda_del_acreedor(p_deuda_id uuid) returns public.deudas
language plpgsql security definer set search_path = public
as $$
declare
  v_yo smallint := public.mi_persona();
  v_deuda public.deudas%rowtype;
begin
  if v_yo is null then raise exception 'No sos parte del equipo.'; end if;
  select * into v_deuda from public.deudas where id = p_deuda_id for update;
  if not found then raise exception 'No encontramos ese día a favor.'; end if;
  if v_deuda.acreedor <> v_yo then raise exception 'Solo quien cubrió puede cambiar esto.'; end if;
  if v_deuda.estado <> 'abierta' then raise exception 'Ese día a favor ya está saldado.'; end if;
  return v_deuda;
end $$;

create or replace function public.cambiar_compensacion(
  p_deuda_id uuid, p_compensacion text, p_monto numeric default null) returns void
language plpgsql security definer set search_path = public
as $$
begin
  perform public.deuda_del_acreedor(p_deuda_id);
  if p_compensacion is null or p_compensacion not in ('devolver', 'pagar', 'despues') then
    raise exception 'Esa forma de arreglar no existe.';
  end if;
  if p_monto is not null and p_monto < 0 then raise exception 'El monto tiene que ser un número positivo.'; end if;
  update public.deudas
  set compensacion = p_compensacion, monto = case when p_compensacion = 'pagar' then p_monto end
  where id = p_deuda_id;
  if p_compensacion = 'pagar' then
    update public.pedidos set estado = 'vencido', respondido_en = now()
    where deuda_id = p_deuda_id and tipo = 'devolver' and estado = 'pendiente';
  end if;
end $$;

create or replace function public.marcar_pagado(p_deuda_id uuid) returns void
language plpgsql security definer set search_path = public
as $$
begin
  perform public.deuda_del_acreedor(p_deuda_id);
  update public.deudas
  set compensacion = 'pagar', estado = 'saldada', saldada_con = 'pago', saldada_en = now()
  where id = p_deuda_id;
  update public.pedidos set estado = 'vencido', respondido_en = now()
  where deuda_id = p_deuda_id and tipo = 'devolver' and estado = 'pendiente';
end $$;

create or replace function public.agregar_feriado(p_fecha date, p_nombre text) returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_nombre text := coalesce(nullif(trim(p_nombre), ''), 'Feriado');
begin
  if public.mi_persona() is null then raise exception 'No sos parte del equipo.'; end if;
  if p_fecha is null then raise exception 'Elegí una fecha.'; end if;
  if length(v_nombre) > 80 then raise exception 'El nombre es muy largo.'; end if;
  insert into public.feriados (fecha, nombre) values (p_fecha, v_nombre)
  on conflict (fecha) do update set nombre = excluded.nombre;
end $$;

create or replace function public.quitar_feriado(p_fecha date) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if public.mi_persona() is null then raise exception 'No sos parte del equipo.'; end if;
  delete from public.feriados where fecha = p_fecha;
end $$;

-- ---------- Seguridad (RLS y permisos) ----------

alter table public.personas enable row level security;
alter table public.config enable row level security;
alter table public.feriados enable row level security;
alter table public.pedidos enable row level security;
alter table public.deudas enable row level security;
alter table public.excepciones enable row level security;

do $$
declare
  v_tabla text;
begin
  foreach v_tabla in array array['personas', 'config', 'feriados', 'pedidos', 'deudas', 'excepciones'] loop
    execute format('drop policy if exists "solo el equipo lee" on public.%I', v_tabla);
    execute format(
      'create policy "solo el equipo lee" on public.%I for select to authenticated using ((select public.es_del_equipo()))',
      v_tabla);
  end loop;
end $$;

-- Desde la app solo se lee; nadie escribe directo en las tablas
revoke all on all tables in schema public from anon, authenticated;
grant select on public.personas, public.config, public.feriados, public.pedidos, public.deudas, public.excepciones
  to authenticated;

-- Solo el equipo usa las funciones que cambian cosas
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.mi_persona(),
  public.es_del_equipo(),
  public.crear_pedido(text, date, text, uuid),
  public.responder_pedido(uuid, boolean, text, numeric),
  public.cancelar_pedido(uuid),
  public.cambiar_compensacion(uuid, text, numeric),
  public.marcar_pagado(uuid),
  public.agregar_feriado(date, text),
  public.quitar_feriado(date)
to authenticated;

-- Que las funciones nuevas no queden abiertas por defecto
alter default privileges in schema public revoke execute on functions from public, anon;

-- ---------- Tiempo real (actualización en vivo entre celulares) ----------

do $$
declare
  v_tabla text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach v_tabla in array array['personas', 'config', 'feriados', 'pedidos', 'deudas', 'excepciones'] loop
      begin
        execute format('alter publication supabase_realtime add table public.%I', v_tabla);
      exception when duplicate_object then null;
      end;
    end loop;
  end if;
end $$;
