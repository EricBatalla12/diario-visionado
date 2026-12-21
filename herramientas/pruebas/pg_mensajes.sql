-- 1.0 (O): mensajes entre amigos. Escribir (solo amigos, sin bloqueo, sin
-- baneados, largo, prisa y tope del día), leer (solo los dos, marca leído, de 50
-- en 50), conversaciones y sin leer, borrar lo tuyo, dejar de ser amigos
-- (se lee, no se escribe), bloquear (borra), reportar y moderar, y borrar la
-- cuenta. Lo lanza pg.sh.
\set QUIET on
\pset format unaligned
\pset tuples_only on
create or replace function t_ok(que text, bien boolean) returns text language sql as $$ select case when coalesce(bien, false) then '✓ ' else '✗ FALLA ' end || que $$;
grant execute on function t_ok(text, boolean) to anon, authenticated;

\set A '''00000000-0000-4000-8000-00000000e101'''
\set B '''00000000-0000-4000-8000-00000000e102'''
\set C '''00000000-0000-4000-8000-00000000e103'''
\set D '''00000000-0000-4000-8000-00000000e104'''
\set M '''00000000-0000-4000-8000-00000000e109'''
insert into auth.users values (:A), (:B), (:C), (:D), (:M);
insert into perfiles (id, alias) values (:A, 'msj_a'), (:B, 'msj_b'), (:C, 'msj_c'), (:D, 'msj_d'), (:M, 'msj_admin');
insert into admins (usuario) values (:M);
-- A es amigo de B, de D y del admin; C no es amigo de nadie
insert into amistades (de, para, aceptada) values (:A, :B, now()), (:A, :D, now()), (:M, :A, now());

create or replace function t_como(quien uuid, q text) returns jsonb language plpgsql as $$
declare r jsonb;
begin
  perform set_config('request.jwt.claim.sub', coalesce(quien::text, ''), true);
  perform set_config('role', case when quien is null then 'anon' else 'authenticated' end, true);
  begin execute q into r; exception when others then r := to_jsonb(sqlerrm); end;
  perform set_config('role', 'postgres', true);
  return r;
end $$;
create or replace function t_esc(quien uuid, para uuid, t text) returns jsonb language sql as $$
  select t_como(quien, format('select kiroku_escribe(%L, %L)', para, t)) $$;
create or replace function t_lee(quien uuid, con uuid, antes timestamptz default null) returns jsonb language sql as $$
  select t_como(quien, format('select kiroku_mensajes(%L, %L)', con, antes)) $$;
create or replace function t_conv(quien uuid) returns jsonb language sql as $$
  select t_como(quien, 'select kiroku_conversaciones()') $$;
create or replace function t_sin(quien uuid) returns integer language sql as $$
  select (t_como(quien, 'select to_jsonb(kiroku_sin_leer())'))::text::integer $$;

\echo -- Escribir
select t_ok('A escribe a B', t_esc(:A, :B, '  ¿Has visto el final de Frieren?  ')->>'texto' = '¿Has visto el final de Frieren?');
select t_ok('B contesta', t_esc(:B, :A, 'Sí, qué pasada')->>'de_mi' = 'true');
select t_ok('a quien no es amigo, no', t_esc(:A, :C, 'hola')::text like '%kiroku_chat_amigos%');
select t_ok('C a A tampoco', t_esc(:C, :A, 'hola')::text like '%kiroku_chat_amigos%');
select t_ok('vacío, no', t_esc(:A, :B, '   ')::text like '%kiroku_chat_texto%');
select t_ok('más de 1000, no', t_esc(:A, :B, repeat('a', 1001))::text like '%kiroku_chat_texto%');
select t_ok('1000 justos, sí', t_esc(:A, :B, repeat('a', 1000))->>'id' is not null);
select t_ok('a uno mismo, no', t_esc(:A, :A, 'yo')::text like '%kiroku_chat_quien%');
select t_ok('a alguien que no existe, no', t_esc(:A, '00000000-0000-4000-8000-0000000000ff', 'hola')::text like '%kiroku_chat_quien%');
select t_ok('sin sesión, no', t_esc(null, :B, 'hola')::text like '%permission denied%');
select t_ok('la tabla no se lee directamente', t_como(:A, 'select to_jsonb(count(*)) from mensajes')::text like '%permission denied%');
select t_ok('ni se escribe directamente', t_como(:A, format('insert into mensajes (de, para, texto) values (%L, %L, %L) returning to_jsonb(id)', :A, :B, 'x'))::text like '%permission denied%');
select t_ok('ni los reportes', t_como(:A, 'select to_jsonb(count(*)) from reportes_msj')::text like '%permission denied%');

