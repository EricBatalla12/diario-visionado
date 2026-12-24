-- 1.0.3: el Gacha sorteado en la base (2027-01-04 y 2027-01-05). Lanzarla sola o la
-- última: al final cierra las funciones viejas.
--   pg.sh "2027-01-03-notas-y-cambios.sql 2027-01-04-gacha-servidor.sql" herramientas/pruebas/pg_gacha_servidor.sql
\set QUIET on
\pset format unaligned
\pset tuples_only on
create or replace function t_ok(que text, bien boolean) returns text language sql as $$ select case when coalesce(bien, false) then '✓ ' else '✗ FALLA ' end || que $$;
create table if not exists t_hoy (dia date); delete from t_hoy; insert into t_hoy values (date '2026-12-24');
create or replace function public.kiroku_dia_madrid(margen interval default interval '0') returns date language sql stable as $$ select dia from t_hoy $$;
-- Ejecuta una consulta de un valor como `quien` (null = sin cuenta) y devuelve el resultado o el error
create or replace function t_como(quien uuid, q text) returns text language plpgsql as $$
declare r text;
begin
  perform set_config('request.jwt.claim.sub', coalesce(quien::text, ''), true);
  perform set_config('role', case when quien is null then 'anon' else 'authenticated' end, true);
  begin execute q into r; exception when others then r := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  return r;
end $$;
\set A '''00000000-0000-4000-8000-00000000ca01'''
\set B '''00000000-0000-4000-8000-00000000ca02'''
\set C '''00000000-0000-4000-8000-00000000ca03'''
insert into auth.users values (:A), (:B), (:C);
insert into perfiles (id, alias) values (:A, 'jefa_g'), (:B, 'juega_g'), (:C, 'otro_g');
insert into admins (usuario) values (:A) on conflict do nothing;
-- `n` fichas inventadas desde el id `de`, con esa nota
create or replace function t_fichas(de integer, n integer, nota integer) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('id', i, 'averageScore', nota, 'title', jsonb_build_object('romaji', 'T' || i))) from generate_series(de, de + n - 1) i $$;

\echo -- Rellenar: solo el admin, y nadie lee las tablas
select t_ok('sin rellenar, «vacio»', t_como(:B, $$select kiroku_tira('anime', 1)$$) like '%kiroku_gacha_vacio%');
select t_ok('B no puede rellenar', t_como(:B, format($$select kiroku_pozo_guarda('anime', %L, true)$$, t_fichas(1, 3, 90))) like '%solo el admin%');
select t_ok('ni mirar cómo está', t_como(:B, $$select kiroku_pozo_estado()$$) like '%solo el admin%');
select t_ok('ni leer o tocar las tablas', t_como(:B, $$select count(*) from gacha_pozo$$) like '%permission denied%' and t_como(:B, $$insert into gacha_sets values ('leyendas', 1)$$) like '%permission denied%'
  and t_como(:B, $$update gacha_estado set completo = now()$$) like '%permission denied%');
select t_ok('sin cuenta, nada', t_como(null, $$select kiroku_tira('anime', 1)$$) like '%permission denied%' and t_como(null, $$select kiroku_sets(array['leyendas'])$$) like '%permission denied%');
select t_ok('A guarda 100 SSR', t_como(:A, format($$select kiroku_pozo_guarda('anime', %L, true)$$, t_fichas(1000, 100, 90))) = '100');
select t_ok('a medias no se da por bueno', t_como(:A, $$select kiroku_pozo_guarda('anime', '[]', true, null, true)$$) like '%a medias%');
select t_ok('y sigue «vacio»', t_como(:B, $$select kiroku_tira('anime', 1)$$) like '%kiroku_gacha_vacio%');
select t_como(:A, format($$select kiroku_pozo_guarda('anime', %L, true)$$, t_fichas(2000, 100, 80))), t_como(:A, format($$select kiroku_pozo_guarda('anime', %L, true)$$, t_fichas(3000, 100, 70))),
       t_como(:A, format($$select kiroku_pozo_guarda('anime', %L, true)$$, t_fichas(4000, 100, 50))), t_como(:A, format($$select kiroku_pozo_guarda('manga', %L, true)$$, t_fichas(5000, 60, 85))),
       t_como(:A, format($$select kiroku_pozo_guarda('manga', %L, true)$$, t_fichas(6000, 60, 84))), t_como(:A, format($$select kiroku_pozo_guarda('manga', %L, true)$$, t_fichas(7000, 60, 77))),
       t_como(:A, format($$select kiroku_pozo_guarda('manga', %L, true, null, true)$$, t_fichas(8000, 60, 69))) \gset basura_
