-- 1.0 (AB y AC): anime de la temporada y aniversario de la cuenta. Lo lanza pg.sh;
-- cada línea «✓/✗» la imprime la prueba. La fecha se finge sustituyendo
-- kiroku_dia_madrid por una que lee t_tp_hoy (como pg_navidad).
\set QUIET on
\pset format unaligned
\pset tuples_only on
create or replace function t_ok(que text, bien boolean) returns text language sql as $$ select case when coalesce(bien, false) then '✓ ' else '✗ FALLA ' end || que $$;
grant execute on function t_ok(text, boolean) to anon, authenticated;
create table if not exists t_tp_hoy (dia date);
delete from t_tp_hoy; insert into t_tp_hoy values (date '2026-12-17');
grant select on t_tp_hoy to authenticated, anon;
create or replace function public.kiroku_dia_madrid(margen interval default interval '0')
returns date language sql stable as $$ select dia from t_tp_hoy $$;
create or replace function t_tp_dia(d text) returns void language sql as $$ update t_tp_hoy set dia = d::date $$;
create or replace function t_tp(quien uuid, q text) returns text language plpgsql as $$
declare r text;
begin
  perform set_config('request.jwt.claim.sub', coalesce(quien::text, ''), true);
  perform set_config('role', case when quien is null then 'anon' else 'authenticated' end, true);
  begin execute q into r; exception when others then r := 'ERROR ' || sqlstate || ' ' || sqlerrm; end;
  perform set_config('role', 'postgres', true);
  return r;
end $$;
create or replace function t_tp_vota(quien uuid, t text, m integer) returns text language sql as $$ select t_tp(quien, format('select kiroku_vota(%L, %s)::text', t, m)) $$;
create or replace function t_tp_vc(quien uuid, t text default null) returns jsonb language sql as $$ select t_tp(quien, format('select kiroku_votacion(%L)::text', t))::jsonb $$;

\set A '''00000000-0000-4000-8000-0000000ab001'''
\set B '''00000000-0000-4000-8000-0000000ab002'''
\set C '''00000000-0000-4000-8000-0000000ab003'''
\set D '''00000000-0000-4000-8000-0000000ab004'''
\set N '''00000000-0000-4000-8000-0000000ab005'''
insert into auth.users values (:A), (:B), (:C), (:D), (:N);
insert into perfiles (id, alias, creado) values (:A, 'tp_a', '2025-12-10 12:00+01'), (:B, 'tp_b', '2026-11-01'), (:C, 'tp_c', '2026-11-01'),
  (:D, 'tp_d', '2026-11-01'), (:N, 'tp_n', '2026-12-19 10:00+01');
-- 10, 11 y 12 son del otoño de 2026; 20, del verano; 30, un manga del otoño
insert into entradas (usuario, media_id, titulo, tipo, estado, media) values
  (:A, 10, 'Mi Diez', 'anime', 'visto', '{"season":"FALL","seasonYear":2026,"title":{"romaji":"Diez"},"coverImage":{"large":"https://s4.anilist.co/x/10.jpg"}}'),
  (:A, 11, 'Once', 'anime', 'viendo', '{"season":"FALL","seasonYear":2026,"title":{"romaji":"Once"}}'),
  (:A, 12, 'Doce', 'anime', 'pendiente', '{"season":"FALL","seasonYear":2026,"title":{"romaji":"Doce"}}'),
  (:A, 20, 'Veinte', 'anime', 'visto', '{"season":"SUMMER","seasonYear":2026}'),
  (:A, 30, 'Treinta', 'manga', 'visto', '{"season":"FALL","seasonYear":2026}'),
  (:B, 10, 'Diez', 'anime', 'revisto', '{"season":"FALL","seasonYear":2026,"title":{"romaji":"Diez"}}'),
  (:C, 11, 'Once', 'anime', 'visto', '{"season":"FALL","seasonYear":2026,"title":{"romaji":"Once"}}'),
  (:D, 11, 'Once', 'anime', 'visto', '{"season":"FALL","seasonYear":2026,"title":{"romaji":"Once"}}'),
  (:N, 10, 'Diez', 'anime', 'visto', '{"season":"FALL","seasonYear":2026}');

\echo -- Temporadas
select t_ok('el 20-12 es otoño de 2026', kiroku_temporada_de(date '2026-12-20') = 'FALL-2026');
select t_ok('el 1-1 es invierno', kiroku_temporada_de(date '2027-01-01') = 'WINTER-2027');
select t_ok('el 30-6 es primavera', kiroku_temporada_de(date '2027-06-30') = 'SPRING-2027');
select t_ok('el invierno de 2028 acaba el 31-3', kiroku_temporada_fin('WINTER-2028') = date '2028-03-31');
select t_ok('el verano acaba el 30-9', kiroku_temporada_fin('SUMMER-2027') = date '2027-09-30');
select t_ok('lo que no es una temporada, null', kiroku_temporada_fin('OTOÑO-2026') is null and kiroku_temporada_fin('FALL-26') is null);