\echo -- Leer
select t_ok('B tiene 2 sin leer', t_sin(:B) = 2);
select t_ok('A tiene 1 sin leer', t_sin(:A) = 1);
select t_ok('las conversaciones de B: una, con A, 2 sin leer, puede escribir',
  jsonb_array_length(t_conv(:B)) = 1 and t_conv(:B)->0->'otro'->>'alias' = 'msj_a'
  and (t_conv(:B)->0->>'sin_leer')::int = 2 and (t_conv(:B)->0->>'puedes')::boolean);
select t_ok('el último es el de 1000 (recortado a 140) y no es de B',
  char_length(t_conv(:B)->0->'ultimo'->>'texto') = 140 and not (t_conv(:B)->0->'ultimo'->>'de_mi')::boolean);
select t_lee(:B, :A) as "LB" \gset
select t_ok('B lee la conversación: 3, del más viejo al más nuevo', jsonb_array_length((:'LB')::jsonb->'mensajes') = 3
  and (:'LB')::jsonb->'mensajes'->0->>'texto' = '¿Has visto el final de Frieren?' and (:'LB')::jsonb->'mensajes'->1->>'de_mi' = 'true'
  and (:'LB')::jsonb->'otro'->>'alias' = 'msj_a' and ((:'LB')::jsonb->>'puedes')::boolean and not ((:'LB')::jsonb->>'mas')::boolean);
select t_ok('al leerla, B ya no tiene sin leer', t_sin(:B) = 0);
select t_ok('y A ve sus mensajes como leídos', (select count(*) from mensajes where de = :A and leido is not null) = 2);
select t_ok('A sigue con 1 sin leer (no ha abierto)', t_sin(:A) = 1);
select t_ok('C no puede leer la conversación de A y B', jsonb_array_length(t_lee(:C, :A)->'mensajes') = 0 and t_conv(:C) = '[]'::jsonb);
select t_ok('sin sesión, no', t_lee(null, :A)::text like '%permission denied%');
-- De 50 en 50
insert into mensajes (de, para, texto, creado) select :A, :D, 'm' || g, now() - make_interval(hours => 100 - g) from generate_series(1, 60) g;
select t_lee(:D, :A) as "LD" \gset
select t_ok('D ve los últimos 50 y que hay más', jsonb_array_length((:'LD')::jsonb->'mensajes') = 50
  and ((:'LD')::jsonb->>'mas')::boolean and (:'LD')::jsonb->'mensajes'->49->>'texto' = 'm60' and (:'LD')::jsonb->'mensajes'->0->>'texto' = 'm11');
select t_ok('y los 10 de antes', jsonb_array_length(t_lee(:D, :A, ((:'LD')::jsonb->'mensajes'->0->>'creado')::timestamptz)->'mensajes') = 10
  and not (t_lee(:D, :A, ((:'LD')::jsonb->'mensajes'->0->>'creado')::timestamptz)->>'mas')::boolean);
select t_ok('A tiene dos conversaciones, la más reciente primero', jsonb_array_length(t_conv(:A)) = 2 and t_conv(:A)->0->'otro'->>'alias' = 'msj_b');

