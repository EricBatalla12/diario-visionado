-- 1.0 (A): notas por episodio. Escribir solo donde has llegado, leer solo donde
-- has llegado y de quien te deja ver sus comentarios, respuestas, borrar, tope y
-- baneo. Lo lanza pg.sh.
\set QUIET on
\pset format unaligned
\pset tuples_only on
create or replace function t_ok(que text, bien boolean) returns text language sql as $$ select case when coalesce(bien, false) then '✓ ' else '✗ FALLA ' end || que $$;
grant execute on function t_ok(text, boolean) to anon, authenticated;

\set A '''00000000-0000-4000-8000-00000000e101'''
\set B '''00000000-0000-4000-8000-00000000e102'''
\set C '''00000000-0000-4000-8000-00000000e103'''
\set D '''00000000-0000-4000-8000-00000000e104'''
insert into auth.users values (:A), (:B), (:C), (:D);
insert into perfiles (id, alias, ve_archivo, ve_comentarios) values
  (:A, 'notas_a', 'todos', 'todos'), (:B, 'notas_b', 'todos', 'todos'), (:C, 'notas_c', 'todos', 'nadie'), (:D, 'notas_d', 'todos', 'todos');
-- A va por el 8 de 500; B por el 3; C lo ha visto entero; D no lo tiene
insert into entradas (usuario, media_id, titulo, tipo, estado, progreso) values
  (:A, 500, 'T500', 'anime', 'viendo', 8), (:B, 500, 'T500', 'anime', 'viendo', 3),
  (:C, 500, 'T500', 'anime', 'visto', 12), (:A, 600, 'T600', 'anime', 'viendo', 2);

-- Llamar como `quien`: devuelve el jsonb o el error como texto
create or replace function t_como(quien uuid, q text) returns jsonb language plpgsql as $$
declare r jsonb;
begin
  perform set_config('request.jwt.claim.sub', coalesce(quien::text, ''), true);
  perform set_config('role', case when quien is null then 'anon' else 'authenticated' end, true);
  begin execute q into r; exception when others then r := to_jsonb(sqlerrm); end;
  perform set_config('role', 'postgres', true);
  return r;
end $$;
create or replace function t_escribe(quien uuid, media integer, ep integer, texto text, responde uuid default null) returns jsonb language sql as $$
  select t_como(quien, format('select kiroku_nota_escribe(%s, %s, %L, %L)', coalesce(media::text, 'null'), coalesce(ep::text, 'null'), texto, responde)) $$;
create or replace function t_lee(quien uuid, media integer) returns jsonb language sql as $$
  select t_como(quien, format('select kiroku_notas(%s)', media)) $$;
create or replace function t_textos(j jsonb) returns text language sql as $$
  select coalesce(string_agg(x->>'texto', ',' order by (x->>'episodio')::int, x->>'creado'), '') from jsonb_array_elements(j->'notas') x $$;

\echo -- Escribir
select t_ok('A escribe en el 5 (va por el 8)', t_escribe(:A, 500, 5, '  el 5, buenísimo  ')->>'texto' = 'el 5, buenísimo');
select t_ok('…y en el 8', t_escribe(:A, 500, 8, 'el 8')->>'episodio' = '8');
select t_ok('no en el 9, al que no ha llegado', t_escribe(:A, 500, 9, 'trampa')::text like '%kiroku_nota_llega%');
select t_ok('no en un título que no tiene', t_escribe(:D, 500, 1, 'x')::text like '%kiroku_nota_llega%');
select t_ok('vacía, no', t_escribe(:A, 500, 2, '   ')::text like '%kiroku_nota_texto%');
select t_ok('más de 500, no', t_escribe(:A, 500, 2, repeat('a', 501))::text like '%kiroku_nota_texto%');
select t_ok('sin sesión, no', t_escribe(null, 500, 1, 'x')::text like '%permission denied%');
select t_ok('C, que lo ha visto, escribe en el 12', t_escribe(:C, 500, 12, 'el final de C')->>'episodio' = '12');
select t_ok('la tabla no se lee directamente', t_como(:A, 'select to_jsonb(count(*)) from notas_ep')::text like '%permission denied%');

