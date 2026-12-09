-- 0.9.5: avisos de intercambio, límite semanal para los dos con fecha, cupo,
-- uso de AniList y datos del admin. Lo lanza pg.sh; cada línea «✓/✗» la
-- imprime la propia prueba.
\set QUIET on
\pset format unaligned
\pset tuples_only on
create or replace function t_ok(que text, bien boolean) returns text language sql as $$ select case when coalesce(bien, false) then '✓ ' else '✗ FALLA ' end || que $$;
create or replace function t_err(q text) returns text language plpgsql as $$ begin execute q; return 'bien'; exception when others then return sqlerrm; end $$;
grant execute on function t_ok(text, boolean), t_err(text) to anon, authenticated;
\set A '''00000000-0000-4000-8000-0000000095a1'''
\set B '''00000000-0000-4000-8000-0000000095b1'''
\set C '''00000000-0000-4000-8000-0000000095c1'''
\set D '''00000000-0000-4000-8000-0000000095d1'''
insert into auth.users values (:A), (:B), (:C), (:D);
insert into perfiles (id, alias, privado) values (:A, 'a095', false), (:B, 'b095', false), (:C, 'c095', false), (:D, 'd095', false);
update perfiles set ve_archivo = 'todos', recibe_recos = 'todos' where id in (:A, :B, :C, :D);
insert into admins (usuario) values (:A) on conflict do nothing;
insert into cartas (usuario, media_id, pozo, rareza, media, numero, veces) values
 (:A, 1, 'anime', 'sr', '{"id":1}', 1, 9), (:B, 2, 'anime', 'sr', '{"id":2}', 1, 9), (:C, 3, 'anime', 'sr', '{"id":3}', 1, 9), (:D, 4, 'anime', 'sr', '{"id":4}', 1, 9);

\echo -- Avisos de intercambio
set role authenticated; set request.jwt.claim.sub = :A;
select kiroku_propone(:B, 1, 2) as x \gset
select kiroku_propone(:C, 1, 3) as y \gset
select t_ok('el cupo empieza a 0, con las dos personas con propuestas', (kiroku_cupo_cambios()->'yo'->>'n')::int = 0 and jsonb_array_length(kiroku_cupo_cambios()->'otros') = 2);
set request.jwt.claim.sub = :B;
select t_ok('B acepta', t_err(format('select kiroku_intercambia(%L)', :'x')) = 'bien');
select t_ok('a quien acepta no le llega aviso', (select count(*) from avisos_cambio) = 0);
set request.jwt.claim.sub = :C;
select kiroku_retira(:'y');
select t_ok('C rechaza: la propuesta se va', (select count(*) from intercambios where hecho is null) = 0);
set request.jwt.claim.sub = :A;
select t_ok('A tiene dos avisos: hecho con B y rechazado por C',
  (select string_agg(tipo || ':' || (select alias from perfiles where id = otro), ' ' order by tipo) from avisos_cambio) = 'hecho:b095 rechazado:c095');
select t_ok('…con las cartas', (select da = 1 and pide = 2 and rareza = 'sr' and da_media->>'id' = '1' from avisos_cambio where tipo = 'hecho'));
set request.jwt.claim.sub = :B;
select t_ok('B no ve los avisos de A', (select count(*) from avisos_cambio) = 0);
select t_ok('…ni los borra', t_err('delete from avisos_cambio') = 'bien');
set request.jwt.claim.sub = :A;
select t_ok('siguen ahí', (select count(*) from avisos_cambio) = 2);
select t_ok('no se escriben a mano', t_err(format($q$insert into avisos_cambio (para, tipo, da, pide, rareza, da_media, pide_media) values (%L, 'hecho', 1, 2, 'sr', '{}', '{}')$q$, :A)) like '%permission denied%');
select t_err('delete from avisos_cambio') as r \gset
select t_ok('A los borra al verlos', :'r' = 'bien' and (select count(*) from avisos_cambio) = 0);
select kiroku_propone(:D, 1, 4) as z \gset
select kiroku_retira(:'z');
select t_ok('retirar la tuya no te avisa a ti', (select count(*) from avisos_cambio) = 0);

\echo -- Límite semanal: los dos, con fecha
-- A lleva 1 (con B). Dos más con D: A y D llegan a 3 y 2
reset role;
insert into intercambios (de, para, da, pide, rareza, da_media, pide_media, hecho) values
  (:A, :D, 1, 4, 'sr', '{}', '{}', now() - interval '2 days'), (:A, :D, 1, 4, 'sr', '{}', '{}', now() - interval '6 days');
set role authenticated; set request.jwt.claim.sub = :A;
select t_ok('A ya lleva 3; el cupo dice cuándo se libera (el de hace 6 días, mañana)',
  (kiroku_cupo_cambios()->'yo'->>'n')::int = 3 and abs(extract(epoch from (kiroku_cupo_cambios()->'yo'->>'libre')::timestamptz - (now() + interval '1 day'))) < 5);