\echo -- Antes de abrirse
select t_ok('el 17-12 está «próxima» y abre el 18', (t_tp_vc(:A)->>'estado') = 'proxima' and (t_tp_vc(:A)->>'abre') = '2026-12-18' and (t_tp_vc(:A)->>'cierra') = '2026-12-31');
select t_ok('…y no se puede votar', t_tp_vota(:A, 'FALL-2026', 10) like '%no está abierta%');
select t_ok('sin sesión no se ve', t_tp(null, 'select kiroku_votacion()::text') like 'ERROR 42501%');
select t_ok('sin sesión no se vota', t_tp_vota(null, 'FALL-2026', 10) like 'ERROR 42501%');

\echo -- Abierta
select t_tp_dia('2026-12-18');
select t_ok('el 18-12, abierta', (t_tp_vc(:A)->>'estado') = 'abierta' and (t_tp_vc(:A)->'puedes')::boolean);
select kiroku_techo_tickets(:A::uuid) as techo0 \gset
select t_ok('votar algo en Visto: un ticket', (t_tp_vota(:A, 'FALL-2026', 10)::jsonb->>'ticket') = 'true');
select t_ok('…apunta el voto, con su ficha', (select media_id = 10 and ficha->'title'->>'romaji' = 'Diez' and ficha ? 'coverImage' from votos_temporada where usuario = :A));
select t_ok('…y el ticket', (select extra_tickets = 1 from gacha where usuario = :A));
select t_ok('…cuenta en el techo de tickets', kiroku_techo_tickets(:A::uuid) = :techo0 + 1);
select t_ok('cambiarlo a algo en Viendo: sin otro ticket', (t_tp_vota(:A, 'FALL-2026', 11)::jsonb->>'ticket') = 'false' and (select extra_tickets = 1 from gacha where usuario = :A));
select t_ok('…un voto por persona', (select count(*) = 1 and min(media_id) = 11 from votos_temporada where usuario = :A));
select t_ok('…«mio» dice el tuyo', (t_tp_vc(:A)->>'mio') = '11');
select t_ok('algo en Pendiente, no', t_tp_vota(:A, 'FALL-2026', 12) like '%no es de esta temporada%');
select t_ok('algo de otra temporada, no', t_tp_vota(:A, 'FALL-2026', 20) like '%no es de esta temporada%');
select t_ok('un manga, no', t_tp_vota(:A, 'FALL-2026', 30) like '%no es de esta temporada%');
select t_ok('algo que no tienes, no', t_tp_vota(:A, 'FALL-2026', 999) like '%no es de esta temporada%');
select t_ok('otra temporada que no está abierta, no', t_tp_vota(:A, 'SUMMER-2026', 20) like '%no está abierta%');
select t_ok('una temporada inventada, no', t_tp_vota(:A, 'OTOÑO', 10) like '%no está abierta%');
select t_ok('una cuenta de después de abrirse, no', t_tp_vota(:N, 'FALL-2026', 10) like '%después de abrirse%' and not (t_tp_vc(:N)->'puedes')::boolean);
select t_ok('mientras está abierta, no hay podio', (t_tp_vc(:A)->'podio') = 'null'::jsonb and (t_tp_vc(:A)->>'total') = '1');
update perfiles set baneado_hasta = now() + interval '1 day' where id = :D;
select t_ok('un baneado no vota', t_tp_vota(:D, 'FALL-2026', 11) like '%baneado%' and not (t_tp_vc(:D)->'puedes')::boolean);
update perfiles set baneado_hasta = null where id = :D;
select t_ok('la tabla no se lee ni se escribe a mano', t_tp(:A, 'select count(*)::text from votos_temporada') like 'ERROR 42501%'
  and t_tp(:A, format('insert into votos_temporada (temporada, usuario, media_id) values (%L, %L, 10)', 'FALL-2026', :A)) like 'ERROR 42501%');
select t_ok('…ni el ticket', t_tp(:A, 'update gacha set extra_tickets = 99') like 'ERROR%');
select t_ok('el último día, aún abierta', (select t_tp_dia('2026-12-31')) is null and (t_tp_vc(:B)->>'estado') = 'abierta');
select t_ok('B vota el 10', (t_tp_vota(:B, 'FALL-2026', 10)::jsonb->>'ticket') = 'true');

\echo -- Cerrada con 2 votos: sin ganador
select t_tp_dia('2027-01-01');
select t_ok('el 1-1, la de otoño cerrada', (t_tp_vc(:A, 'FALL-2026')->>'estado') = 'cerrada' and t_tp_vota(:C, 'FALL-2026', 11) like '%no está abierta%');
select t_ok('…con 2 votos no hay podio', (t_tp_vc(:A, 'FALL-2026')->'podio') = 'null'::jsonb and (t_tp_vc(:A, 'FALL-2026')->>'total') = '2');
select t_ok('…ni sale en las de antes', t_tp(:A, 'select count(*)::text from kiroku_votaciones()') = '0');
select t_ok('sin temporada, la de ahora: invierno, próxima', (t_tp_vc(:A)->>'temporada') = 'WINTER-2027' and (t_tp_vc(:A)->>'estado') = 'proxima');