select t_ok('la rareza la pone la nota (85, 78 y 70)', (select string_agg(distinct rareza, ',') = 'n,r,sr,ssr' from gacha_pozo) and (select rareza = 'ssr' from gacha_pozo where media_id = 5000) and (select rareza = 'sr' from gacha_pozo where media_id = 6000) and (select rareza = 'r' from gacha_pozo where media_id = 7000) and (select rareza = 'n' from gacha_pozo where media_id = 8000));
select t_ok('completo', (t_como(:A, $$select kiroku_pozo_estado()$$)::jsonb->>'completo') is not null and (t_como(:A, $$select kiroku_pozo_estado()$$)::jsonb->>'total')::integer = 640);

\echo -- Invocar
insert into gacha (usuario) values (:B) on conflict do nothing;
update gacha set extra_tickets = 90000 where usuario = :B;
select t_como(:B, $$select kiroku_tira('anime', 1)$$)::jsonb as r1 \gset
select t_ok('una carta del pozo, y gasta 1', (:'r1'::jsonb->'cartas'->0->>'media_id')::integer in (select media_id from gacha_pozo where pozo = 'anime') and (select gastados = 1 from gacha where usuario = :B));
select t_ok('no se puede decir qué carta ni qué rareza', t_como(:B, $$select kiroku_tira('anime', 1, 'leyendas-falso')$$) like '%no está esta semana%' and t_como(:B, $$select kiroku_tira('anime', 0)$$) like '%de 1 a 10%' and t_como(:B, $$select kiroku_tira('anime', 11)$$) like '%de 1 a 10%' and t_como(:B, $$select kiroku_tira('anime', null)$$) like '%de 1 a 10%' and t_como(:B, $$select kiroku_tira('otro', 1)$$) like '%pozo%');
-- 400 invocaciones ×10: tasas, piedad y la SR de cada ×10
create table t_tir (i integer, k integer, rareza text, media_id integer); grant all on t_tir to authenticated;
create or replace function t_diez(quien uuid, veces integer) returns void language plpgsql as $$
declare r jsonb;
begin
  for i in 1..veces loop
    r := t_como(quien, $q$select kiroku_tira('anime', 10)$q$)::jsonb;
    insert into t_tir select i, o, c->>'rareza', (c->>'media_id')::integer from jsonb_array_elements(r->'cartas') with ordinality x(c, o);
  end loop;
end $$;
select t_diez(:B, 400);
select t_ok('4000 cartas', (select count(*) = 4000 from t_tir));
select t_ok('cada ×10 trae una SR o más y no repite', (select bool_and(m and d = 10) from (select bool_or(rareza in ('sr', 'ssr')) as m, count(distinct media_id) as d from t_tir group by i) x));
select t_ok('nunca 30 seguidas sin SSR', (select max(n) <= 30 from (select count(*) as n from (select *, sum((rareza = 'ssr')::integer) over (order by i, k) as g from t_tir) y group by g) x));
select t_ok('tasas: SSR 4-7 %, SR 12-20 %, N 40-52 % — ' || (select string_agg(rareza || ' ' || round(n / 40.0, 1), ', ') from (select rareza, count(*) as n from t_tir group by 1 order by 2) x),
  (select count(*) filter (where rareza = 'ssr') between 160 and 280 and count(*) filter (where rareza = 'sr') between 480 and 800 and count(*) filter (where rareza = 'n') between 1600 and 2080 from t_tir));
update gacha set piedad_manga = 29 where usuario = :B;
select t_ok('a la 30.ª sin SSR, SSR, y la piedad a cero', (select r->'cartas'->0->>'rareza' = 'ssr' and (r->'gacha'->>'piedad_manga') = '0' from (select t_como(:B, $$select kiroku_tira('manga', 1)$$)::jsonb as r) x));
update gacha set extra_tickets = 0, gastados = kiroku_techo_tickets(:C) + 5 where usuario = :B;
select t_ok('sin tickets, no', t_como(:B, $$select kiroku_tira('anime', 1)$$) like '%no tienes tickets%');

\echo -- Los sets
select t_ok('dos por semana, y en Navidad Invierno', kiroku_sets_banner('anime', '2026-12-24') = kiroku_sets_banner('anime', '2026-12-21') and cardinality(kiroku_sets_banner('anime', '2026-12-24')) = 3 and 'invierno' = any (kiroku_sets_banner('anime', '2026-12-24'))
  and cardinality(kiroku_sets_banner('anime', '2027-01-07')) = 2 and kiroku_sets_banner('manga', '2024-01-01') = '{leyendas-m,manhwa}' and kiroku_sets_banner('anime', '2024-01-08') = '{temporada-winter-2024,noventa}');