select t_ok('A no propone: el error dice «yo» y la fecha', t_err(format('select kiroku_propone(%L, 1, 3)', :C)) ~ 'tres intercambios por semana \(yo \d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ\)');
set request.jwt.claim.sub = :C;
select t_ok('C no le propone a A: el error dice «otro»', t_err(format('select kiroku_propone(%L, 3, 1)', :A)) ~ 'tres intercambios por semana \(otro ');
-- Una propuesta de antes del tope: al aceptarla, error claro y no se mueve nada
reset role;
insert into intercambios (id, de, para, da, pide, rareza, da_media, pide_media) values ('20000000-0000-4000-8000-000000000095', :C, :A, 3, 1, 'sr', '{}', '{}');
set role authenticated; set request.jwt.claim.sub = :A;
select t_ok('A no la puede aceptar (yo)', t_err($q$select kiroku_intercambia('20000000-0000-4000-8000-000000000095')$q$) like '%(yo %' and (select veces from cartas where usuario = :A and media_id = 1) = 8);
select t_ok('el cupo de C sale en el de A', exists (select 1 from jsonb_array_elements(kiroku_cupo_cambios()->'otros') o where o->>'id' = :C and (o->>'n')::int = 0));
reset role;
delete from intercambios where id = '20000000-0000-4000-8000-000000000095';
insert into intercambios (id, de, para, da, pide, rareza, da_media, pide_media) values ('20000000-0000-4000-8000-000000000096', :A, :C, 1, 3, 'sr', '{}', '{}');
set role authenticated; set request.jwt.claim.sub = :C;
select t_ok('C no puede aceptar la de A (otro)', t_err($q$select kiroku_intercambia('20000000-0000-4000-8000-000000000096')$q$) like '%(otro %');
-- Pasada la semana se libera
reset role; update intercambios set hecho = hecho - interval '2 days' where de = :A and para = :D and hecho < now() - interval '5 days';
set role authenticated; set request.jwt.claim.sub = :C;
select t_ok('pasados 7 días del más viejo, sí', t_err($q$select kiroku_intercambia('20000000-0000-4000-8000-000000000096')$q$) = 'bien');
reset role;
set request.jwt.claim.sub = ''; select t_ok('cupo sin sesión: nada', (select kiroku_cupo_cambios()) is null);

\echo -- Uso de AniList
set role authenticated; set request.jwt.claim.sub = :B;
select kiroku_uso(current_date, 10, 1, 30, '0.9.5');
select kiroku_uso(current_date, 5, 0, 2);
select kiroku_uso(current_date - 20, 99, 0, 0);
select kiroku_uso(current_date, -50, 99999, 0);
select t_ok('no se lee a mano', t_err('select * from uso') like '%permission denied%');
select t_ok('no se escribe a mano', t_err(format($q$insert into uso (usuario, dia) values (%L, current_date)$q$, :B)) like '%permission denied%');
reset role;
select t_ok('suma, recorta lo raro y guarda la versión', (select anilist = 15 and fallos = 5001 and cache = 32 and version = '0.9.5' from uso where usuario = :B and dia = current_date));
select t_ok('una fecha lejana no se guarda', not exists (select 1 from uso where dia < current_date - 1));
set role anon;
select t_ok('sin sesión, no', t_err('select kiroku_uso(current_date, 1, 0, 0)') like '%permission denied%');

\echo -- Datos del admin
set role authenticated; set request.jwt.claim.sub = :B;
select t_ok('B no es admin', t_err('select kiroku_admin_datos(14)') like '%solo el admin%');
set request.jwt.claim.sub = :A;
select kiroku_admin_datos(14) as d \gset
select t_ok('A sí: 4 usuarios con sus cifras',
  jsonb_array_length(:'d'::jsonb->'usuarios') >= 4
  and (select (u->>'anilist')::int = 15 and (u->>'hoy')::int = 15 and u->>'version' = '0.9.5' and (u->>'dias_activo')::int = 1
         from jsonb_array_elements(:'d'::jsonb->'usuarios') u where u->>'alias' = 'b095')
  and (select (u->>'cambios')::int = 4 and (u->>'cartas')::int = 3 and (u->>'admin')::boolean from jsonb_array_elements(:'d'::jsonb->'usuarios') u where u->>'alias' = 'a095'));
select t_ok('14 días, el de hoy con 1 activo', jsonb_array_length(:'d'::jsonb->'por_dia') = 14
  and (select (x->>'activos')::int = 1 and (x->>'anilist')::int = 15 from jsonb_array_elements(:'d'::jsonb->'por_dia') x where (x->>'dia')::date = current_date));
select t_ok('totales', (:'d'::jsonb->'totales'->>'activos_7')::int = 1 and (:'d'::jsonb->'totales'->>'cambios')::int >= 4);
select t_ok('días fuera de rango se recortan', jsonb_array_length(kiroku_admin_datos(500)->'por_dia') = 90 and jsonb_array_length(kiroku_admin_datos(0)->'por_dia') = 1);
set role anon;
select t_ok('sin sesión, no', t_err('select kiroku_admin_datos(14)') like '%permission denied%' and t_err('select kiroku_cupo_cambios()') like '%permission denied%');
reset role;

\echo -- Borrar la cuenta
delete from perfiles where id = :B;
select t_ok('se va su uso', not exists (select 1 from uso where usuario = :B));
delete from perfiles where id = :A;
select t_ok('y sus avisos', not exists (select 1 from avisos_cambio where para = :A));