\echo -- Leer
select t_ok('A ve las suyas, en orden', t_textos(t_lee(:A, 500)) = 'el 5, buenísimo,el 8');
select t_ok('B (va por el 3) no ve ninguna…', t_textos(t_lee(:B, 500)) = '');
select t_ok('…pero sabe que hay 2 más adelante (en el 5 y el 8); la de C no, que no deja ver sus comentarios',
  (t_lee(:B, 500)->'bloqueadas')::text = '[{"n": 1, "episodio": 5}, {"n": 1, "episodio": 8}]');
update entradas set progreso = 5 where usuario = :B and media_id = 500;
select t_ok('al llegar al 5, B la lee', t_textos(t_lee(:B, 500)) = 'el 5, buenísimo');
select t_ok('…con su autor', t_lee(:B, 500)->'notas'->0->'autor'->>'alias' = 'notas_a' and (t_lee(:B, 500)->'notas'->0->>'mia')::boolean = false);
update entradas set estado = 'visto', progreso = 12 where usuario = :B and media_id = 500;
select t_ok('terminado, las ve todas (la de C, no)', t_textos(t_lee(:B, 500)) = 'el 5, buenísimo,el 8');
select t_ok('D, sin el título, no lee nada', t_textos(t_lee(:D, 500)) = '' and jsonb_array_length(t_lee(:D, 500)->'bloqueadas') = 2);
update perfiles set ve_comentarios = 'nadie' where id = :A;
select t_ok('si A cierra sus comentarios, B ya no las ve', t_textos(t_lee(:B, 500)) = '');
update perfiles set ve_comentarios = 'todos' where id = :A;
select t_ok('sin sesión, no', t_lee(null, 500)::text like '%permission denied%');

\echo -- Contestar
select (t_lee(:B, 500)->'notas'->0->>'id') as n5 \gset
select (t_lee(:A, 500)->'notas'->1->>'id') as n8 \gset
update entradas set estado = 'viendo', progreso = 6 where usuario = :B and media_id = 500;
select t_ok('B contesta a la del 5', t_escribe(:B, null, null, 'de acuerdo', :'n5')->>'episodio' = '5');
select t_ok('la respuesta va al episodio de la nota, diga lo que diga', t_escribe(:B, 600, 1, 'otra', :'n5')->>'episodio' = '5');
select t_ok('no a la del 8 (aún no ha llegado)', t_escribe(:B, null, null, 'trampa', :'n8')::text like '%kiroku_nota_falta%');
select t_ok('A ve las respuestas debajo', t_textos(t_lee(:A, 500)) = 'el 5, buenísimo,de acuerdo,otra,el 8'
  and (select count(*) from jsonb_array_elements(t_lee(:A, 500)->'notas') x where x->>'responde_a' = :'n5') = 2);
select (t_lee(:A, 500)->'notas'->1->>'id') as resp \gset
select t_ok('no se contesta a una respuesta', t_escribe(:A, null, null, 'x', :'resp')::text like '%kiroku_nota_falta%');

\echo -- Borrar
select t_ok('B no borra la de A', t_como(:B, format('select to_jsonb(kiroku_nota_borra(%L))', :'n5'))::text like '%kiroku_nota_falta%');
select t_ok('A borra la suya…', t_como(:A, format('select to_jsonb(kiroku_nota_borra(%L))', :'n5'))::text = '"borrada"');
select t_ok('…y se van sus respuestas', not exists (select 1 from notas_ep where responde_a = :'n5' or id = :'n5'));
insert into admins (usuario) values (:D);
select t_ok('el admin borra cualquiera', t_como(:D, format('select to_jsonb(kiroku_nota_borra(%L))', :'n8'))::text = '"borrada"');

\echo -- Baneo y tope
update perfiles set baneado_hasta = now() + interval '1 day' where id = :C;
select t_ok('baneado no escribe', t_escribe(:C, 500, 3, 'x')::text like '%kiroku_baneado%');
update perfiles set baneado_hasta = null where id = :C;
insert into notas_ep (autor, media_id, episodio, texto) select :A, 600, 1, 'n' || i from generate_series(1, 2000) i;
select t_ok('como mucho 2000 notas', t_escribe(:A, 600, 1, 'una más')::text like '%kiroku_nota_tope%');

delete from perfiles where id in (:A, :B, :C, :D);
select t_ok('borrar el perfil se lleva sus notas', not exists (select 1 from notas_ep where autor in (:A, :B, :C, :D)));
delete from auth.users where id in (:A, :B, :C, :D);
