-- 0.9.2: Eclipse, calendario, tickets, intercambio sin repetidas, fondos y
-- foto de perfil. Cada línea «✓/✗» la imprime la propia prueba.
\set QUIET on
\pset format unaligned
\pset tuples_only on
create or replace function t_ok(que text, bien boolean) returns text language sql as $$ select case when bien then '✓ ' else '✗ FALLA ' end || que $$;
create or replace function t_err(q text) returns text language plpgsql as $$ begin execute q; return 'bien'; exception when others then return sqlerrm; end $$;
grant execute on function t_ok(text, boolean), t_err(text) to anon, authenticated;
\set A '''00000000-0000-0000-0000-0000000009a1'''
\set B '''00000000-0000-0000-0000-0000000009b1'''
\set PJ '''https://s4.anilist.co/file/anilistcdn/character/large/b1-x.png'''
insert into auth.users values (:A), (:B);
insert into perfiles (id, alias, privado, fondo) values (:A, 'a92', false, null), (:B, 'b92', false, null);
insert into cartas (usuario, media_id, pozo, rareza, media, numero, veces, brillante, eclipse) values
 (:A, 1, 'anime', 'sr', '{"id":1}', 1, 1, true, false), (:A, 2, 'anime', 'sr', '{"id":2}', 2, 1, false, true), (:A, 3, 'anime', 'sr', '{"id":3}', 3, 1, false, false),
 (:B, 5, 'anime', 'sr', '{"id":5}', 1, 2, false, false), (:B, 6, 'anime', 'sr', '{"id":6}', 2, 1, false, false);
set role authenticated; set request.jwt.claim.sub = :A;
\echo -- Intercambio sin repetidas
select t_ok('la Eclipse única no se cambia', t_err(format('select kiroku_propone(%L, 2, 5)', :B)) like '%Eclipse%');
select kiroku_propone(:B, 1, 5) as x \gset
select t_ok('la brillante única va brillante', (select da_brilla and not pide_brilla from intercambios where id = :'x'));
set request.jwt.claim.sub = :B; select kiroku_intercambia(:'x') is not null as nada \gset
reset role;
select t_ok('A ya no tiene la 1 y tiene la 5; B tiene la 1 brillante y una 5', not exists (select 1 from cartas where usuario = :A and media_id = 1)
  and exists (select 1 from cartas where usuario = :A and media_id = 5 and veces = 1 and not brillante)
  and exists (select 1 from cartas where usuario = :B and media_id = 1 and brillante) and (select veces from cartas where usuario = :B and media_id = 5) = 1);
\echo -- Calendario
set role authenticated; set request.jwt.claim.sub = :A;
select t_ok('fecha lejana, no', t_err('select kiroku_calendario(current_date - 5)') like '%fuera de plazo%');
select t_ok('día 1: un ticket', (kiroku_calendario(current_date - 1)->>'tickets')::int = 1);
select t_ok('el mismo día otra vez, no', t_err('select kiroku_calendario(current_date - 1)') like '%ya está recogido%');
reset role; update gacha set calendario = 6, cal_dia = current_date - 1 where usuario = :A; set role authenticated;
select kiroku_calendario(current_date) as r \gset
select t_ok('el séptimo: 5 tickets y 10 fragmentos', (:'r'::jsonb->>'tickets')::int = 5 and (:'r'::jsonb->>'fragmentos')::int = 10 and (:'r'::jsonb->'gacha'->>'cal_tickets')::int = 6);
select t_ok('a mano, no', t_err('update gacha set cal_tickets = 999') like '%permission denied%' or (select cal_tickets from gacha where usuario = :A) = 6);
reset role;
select t_ok('el techo cuenta el calendario', kiroku_techo_tickets(:A) >= 6 + 64);
\echo -- Fondos y foto
update perfiles set fondo = 'noche' where id = :B;
update public.perfiles set fondo = null where fondo is not null and fondo <> 'banner';   -- lo que hace la migración
select t_ok('al migrar, los fondos se van', (select fondo from perfiles where id = :B) is null);
update perfiles set emblema = :PJ where id = :A;
set role authenticated; set request.jwt.claim.sub = :A;
update perfiles set avatar_url = :PJ where id = :A;
select t_ok('la minifoto vale como foto', (select avatar_url from perfiles where id = :A) = :PJ);
update perfiles set avatar_url = 'https://s4.anilist.co/file/anilistcdn/character/large/otro.png' where id = :A;
select t_ok('otro personaje, no', (select avatar_url from perfiles where id = :A) is null);
\echo -- Eclipse en el enlace público
reset role; update perfiles set publico = true where id = :A; set role anon;
select t_ok('el enlace público dice si tiene Eclipse', (kiroku_publico('a92')->'perfil'->>'eclipse')::boolean);
reset role;
select t_ok('las internas, cerradas', has_function_privilege('authenticated', 'public.kiroku_cambia_saca(uuid, integer, boolean)', 'execute') = false);
