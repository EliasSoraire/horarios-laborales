-- =====================================================================
-- Tus datos. Completá lo que está entre comillas y corrélo DESPUÉS de
-- 01_esquema.sql, en Supabase > SQL Editor. Lo podés volver a correr
-- cuando quieras cambiar algo: actualiza sin duplicar.
-- =====================================================================

-- 1) Las tres personas. El número es el lugar en la rueda:
--    Día 1: mañana 1, tarde 2, descansa 3
--    Día 2: mañana 3, tarde 1, descansa 2
--    Día 3: mañana 2, tarde 3, descansa 1
--    El mail tiene que ser EXACTAMENTE el de la cuenta que crees en
--    Supabase > Authentication > Users para cada uno.
insert into public.personas (id, nombre, email) values
  (1, 'Elias',     'mail-de-elias@ejemplo.com'),
  (2, 'Persona 2', 'mail-de-persona-2@ejemplo.com'),
  (3, 'Persona 3', 'mail-de-persona-3@ejemplo.com')
on conflict (id) do update set nombre = excluded.nombre, email = excluded.email;

-- 2) Fecha de inicio de la rueda, desde cuántos días seguidos avisar,
--    y el horario de cada turno (dejá null si todavía no lo sabés,
--    o poné algo como '6 a 14 h').
insert into public.config (id, fecha_inicio, aviso_dias_seguidos, hora_manana, hora_tarde)
values (true, '2027-01-01', 4, null, null)
on conflict (id) do update set
  fecha_inicio = excluded.fecha_inicio,
  aviso_dias_seguidos = excluded.aviso_dias_seguidos,
  hora_manana = excluded.hora_manana,
  hora_tarde = excluded.hora_tarde;

-- 3) Feriados nacionales 2027 (los trasladables ya movidos al lunes).
--    Revisalos con el calendario oficial; después se agregan y quitan
--    desde la pantalla Saldo.
insert into public.feriados (fecha, nombre) values
  ('2027-01-01', 'Año Nuevo'),
  ('2027-02-08', 'Carnaval'),
  ('2027-02-09', 'Carnaval'),
  ('2027-03-24', 'Día de la Memoria'),
  ('2027-03-26', 'Viernes Santo'),
  ('2027-04-02', 'Malvinas'),
  ('2027-05-01', 'Día del Trabajador'),
  ('2027-05-25', 'Revolución de Mayo'),
  ('2027-06-20', 'Paso a la Inmortalidad de Belgrano'),
  ('2027-06-21', 'Paso a la Inmortalidad de Güemes'),
  ('2027-07-09', 'Día de la Independencia'),
  ('2027-08-16', 'Paso a la Inmortalidad de San Martín'),
  ('2027-10-11', 'Día de la Diversidad Cultural'),
  ('2027-11-20', 'Día de la Soberanía Nacional'),
  ('2027-12-08', 'Inmaculada Concepción'),
  ('2027-12-25', 'Navidad')
on conflict (fecha) do update set nombre = excluded.nombre;
