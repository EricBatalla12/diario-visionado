-- La foto de perfil, aparte de la minifoto (2026-12-16-foto-perfil.sql).
-- Lo lanza pg.sh; cada línea «✓/✗» la imprime la prueba.
\set QUIET on
\pset format unaligned
\pset tuples_only on
create or replace function t_ok(que text, bien boolean) returns text language sql as $$ select case when coalesce(bien, false) then '✓ ' else '✗ FALLA ' end || que $$;
create or replace function t_err(q text) returns text language plpgsql as $$ begin execute q; return 'bien'; exception when others then return sqlerrm; end $$;
grant execute on function t_ok(text, boolean), t_err(text) to anon, authenticated;
\set A '''00000000-0000-4000-8000-00000000f0a1'''
\set B '''00000000-0000-4000-8000-00000000f0b1'''
\set PJ '''https://s4.anilist.co/file/anilistcdn/character/large/b1-uno.png'''
\set PJ2 '''https://s4.anilist.co/file/anilistcdn/character/large/b2-dos.png'''
\set DIS '''https://cdn.discordapp.com/avatars/1/abc.png'''
insert into auth.users values (:A), (:B);
insert into perfiles (id, alias, avatar_url) values (:A, 'foto_a', :DIS), (:B, 'foto_b', :DIS);
-- A: brillante de 71 y de 72; normal de 73. B: nada brillante
insert into cartas (usuario, media_id, pozo, rareza, media, numero, veces, brillante) values
 (:A, 71, 'anime', 'sr', '{"id":71}', 1, 1, true), (:A, 72, 'anime', 'r', '{"id":72}', 2, 1, true), (:A, 73, 'anime', 'n', '{"id":73}', 3, 1, false),
 (:B, 73, 'anime', 'n', '{"id":73}', 1, 1, false);
set role authenticated; set request.jwt.claim.sub = :A;

\echo -- Foto de personaje
select t_ok('con su brillante', t_err(format('select kiroku_foto(%L, 71)', :PJ)) = 'bien');
select t_ok('queda de foto', (select avatar_url = :PJ and foto = :PJ from perfiles where id = :A));
select t_ok('sin minifoto puesta', (select emblema is null from perfiles where id = :A));
select t_ok('sin su brillante, no', t_err(format('select kiroku_foto(%L, 73)', :PJ2)) like '%foto de personaje pide%');
select t_ok('de otro sitio, no', t_err($$select kiroku_foto('https://malo.example/x.png', 71)$$) like '%foto_check%');
select t_ok('la columna foto, a mano, no', t_err(format('update perfiles set foto = %L where id = auth.uid()', :PJ2)) like '%permission denied%');
update perfiles set avatar_url = :PJ2 where id = :A;
select t_ok('otro personaje a mano, no (se queda sin foto)', (select avatar_url is null from perfiles where id = :A));
select t_err(format($q$update perfiles set avatar_url = %L where id = auth.uid()$q$, :PJ)) as e \gset
select t_ok($q$volver a la suya a mano sí vale$q$, :'e' = $q$bien$q$
  and (select avatar_url = :PJ from perfiles where id = :A));

\echo -- La minifoto ya no toca la foto (era el fallo)
select t_ok('poner minifoto', t_err(format('select kiroku_emblema(%L, 72)', :PJ2)) = 'bien');
select t_ok('la foto sigue', (select avatar_url = :PJ from perfiles where id = :A));
select t_ok('kiroku_emblema devuelve la foto como queda', kiroku_emblema(:PJ2, 72) = jsonb_build_object('emblema', :PJ2, 'avatar_url', :PJ));
select t_ok('quitar la minifoto', t_err($$select kiroku_emblema(null)$$) = 'bien');
select t_ok('la foto sigue igual', (select avatar_url = :PJ and foto = :PJ from perfiles where id = :A));

\echo -- Volver a la de la cuenta
select t_ok('con la de Discord', kiroku_foto(null, null, :DIS) = jsonb_build_object('foto', null, 'avatar_url', :DIS));
select t_ok('una que no es de Discord ni Google, sin foto', kiroku_foto(null, null, 'https://malo.example/x.png') = jsonb_build_object('foto', null, 'avatar_url', null));
select t_ok('sin decir cuál, sin foto', kiroku_foto(null) = jsonb_build_object('foto', null, 'avatar_url', null));

\echo -- La web de antes (minifoto = foto) sigue valiendo
select kiroku_emblema(:PJ2, 72) \gset
update perfiles set avatar_url = :PJ2 where id = :A;
select t_ok('la minifoto como foto', (select avatar_url = :PJ2 from perfiles where id = :A));

\echo -- Sin brillantes
set request.jwt.claim.sub = :B;
select t_ok('B no puede', t_err(format('select kiroku_foto(%L, 73)', :PJ)) like '%foto de personaje pide%');
select t_ok('ni tocar la de A', (select avatar_url = :PJ2 from perfiles where id = :A));
reset role;
select t_ok('anon no la llama', not has_function_privilege('anon', 'kiroku_foto(text, integer, text)', 'execute'));
