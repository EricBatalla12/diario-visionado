-- 0.9.10: evento de Navidad (adviento, set Invierno y marco Nieve). Lo lanza
-- pg.sh; cada línea «✓/✗» la imprime la prueba. La fecha se finge sustituyendo
-- kiroku_dia_madrid por una que lee t_hoy.
\set QUIET on
\pset format unaligned
\pset tuples_only on
create or replace function t_ok(que text, bien boolean) returns text language sql as $$ select case when coalesce(bien, false) then '✓ ' else '✗ FALLA ' end || que $$;
create or replace function t_err(q text) returns text language plpgsql as $$ begin execute q; return 'bien'; exception when others then return sqlerrm; end $$;
grant execute on function t_ok(text, boolean), t_err(text) to anon, authenticated;
create table if not exists t_hoy (dia date);
delete from t_hoy; insert into t_hoy values (date '2026-12-18');
grant select on t_hoy to authenticated;
-- El día fingido; con margen, el de al lado si cae a 15 minutos de medianoche (t_hoy no lo finge)
create or replace function public.kiroku_dia_madrid(margen interval default interval '0')
returns date language sql stable as $$ select dia from t_hoy $$;
create or replace function t_dia(d text) returns void language sql as $$ update t_hoy set dia = d::date $$;

\set A '''00000000-0000-4000-8000-00000000aa01'''
\set B '''00000000-0000-4000-8000-00000000aa02'''
insert into auth.users values (:A), (:B);
insert into perfiles (id, alias) values (:A, 'nav_a'), (:B, 'nav_b');
create or replace function t_abre(quien uuid, dia text, carta text default null) returns text language plpgsql as $$
declare r text;
begin
  perform set_config('request.jwt.claim.sub', quien::text, true);
  perform set_config('role', 'authenticated', true);
  begin
    r := kiroku_adviento(dia::date, carta::jsonb)::text;
  exception when others then r := sqlerrm;
  end;
  perform set_config('role', 'postgres', true);
  return r;
end $$;
\set C1 '''{"media_id": 5114, "pozo": "anime", "rareza": "ssr", "media": {"id": 5114, "title": {"romaji": "FMA"}}}'''
\set C2 '''{"media_id": 457, "pozo": "anime", "rareza": "ssr", "media": {"id": 457, "title": {"romaji": "Mushishi"}}}'''

\echo -- Antes y fuera del evento
select t_ok('el 18-12 no abre nada', t_abre(:A, '2026-12-20') like '%no está abierto%');
select t_dia('2026-12-20');
select t_ok('una casilla que no existe (19-12)', t_abre(:A, '2026-12-19') like '%no existe%');
select t_ok('ni el 7-1', t_abre(:A, '2027-01-07') like '%no existe%');

\echo -- Casillas normales
select t_ok('el 20, la del 20: 2 tickets', (t_abre(:A, '2026-12-20')::jsonb->>'tickets') = '2');
select t_ok('apunta el día y los tickets', (select adviento = '{2026-12-20}' and adviento_tickets = 2 from gacha where usuario = :A));
select t_ok('dos veces, no', t_abre(:A, '2026-12-20') like '%ya está abierta%');
select t_ok('la de mañana, no', t_abre(:A, '2026-12-21') like '%no es la de hoy%');
select t_dia('2026-12-22');
select t_ok('la de ayer, perdida', t_abre(:A, '2026-12-21') like '%no es la de hoy%');
select t_ok('la de hoy, sí', (t_abre(:A, '2026-12-22')::jsonb->>'tickets') = '2');
select t_ok('el techo de tickets los cuenta', kiroku_techo_tickets(:A) - kiroku_techo_tickets(:B) >= 4);
select t_ok('la del 25, aún no', t_abre(:A, '2026-12-25', :C1) like '%aún no%');

\echo -- La del 25: carta brillante
select t_dia('2026-12-25');
select t_ok('sin carta, no', t_abre(:A, '2026-12-25') like '%falta la carta%');
select t_ok('con una carta mal hecha, no', t_abre(:A, '2026-12-25', '{"media_id": "x", "pozo": "anime", "rareza": "ssr", "media": {}}') like '%falta la carta%');
select t_ok('ni con un pozo inventado', t_abre(:A, '2026-12-25', '{"media_id": 1, "pozo": "otro", "rareza": "ssr", "media": {}}') like '%falta la carta%');
select t_ok('sale brillante y nueva', (select (r->'carta'->>'brillante')::boolean and (r->'carta'->>'nueva')::boolean and r->>'tickets' = '0'
  from (select t_abre(:A, '2026-12-25', :C1)::jsonb as r) x));
