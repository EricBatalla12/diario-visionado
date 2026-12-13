-- El edit de la Eclipse (2026-12-18-edit-eclipse.sql). Lo lanza pg.sh.
\set QUIET on
\pset format unaligned
\pset tuples_only on
create or replace function t_ok(que text, bien boolean) returns text language sql as $$ select case when coalesce(bien, false) then '✓ ' else '✗ FALLA ' end || que $$;
create or replace function t_err(q text) returns text language plpgsql as $$ begin execute q; return 'bien'; exception when others then return sqlerrm; end $$;
grant execute on function t_ok(text, boolean), t_err(text) to anon, authenticated;
\set A '''00000000-0000-4000-8000-00000000e0a1'''
\set B '''00000000-0000-4000-8000-00000000e0b1'''
\set C '''00000000-0000-4000-8000-00000000e0c1'''
insert into auth.users values (:A), (:B), (:C);
insert into perfiles (id, alias) values (:A, 'edit_admin'), (:B, 'edit_b'), (:C, 'edit_c');
insert into admins (usuario) values (:A) on conflict do nothing;
-- B tiene una Eclipse (la 91); C, una carta normal
insert into cartas (usuario, media_id, pozo, rareza, media, numero, veces, eclipse) values
 (:B, 91, 'anime', 'ssr', '{"id":91}', 1, 1, true), (:C, 92, 'anime', 'n', '{"id":92}', 1, 1, false);
-- C cierra su archivo: el admin no ve sus cartas, pero sí si tiene Eclipse
update perfiles set privado = true where id = :C;
set role authenticated; set request.jwt.claim.sub = :A;

\echo -- El admin pone y quita
select t_ok('TikTok', kiroku_edit(:B, 'tt', '7234567890123456789') = 'hecho');
select t_ok('queda puesto', (select red = 'tt' and video = '7234567890123456789' and por = :A from edits where usuario = :B));
select kiroku_edit(:B, 'yt', 'dQw4w9WgXcQ') as r \gset
select t_ok('cambiarlo por uno de YouTube', :'r' = 'hecho' and (select red = 'yt' and video = 'dQw4w9WgXcQ' from edits where usuario = :B));
select t_ok('una sola fila por cuenta', (select count(*) = 1 from edits where usuario = :B));
select t_ok('id de TikTok malo, no', t_err(format('select kiroku_edit(%L, %L, %L)', :B, 'tt', 'abc')) like '%no es válido%');
select t_ok('id de YouTube malo, no', t_err(format('select kiroku_edit(%L, %L, %L)', :B, 'yt', 'dQw4w9WgXc')) like '%no es válido%');
select t_ok('otra red, no', t_err(format('select kiroku_edit(%L, %L, %L)', :B, 'ig', '7234567890123456789')) like '%no es válido%');
select t_ok('una dirección entera, no', t_err(format('select kiroku_edit(%L, %L, %L)', :B, 'tt', 'https://evil.example/123456789')) like '%no es válido%');
select t_ok('cuenta que no existe, no', t_err(format('select kiroku_edit(%L, %L, %L)', '00000000-0000-4000-8000-0000000000ff', 'tt', '7234567890123456789')) like '%no existe%');
select t_ok('quién tiene la Eclipse (con archivo cerrado también)', (select array_agg(usuario::text || ':' || media_id) = array[(:B)::text || ':91'] from kiroku_eclipses()));
select t_ok('a mano, no se escribe', t_err(format('insert into edits (usuario, red, video) values (%L, %L, %L)', :C, 'tt', '7234567890123456789')) like '%permission denied%');

\echo -- Los demás
set request.jwt.claim.sub = :C;
select t_ok('C lee el edit de B', (select video = 'dQw4w9WgXcQ' from edits where usuario = :B));
select t_ok('C no lo cambia', t_err(format('select kiroku_edit(%L, %L, %L)', :B, 'tt', '7234567890123456789')) like '%solo el admin%');
select t_ok('ni se pone uno a sí mismo', t_err(format('select kiroku_edit(%L, %L, %L)', :C, 'tt', '7234567890123456789')) like '%solo el admin%');
select t_ok('ni a mano', t_err(format('update edits set video = %L', '7234567890123456789')) like '%permission denied%');
select t_ok('ni lo borra', t_err('delete from edits') like '%permission denied%');
select t_ok('kiroku_eclipses no le dice nada', (select count(*) = 0 from kiroku_eclipses()));
set request.jwt.claim.sub = :B;
select t_ok('B tampoco se lo cambia', t_err(format('select kiroku_edit(%L, null, null)', :B)) like '%solo el admin%' and (select count(*) = 1 from edits where usuario = :B));

\echo -- Quitar y borrar la cuenta
set request.jwt.claim.sub = :A;
select kiroku_edit(:B, null, null) as r \gset
select t_ok('el admin lo quita', :'r' = 'quitado' and not exists (select 1 from edits where usuario = :B));
select kiroku_edit(:B, 'tt', '7234567890123456789') \gset
reset role;
delete from perfiles where id = :B;
select t_ok('al borrar la cuenta, se va', not exists (select 1 from edits where usuario = :B));
select t_ok('anon no lee', not has_table_privilege('anon', 'edits', 'select'));
select t_ok('anon no llama a kiroku_edit', not has_function_privilege('anon', 'kiroku_edit(uuid, text, text)', 'execute'));
select t_ok('anon no llama a kiroku_eclipses', not has_function_privilege('anon', 'kiroku_eclipses()', 'execute'));