select t_ok('un set con pocas cartas no se guarda', t_como(:A, format($$select kiroku_pozo_guarda('anime', %L, false, 'invierno')$$, t_fichas(9000, 4, 80))) like '%faltan cartas%');
select t_ok('de esta semana pero sin rellenar: «vacio»', t_como(:B, $$select kiroku_tira('anime', 1, 'invierno')$$) like '%vacio%');
select t_como(:A, format($$select kiroku_pozo_guarda('anime', %L, false, 'invierno')$$, t_fichas(9000, 12, 80))) \gset basura2_
update gacha set extra_tickets = 90000 where usuario = :B;
select t_ok('del set solo salen las suyas, sin repetir', (select count(distinct c->>'media_id') = 10 and bool_and((c->>'media_id')::integer between 9000 and 9011) from jsonb_array_elements(t_como(:B, $$select kiroku_tira('anime', 10, 'invierno')$$)::jsonb->'cartas') c));
select t_ok('y lo del set no sale en el pozo completo', not exists (select 1 from t_tir where media_id >= 9000) and (select not general from gacha_pozo where media_id = 9000));
select t_ok('la web lee los miembros, en orden', (t_como(:B, $$select kiroku_sets(array['invierno', 'nada'])$$)::jsonb->'invierno'->0->>'id') = '9000');
select t_ok('un set de otra semana, no', t_como(:B, $$select kiroku_tira('anime', 1, 'zzz')$$) like '%no está esta semana%');

\echo -- El Recuerdo
insert into entradas (usuario, titulo, tipo, estado, media_id, media, progreso) values (:C, 'Mío', 'anime', 'visto', 1005, '{"id": 1005, "type": "ANIME", "averageScore": 90}', 1),
  (:C, 'Trampa', 'anime', 'visto', 77, '{"id": 77, "type": "ANIME", "averageScore": 100}', 1);
select t_ok('el admin sabe cuál falta, sin decir de quién', (t_como(:A, $$select kiroku_pozo_estado()$$)::jsonb->'faltan') = '[77]');
select t_ok('sale lo tuyo que está en el pozo (y no lo inventado)', (t_como(:C, format($$select kiroku_tira('anime', 1, null, %L)$$, current_date))::jsonb->'cartas'->0->>'media_id') = '1005');
select t_ok('gratis y despierta', (select gastados = 0 from gacha where usuario = :C) and (select despierta is not null from cartas where usuario = :C and media_id = 1005));
select t_ok('una al día', t_como(:C, format($$select kiroku_tira('anime', 1, null, %L)$$, current_date)) like '%ya está hecha%');
update gacha set diaria = current_date - 1, racha = 6 where usuario = :C;
select t_ok('séptimo día y ya las tienes todas: del pozo, SR o más', (select r->'cartas'->0->>'rareza' in ('sr', 'ssr') and (r->'gacha'->>'racha') = '7' from (select t_como(:C, format($$select kiroku_tira('anime', 1, null, %L)$$, current_date))::jsonb as r) x));

\echo -- El adviento
select t_ok('una normal, igual que antes', (t_como(:C, $$select kiroku_adviento_abre('2026-12-24')$$)::jsonb->>'tickets') = '2');
select t_ok('la del 25, aún no', t_como(:C, $$select kiroku_adviento_abre('2026-12-25')$$) like '%aún no%');
update t_hoy set dia = '2026-12-25';
select t_ok('el 25, una brillante del pozo elegido', (select (r->'carta'->>'brillante')::boolean and (r->'carta'->>'media_id')::integer between 5000 and 8059 from (select t_como(:C, $$select kiroku_adviento_abre('2026-12-25', 'manga')$$)::jsonb as r) x));
select t_ok('una vez', t_como(:C, $$select kiroku_adviento_abre('2026-12-25', 'manga')$$) like '%ya está abierta%');

\echo -- Cerrar lo viejo (2027-01-05), dos veces
select t_ok('antes, la vieja aún vale (la web publicada)', t_como(:B, $$select kiroku_invoca('anime', '[{"media_id": 1, "rareza": "ssr", "media": {}}]')$$) like '{%');
\i /kiroku-supabase/migraciones/2027-01-05-gacha-cierra.sql
\i /kiroku-supabase/migraciones/2027-01-05-gacha-cierra.sql
select t_ok('después, no', t_como(:B, $$select kiroku_invoca('anime', '[{"media_id": 2, "rareza": "ssr", "media": {}}]')$$) like '%permission denied%' and t_como(:B, $$select kiroku_adviento('2026-12-25', '{}')$$) like '%permission denied%');
select t_ok('y las nuevas siguen', t_como(:B, $$select kiroku_tira('anime', 1)$$) like '{%' and (t_como(:B, $$select kiroku_adviento_abre('2026-12-25')$$)::jsonb->'carta'->>'brillante') = 'true');
delete from cartas where usuario = :B and media_id = 9011;
select t_ok('un set a medias no se cobra', t_como(:B, $$select kiroku_premio('invierno')$$) like '%te faltan cartas%');
insert into cartas (usuario, media_id, pozo, rareza, media, numero) select :B, i, 'anime', 'sr', '{}', 90000 + i from generate_series(9000, 9011) i on conflict do nothing;
select t_ok('entero, sí', (t_como(:B, $$select kiroku_premio('invierno')$$)::jsonb->'premios') ? 'invierno');
select t_ok('y sin el set en la base, «vacio»', t_como(:B, $$select kiroku_premio('ghibli')$$) like '%vacio%');
