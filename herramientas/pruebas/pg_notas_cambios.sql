-- 24-12: editar y puntuar notas de episodio, e intercambios en el chat. Lo lanza pg.sh.
\set QUIET on
\pset format unaligned
\pset tuples_only on
create or replace function t_ok(que text, bien boolean) returns text language sql as $$ select case when coalesce(bien, false) then '✓ ' else '✗ FALLA ' end || que $$;
grant execute on function t_ok(text, boolean) to anon, authenticated;
\set A '''00000000-0000-4000-8000-00000000f101'''
\set B '''00000000-0000-4000-8000-00000000f102'''
\set C '''00000000-0000-4000-8000-00000000f103'''
insert into auth.users values (:A), (:B), (:C);
insert into perfiles (id, alias, ve_archivo, ve_comentarios) values (:A, 'nc_a', 'todos', 'todos'), (:B, 'nc_b', 'todos', 'todos'), (:C, 'nc_c', 'todos', 'todos');
insert into amistades (de, para, aceptada) values (:A, :B, now()), (:A, :C, now());
insert into entradas (usuario, media_id, titulo, tipo, estado, progreso) values (:A, 800, 'T', 'anime', 'viendo', 8), (:B, 800, 'T', 'anime', 'viendo', 8);
create or replace function t_como(quien uuid, q text) returns jsonb language plpgsql as $$
declare r jsonb;
begin
  perform set_config('request.jwt.claim.sub', coalesce(quien::text, ''), true);
  perform set_config('role', case when quien is null then 'anon' else 'authenticated' end, true);
  begin execute q into r; exception when others then r := to_jsonb(sqlerrm); end;
  perform set_config('role', 'postgres', true);
  return r;
end $$;

\echo -- Puntuar
select t_ok('con los parámetros de la web de antes', t_como(:A, 'select kiroku_nota_escribe(p_media => 800, p_episodio => 1, p_texto => ''hola'', p_responde => null)')->>'texto' = 'hola');
select t_como(:A, 'select kiroku_nota_escribe(800, 2, ''qué bueno'', null, 8.5)')->>'id' as n2 \gset
select t_ok('A puntúa el 2 con un 8,5', (select nota from notas_ep where id = :'n2') = 8.5);
select t_ok('solo la puntuación, sin texto', t_como(:A, 'select kiroku_nota_escribe(800, 3, '''', null, 10)')->>'nota' = '10.0');
select t_ok('ni texto ni puntuación, no', t_como(:A, 'select kiroku_nota_escribe(800, 3, '' '', null, null)')::text like '%kiroku_nota_texto%');
select t_ok('un 8,3, no', t_como(:A, 'select kiroku_nota_escribe(800, 3, ''x'', null, 8.3)')::text like '%kiroku_nota_puntos%');
select t_ok('un 11, no', t_como(:A, 'select kiroku_nota_escribe(800, 3, ''x'', null, 11)')::text like '%kiroku_nota_puntos%');
select t_ok('un -1, no', t_como(:A, 'select kiroku_nota_escribe(800, 3, ''x'', null, -1)')::text like '%kiroku_nota_puntos%');
select t_ok('en el 9 (no ha llegado), no', t_como(:A, 'select kiroku_nota_escribe(800, 9, ''x'', null, 5)')::text like '%kiroku_nota_llega%');
select t_ok('B ve el 8,5', t_como(:B, 'select kiroku_notas(800)')::text like '%"nota": 8.5%' and t_como(:B, 'select kiroku_notas(800)')->>'puntua' = 'true');
select t_como(:B, format('select kiroku_nota_escribe(null, null, ''sí'', %L, 7)', :'n2'))->>'id' as r2 \gset
select t_ok('una respuesta no puntúa', (select nota from notas_ep where id = :'r2') is null);
select t_ok('la nota del título no cambia', (select nota from entradas where usuario = :A and media_id = 800) is null);

\echo -- Editar
select t_ok('A cambia la suya', t_como(:A, format('select kiroku_nota_edita(%L, ''mejor aún'', 9)', :'n2'))->>'nota' = '9.0');
select t_ok('…y queda como editada', (select texto = 'mejor aún' and editado is not null from notas_ep where id = :'n2'));
select t_ok('quitar la puntuación', t_como(:A, format('select kiroku_nota_edita(%L, ''mejor aún'')', :'n2'))->'nota' = 'null'::jsonb);
select t_ok('B no edita la de A', t_como(:B, format('select kiroku_nota_edita(%L, ''hackeada'')', :'n2'))::text like '%kiroku_nota_falta%' and (select texto from notas_ep where id = :'n2') = 'mejor aún');
select t_ok('vacía y sin puntuar, no', t_como(:A, format('select kiroku_nota_edita(%L, '' '')', :'n2'))::text like '%kiroku_nota_texto%');
select t_ok('sin sesión, no', t_como(null, format('select kiroku_nota_edita(%L, ''x'')', :'n2'))::text like '%permission denied%');
update perfiles set baneado_hasta = now() + interval '1 day' where id = :A;
select t_ok('un baneado, no', t_como(:A, format('select kiroku_nota_edita(%L, ''x'')', :'n2'))::text like '%kiroku_baneado%');
update perfiles set baneado_hasta = null where id = :A;

\echo -- Intercambios en el chat
\set T '''20000000-0000-4000-8000-0000000000f1'''
insert into intercambios (id, de, para, da, pide, rareza, da_media, pide_media) values (:T, :A, :B, 1, 2, 'sr',
  '{"title":{"romaji":"Uno"},"coverImage":{"large":"https://s4.anilist.co/1.jpg"},"description":"larga"}', '{"title":{"romaji":"Dos"}}');
select t_ok('con los parámetros de la web de antes', t_como(:A, format('select kiroku_escribe(p_para => %L, p_texto => ''hola'')', :B))->>'texto' = 'hola');
select t_ok('B contesta al intercambio', t_como(:B, format('select kiroku_escribe(%L, ''¿y si me das otra?'', %L)', :A, :T))->'cambio'->'da'->'title'->>'romaji' = 'Uno');
select t_ok('A lo ve en su mensaje, y que lo propuso', (select x->'cambio'->'pide'->'title'->>'romaji' = 'Dos' and x->>'cambio_mio' = 'true' and x->'cambio' ? 'de' = false
  from jsonb_array_elements(t_como(:A, format('select kiroku_mensajes(%L)', :B))->'mensajes') x where x->>'texto' = '¿y si me das otra?'));
select t_ok('solo lo justo (sin la sinopsis)', (select cambio::text not like '%larga%' from mensajes where cambio is not null));
select t_ok('uno sin intercambio, null', (select x->'cambio' = 'null'::jsonb from jsonb_array_elements(t_como(:A, format('select kiroku_mensajes(%L)', :B))->'mensajes') x where x->>'texto' = 'hola'));
select t_ok('C no puede citar uno que no es suyo', t_como(:C, format('select kiroku_escribe(%L, ''cotilla'', %L)', :A, :T))::text like '%kiroku_chat_cambio%');
delete from intercambios where id = :T;
select t_ok('resuelto, se sigue viendo', t_como(:A, format('select kiroku_mensajes(%L)', :B))::text like '%Uno%');
delete from perfiles where id in (:A, :B, :C); delete from auth.users where id in (:A, :B, :C);