\echo -- Prisa y tope
delete from mensajes where de = :D;
select t_ok('20 seguidos, sí', (select bool_and(t_esc(:D, :A, 'p' || g)->>'id' is not null) from generate_series(1, 20) g));
select t_ok('el 21 en el mismo minuto, no', t_esc(:D, :A, 'uno más')::text like '%kiroku_chat_prisa%');
update mensajes set creado = now() - interval '2 minutes' where de = :D;
insert into mensajes (de, para, texto, creado) select :D, :A, 'q' || g, now() - interval '2 minutes' from generate_series(1, 280) g;
select t_ok('con 300 en el día, no', t_esc(:D, :A, 'otro')::text like '%kiroku_chat_tope%');
update mensajes set creado = now() - interval '25 hours' where de = :D;
select t_ok('al día siguiente, sí', t_esc(:D, :A, 'buenos días')->>'id' is not null);

\echo -- Borrar lo tuyo
select (t_esc(:A, :B, 'me he equivocado'))->>'id' as "MA" \gset
select t_ok('B no puede borrar el de A', t_como(:B, format('select to_jsonb(kiroku_mensaje_borra(%L))', :'MA'))::text like '%kiroku_chat_falta%');
select t_como(:A, format('select to_jsonb(kiroku_mensaje_borra(%L))', :'MA')) #>> '{}' as "R" \gset
select t_ok('A borra el suyo', :'R' = 'borrado' and not exists (select 1 from mensajes where id = :'MA'));

\echo -- Baneo
update perfiles set baneado_hasta = now() + interval '1 day' where id = :B;
select t_ok('B baneado no escribe', t_esc(:B, :A, 'hola')::text like '%kiroku_baneado%');
select t_ok('a B baneado no se le escribe', t_esc(:A, :B, 'hola')::text like '%kiroku_chat_baneado%');
select t_ok('pero A sigue leyendo, sin poder escribir', jsonb_array_length(t_lee(:A, :B)->'mensajes') >= 3
  and not (t_lee(:A, :B)->>'puedes')::boolean and t_lee(:A, :B)->>'motivo' = 'otro_baneado');
update perfiles set baneado_hasta = null where id = :B;

\echo -- Dejar de ser amigos
delete from amistades where (de = :A and para = :B);
select t_ok('ya no se escribe', t_esc(:A, :B, 'hola')::text like '%kiroku_chat_amigos%');
select t_ok('se sigue leyendo, con motivo amigos', jsonb_array_length(t_lee(:B, :A)->'mensajes') >= 3 and t_lee(:B, :A)->>'motivo' = 'amigos'
  and not (t_conv(:B)->0->>'puedes')::boolean);
insert into amistades (de, para, aceptada) values (:B, :A, now());