\echo -- Cerrada con 4: ganador, podio y empate
select t_tp_dia('2026-12-30');
select t_ok('C y D votan el 11', (t_tp_vota(:C, 'FALL-2026', 11)::jsonb->>'ticket') = 'true' and (t_tp_vota(:D, 'FALL-2026', 11)::jsonb->>'ticket') = 'true');
select t_tp_dia('2027-01-02');
select t_ok('podio: el 11 con 3 votos, primero', (t_tp_vc(:B, 'FALL-2026')->'podio'->0->>'media_id') = '11' and (t_tp_vc(:B, 'FALL-2026')->'podio'->0->>'votos') = '3'
  and (t_tp_vc(:B, 'FALL-2026')->'podio'->0->>'puesto') = '1');
select t_ok('…el 10, segundo con 1', (t_tp_vc(:B, 'FALL-2026')->'podio'->1->>'media_id') = '10' and (t_tp_vc(:B, 'FALL-2026')->'podio'->1->>'puesto') = '2');
select t_ok('…con la ficha (título)', (t_tp_vc(:B, 'FALL-2026')->'podio'->0->'ficha'->'title'->>'romaji') = 'Once');
select t_ok('…no dice quién votó qué', position('ab00' in (t_tp_vc(:B, 'FALL-2026')->'podio')::text) = 0);
select t_ok('en las de antes: otoño, el 11, de 4', t_tp(:A, 'select string_agg(temporada || '':'' || media_id || '':'' || votos || ''/'' || total, '','') from kiroku_votaciones()') = 'FALL-2026:11:3/4');
select t_ok('las de antes, sin sesión no', t_tp(null, 'select count(*)::text from kiroku_votaciones()') like 'ERROR 42501%');

\echo -- Aniversario
select t_tp_dia('2026-12-09');
select t_ok('antes del año: 0, sin tickets', (t_tp(:A, 'select kiroku_aniversario()::text')::jsonb) = '{"anios":0,"nuevo":false,"tickets":0}'::jsonb);
select t_tp_dia('2026-12-10');
select extra_tickets as ext0 from gacha where usuario = :A \gset
select t_ok('el día que cumple un año: 5 tickets', (t_tp(:A, 'select kiroku_aniversario()::text')::jsonb) = '{"anios":1,"nuevo":true,"tickets":5}'::jsonb);
select t_ok('…apuntados', (select extra_tickets = :ext0 + 5 from gacha where usuario = :A));
select t_ok('…una sola vez', (t_tp(:A, 'select kiroku_aniversario()::text')::jsonb) = '{"anios":1,"nuevo":false,"tickets":0}'::jsonb and (select extra_tickets = :ext0 + 5 from gacha where usuario = :A));
select t_ok('una cuenta nueva no cumple nada', (t_tp(:B, 'select kiroku_aniversario()::text')::jsonb->>'anios') = '0');
delete from aniversarios where usuario = :A;
select t_tp_dia('2027-01-09');
select t_ok('a los 30 días aún vale', (t_tp(:A, 'select kiroku_aniversario()::text')::jsonb->>'nuevo') = 'true');
delete from aniversarios where usuario = :A;
select t_tp_dia('2027-01-10');
select t_ok('a los 31, ya no', (t_tp(:A, 'select kiroku_aniversario()::text')::jsonb->>'nuevo') = 'false');
select t_tp_dia('2027-12-10');
select t_ok('a los dos años, el segundo', (t_tp(:A, 'select kiroku_aniversario()::text')::jsonb) = '{"anios":2,"nuevo":true,"tickets":5}'::jsonb);
select t_ok('sin sesión no', t_tp(null, 'select kiroku_aniversario()::text') like 'ERROR 42501%');
select t_ok('la tabla no se lee', t_tp(:A, 'select count(*)::text from aniversarios') like 'ERROR 42501%');
select t_ok('las funciones de fechas no se llaman desde fuera', not has_function_privilege('authenticated', 'kiroku_temporada_fin(text)', 'execute')
  and not has_function_privilege('authenticated', 'kiroku_temporada_de(date)', 'execute'));

\echo -- Borrar la cuenta
delete from perfiles where id = :A;
select t_ok('se van sus votos y sus aniversarios', not exists (select 1 from votos_temporada where usuario = :A) and not exists (select 1 from aniversarios where usuario = :A));

delete from perfiles where id in (:A, :B, :C, :D, :N); delete from auth.users where id in (:A, :B, :C, :D, :N);
drop table t_tp_hoy cascade;
-- Deja la de verdad para las pruebas que vengan detrás
create or replace function public.kiroku_dia_madrid(margen interval default interval '0')
returns date language sql stable as $$ select ((now() + margen) at time zone 'Europe/Madrid')::date $$;
revoke all on function public.kiroku_dia_madrid(interval) from public, anon, authenticated;