select t_ok('queda en el álbum con su número', (select brillante and numero = 1 and veces = 1 from cartas where usuario = :A and media_id = 5114));
select t_ok('el 25, la normal no da tickets', (select adviento_tickets = 4 from gacha where usuario = :A));

\echo -- La del 6, abierta días después; y una que ya tienes brillante
select t_dia('2027-01-06');
insert into cartas (usuario, media_id, pozo, rareza, media, numero) values (:B, 457, 'anime', 'ssr', '{"id": 457}', 1);
select t_ok('B la del 25 el 6 de enero (se puede hasta el final)', (t_abre(:B, '2026-12-25', :C2)::jsonb->'carta'->>'nueva') = 'false');
select t_ok('la que tenía sin brillo, ahora brilla (+1 y un fragmento)', (select c.brillante and c.veces = 2 and g.fragmentos = 1 from cartas c join gacha g using (usuario) where c.usuario = :B and c.media_id = 457));
select t_ok('una que ya brilla, no', t_abre(:B, '2027-01-06', :C2) like '%ya la tienes brillante%');
select t_ok('la del 6, con otra carta', (t_abre(:B, '2027-01-06', :C1)::jsonb->'carta'->>'brillante') = 'true');
select t_ok('B lleva dos casillas', (select cardinality(adviento) = 2 from gacha where usuario = :B));

\echo -- Al acabar
select t_dia('2027-01-07');
select t_ok('el 7, la del 6 ya no', t_abre(:A, '2027-01-06', :C2) like '%no está abierto%');
select t_ok('lo conseguido se queda', (select cardinality(adviento) = 3 and adviento_tickets = 4 from gacha where usuario = :A));

\echo -- No se escribe a mano
set role authenticated; set request.jwt.claim.sub = :A;
select t_ok('no se cambian los días a mano', t_err($$update gacha set adviento_tickets = 100$$) like '%permission denied%');
reset role;
set role anon;
select t_ok('anon no puede llamarla', t_err($$select kiroku_adviento('2026-12-20'::date)$$) like '%permission denied%');
reset role;
select t_ok('el día de Madrid no se llama desde fuera', not has_function_privilege('authenticated', 'kiroku_dia_madrid(interval)', 'execute'));

\echo -- Set Invierno y marco Nieve
create or replace function t_cosm(quien uuid, marco text) returns text language plpgsql as $$
declare r text;
begin
  perform set_config('request.jwt.claim.sub', quien::text, true);
  perform set_config('role', 'authenticated', true);
  begin r := kiroku_cosmeticos(marco, null, null)::text; exception when others then r := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  return r;
end $$;
-- A tiene una brillante (la del 25), pero no el set
select t_ok('el marco Nieve pide el set, no basta una brillante', t_cosm(:A, 'nieve') like '%set Invierno%');
select t_ok('los demás marcos, con la brillante', t_cosm(:A, 'neon') not like '%pide%');
insert into cartas (usuario, media_id, pozo, rareza, media, numero)
  select :A, 900000 + g, 'anime', 'n', '{}', 10 + g from generate_series(1, 20) g;
set role authenticated; set request.jwt.claim.sub = :A;
select t_ok('el premio del set Invierno existe', (kiroku_premio('invierno')->'premios') ? 'invierno');
reset role;
select t_ok('pone el Nieve', t_cosm(:A, 'nieve') like '%"marco": "nieve"%');
select t_ok('con el set, el marco Nieve', (select marco = 'nieve' from perfiles where id = :A));
-- Quien no tiene ninguna brillante pero sí el set: el Nieve vale
update gacha set premios = premios || 'invierno'::text where usuario = :B;
update cartas set brillante = false where usuario = :B;
select t_ok('Nieve sin ninguna brillante, si tienes el set', t_cosm(:B, 'nieve') not like '%pide%');
select t_ok('…pero otro marco no', t_cosm(:B, 'oro') like '%1 carta brillante%');

delete from perfiles where id in (:A, :B);
delete from auth.users where id in (:A, :B);
drop table t_hoy cascade;
-- Deja la de verdad para las pruebas que vengan detrás
create or replace function public.kiroku_dia_madrid(margen interval default interval '0')
returns date language sql stable as $$ select ((now() + margen) at time zone 'Europe/Madrid')::date $$;
