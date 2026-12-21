-- 1.0 (M y Z): el regalo de la beta. Lo lanza pg.sh; cada línea «✓/✗» la imprime la prueba.
\set QUIET on
\pset format unaligned
\pset tuples_only on
create or replace function t_ok(que text, bien boolean) returns text language sql as $$ select case when coalesce(bien, false) then '✓ ' else '✗ FALLA ' end || que $$;
grant execute on function t_ok(text, boolean) to anon, authenticated;
create or replace function t_ob(quien uuid, q text) returns text language plpgsql as $$
declare r text;
begin
  perform set_config('request.jwt.claim.sub', coalesce(quien::text, ''), true);
  perform set_config('role', case when quien is null then 'anon' else 'authenticated' end, true);
  begin execute q into r; exception when others then r := 'ERROR ' || sqlstate || ' ' || sqlerrm; end;
  perform set_config('role', 'postgres', true);
  return r;
end $$;
create or replace function t_ob_cobra(quien uuid) returns jsonb language sql as $$ select t_ob(quien, 'select kiroku_obsequios()::text')::jsonb $$;

\set V '''00000000-0000-4000-8000-0000000cb001'''
\set U '''00000000-0000-4000-8000-0000000cb002'''
\set N '''00000000-0000-4000-8000-0000000cb003'''
\set G '''00000000-0000-4000-8000-0000000cb004'''
insert into auth.users values (:V), (:U), (:N), (:G);
-- V: de noviembre; U: el último minuto del 21-12 en Madrid; N: el 22-12 a las 00:00 en Madrid; G: ya tenía Gacha
insert into perfiles (id, alias, creado) values (:V, 'ob_v', '2026-11-21 10:00+01'), (:U, 'ob_u', '2026-12-21 23:59:30+01'),
  (:N, 'ob_n', '2026-12-22 00:00:00+01'), (:G, 'ob_g', '2026-12-01');
insert into gacha (usuario, extra_tickets) values (:G, 6);

select t_ok('beta: 10 tickets la primera vez', (t_ob_cobra(:V)) @> '{"tickets": 10, "fundador": true, "nuevos": [{"motivo": "beta", "tickets": 10}]}');
select t_ok('van a gacha.extra_tickets', (select extra_tickets from gacha where usuario = :V) = 10);
select t_ok('la segunda vez, nada', (t_ob_cobra(:V)) @> '{"tickets": 0, "fundador": true, "nuevos": []}');
select t_ok('y no suma más', (select extra_tickets from gacha where usuario = :V) = 10);
select t_ok('a las 23:59 del 21-12 (Madrid) aún es de la beta', (t_ob_cobra(:U)) @> '{"tickets": 10, "fundador": true}');
select t_ok('desde el 22-12 no: ni tickets ni Fundador', (t_ob_cobra(:N)) @> '{"tickets": 0, "fundador": false, "nuevos": []}');
select t_ok('ni fila de regalo', not exists (select 1 from obsequios where usuario = :N));
select (t_ob_cobra(:G))->>'tickets' as g_t \gset
select t_ok('con Gacha de antes, se suma a lo que había', :'g_t' = '10' and (select extra_tickets from gacha where usuario = :G) = 16);
-- Un regalo que apunta el admin (desde el SQL Editor) se cobra igual
insert into obsequios (usuario, motivo, tickets) values (:V, 'disculpa-1', 3);
select (t_ob_cobra(:V)) @> '{"tickets": 3, "nuevos": [{"motivo": "disculpa-1", "tickets": 3}]}' as v_ok \gset
select t_ok('otro regalo después: solo ese', :'v_ok' = 't' and (select extra_tickets from gacha where usuario = :V) = 13);
select t_ok('sin sesión: 42501', t_ob(null, 'select kiroku_obsequios()::text') like 'ERROR 42501%');
select t_ok('nadie lee la tabla', t_ob(:V, 'select count(*)::text from obsequios') like 'ERROR 42501%');
select t_ok('ni la escribe', t_ob(:V, format('insert into obsequios (usuario, motivo, tickets) values (%L, %L, 100)', :V, 'trampa')) like 'ERROR 42501%');
select t_ok('el techo cuenta 65 logros (68 desde 2027-01-02-logros-nuevos)', position('+ 65 +' in pg_get_functiondef('public.kiroku_techo_tickets(uuid)'::regprocedure)) > 0 or position('+ 68 +' in pg_get_functiondef('public.kiroku_techo_tickets(uuid)'::regprocedure)) > 0);
select t_ok('y los tickets del regalo', kiroku_techo_tickets(:V) >= 13 + 65);
select t_ok('con la migración de los logros nuevos, 68', not exists (select 1 from pg_proc where proname = 'kiroku_techo_tickets' and prosrc like '%+ 68 +%') or kiroku_techo_tickets(:V) >= 13 + 68);
-- Borrar la cuenta se lleva sus regalos
delete from auth.users where id = :U; delete from perfiles where id = :U;
select t_ok('borrar la cuenta borra sus regalos', not exists (select 1 from obsequios where usuario = :U));