\echo -- Reportar y moderar
select (t_esc(:A, :B, 'eres un pesado'))->>'id' as "MR" \gset
select t_ok('A no reporta el suyo', t_como(:A, format('select to_jsonb(kiroku_reporta_mensaje(%L))', :'MR'))::text like '%kiroku_chat_falta%');
select t_ok('C no reporta uno que no es suyo', t_como(:C, format('select to_jsonb(kiroku_reporta_mensaje(%L))', :'MR'))::text like '%kiroku_chat_falta%');
select t_ok('B lo reporta', t_como(:B, format('select to_jsonb(kiroku_reporta_mensaje(%L))', :'MR')) #>> '{}' = 'hecho');
select t_ok('dos veces, una', t_como(:B, format('select to_jsonb(kiroku_reporta_mensaje(%L))', :'MR')) #>> '{}' = 'ya' and (select count(*) from reportes_msj) = 1);
select t_ok('quien no es admin no ve los reportes', t_como(:B, 'select kiroku_reportes_mensajes()')::text like '%kiroku_admin%');
select t_ok('el admin lo ve, con el texto, el autor y quién', jsonb_array_length(t_como(:M, 'select kiroku_reportes_mensajes()')) = 1
  and t_como(:M, 'select kiroku_reportes_mensajes()')->0->>'texto' = 'eres un pesado'
  and t_como(:M, 'select kiroku_reportes_mensajes()')->0->'autor'->>'alias' = 'msj_a'
  and t_como(:M, 'select kiroku_reportes_mensajes()')->0->'reporta'->>'alias' = 'msj_b');
select t_ok('el número de reportes abiertos lo cuenta', (t_como(:M, 'select to_jsonb(kiroku_reportes_abiertos())'))::text::int = 1);
select t_como(:M, 'select kiroku_reportes_mensajes()')->0->>'id' as "RP" \gset
select t_como(:M, format('select to_jsonb(kiroku_modera_mensaje(%L, %L, %L))', :'RP', 'avisa', 'Sin faltar')) #>> '{}' as "R" \gset
select t_ok('el admin avisa: se borra el mensaje y a A le llega el aviso', :'R' = 'hecho'
  and not exists (select 1 from mensajes where id = :'MR') and (select count(*) from reportes_msj) = 0
  and exists (select 1 from avisos where para = :A and tipo = 'mensaje' and texto = 'Sin faltar'));
select (t_esc(:A, :B, 'otra vez'))->>'id' as "MR2" \gset
select t_ok('B reporta otro', t_como(:B, format('select to_jsonb(kiroku_reporta_mensaje(%L))', :'MR2')) #>> '{}' = 'hecho');
select t_como(:M, 'select kiroku_reportes_mensajes()')->0->>'id' as "RP2" \gset
select t_como(:M, format('select to_jsonb(kiroku_modera_mensaje(%L, %L, %L, %s))', :'RP2', 'banea', 'Basta', 7)) #>> '{}' as "R" \gset
select t_ok('el admin banea 7 días', :'R' = 'hecho'
  and (select baneado_hasta > now() + interval '6 days' from perfiles where id = :A)
  and exists (select 1 from avisos where para = :A and tipo = 'mensaje_baneo'));
select t_ok('A baneado ya no escribe', t_esc(:A, :D, 'hola')::text like '%kiroku_baneado%');
update perfiles set baneado_hasta = null where id = :A;
select (t_esc(:A, :B, 'tercero'))->>'id' as "MR3" \gset
select t_ok('B reporta el tercero', t_como(:B, format('select to_jsonb(kiroku_reporta_mensaje(%L))', :'MR3')) #>> '{}' = 'hecho');
select t_como(:M, 'select kiroku_reportes_mensajes()')->0->>'id' as "RP3" \gset
select t_como(:M, format('select to_jsonb(kiroku_modera_mensaje(%L, %L))', :'RP3', 'descarta')) #>> '{}' as "R" \gset
select t_ok('descartar deja el mensaje', :'R' = 'hecho'
  and exists (select 1 from mensajes where id = :'MR3') and (select count(*) from reportes_msj) = 0);
select t_ok('quien no es admin no modera', t_como(:B, format('select to_jsonb(kiroku_modera_mensaje(%L, %L))', :'RP3', 'borra'))::text like '%kiroku_admin%');

\echo -- Bloquear
select t_ok('A y B tienen mensajes', exists (select 1 from mensajes where (de = :A and para = :B) or (de = :B and para = :A)));
select t_ok('B bloquea a A', t_como(:B, format('select to_jsonb(kiroku_bloquea(%L))', :A)) #>> '{}' = 'bloqueado');
select t_ok('la conversación se borra', not exists (select 1 from mensajes where (de = :A and para = :B) or (de = :B and para = :A)));
select t_ok('A no puede escribir a B (como si no existiera)', t_esc(:A, :B, 'hola')::text like '%kiroku_chat_quien%');
select t_ok('ni leer', t_lee(:A, :B)::text like '%kiroku_chat_quien%');
select t_ok('A no tiene ya a B en las conversaciones', not exists (select 1 from jsonb_array_elements(t_conv(:A)) x where x->'otro'->>'alias' = 'msj_b'));

\echo -- Borrar la cuenta
select t_ok('D tiene mensajes con A', exists (select 1 from mensajes where de = :D or para = :D));
delete from auth.users where id = :D;
select t_ok('al borrar la cuenta de D, se van sus mensajes', not exists (select 1 from mensajes where de = :D or para = :D));

-- Limpieza (las pruebas de después cuentan bloqueos y avisos de toda la base)
delete from auth.users where id in (:A, :B, :C, :M);
