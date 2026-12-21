-- 1.0: kiroku_borra_cuenta borra la cuenta de acceso (auth.users) de quien la
-- llama y, en cascada, todo lo de KIROKU. Solo la suya. Lo lanza pg.sh.
\set QUIET on
\pset format unaligned
\pset tuples_only on
create or replace function t_ok(que text, bien boolean) returns text language sql as $$ select case when coalesce(bien, false) then '✓ ' else '✗ FALLA ' end || que $$;
create or replace function t_err(q text) returns text language plpgsql as $$ begin execute q; return 'bien'; exception when others then return sqlerrm; end $$;
grant execute on function t_ok(text, boolean), t_err(text) to anon, authenticated;
\set A '''00000000-0000-4000-8000-0000000b0a01'''
\set B '''00000000-0000-4000-8000-0000000b0a02'''
insert into auth.users values (:A), (:B);
insert into perfiles (id, alias) values (:A, 'borra_a'), (:B, 'borra_b');
insert into entradas (usuario, titulo, tipo, estado) values (:A, 'Uno', 'anime', 'visto'), (:B, 'Dos', 'anime', 'visto');
insert into gacha (usuario) values (:A);
set role anon;
select t_ok('anon no puede', t_err('select kiroku_borra_cuenta()') like '%permission denied%');
reset role;
set role authenticated; set request.jwt.claim.sub = :A;
select t_ok('borra la suya', t_err('select kiroku_borra_cuenta()') = 'bien');
select t_ok('dos veces, no', t_err('select kiroku_borra_cuenta()') like '%ya no existe%');
reset role;
select t_ok('la cuenta de acceso ya no está', not exists (select 1 from auth.users where id = :A));
select t_ok('ni su perfil, ni su archivo, ni su Gacha', not exists (select 1 from perfiles where id = :A) and not exists (select 1 from entradas where usuario = :A) and not exists (select 1 from gacha where usuario = :A));
select t_ok('lo de otro sigue', exists (select 1 from auth.users where id = :B) and exists (select 1 from entradas where usuario = :B));
delete from perfiles where id = :B; delete from auth.users where id = :B;
