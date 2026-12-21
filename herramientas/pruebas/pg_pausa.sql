-- 1.0 (B): el estado «pausa» se puede guardar (también en la zona) y el enlace
-- público cuenta sus episodios. Lo lanza pg.sh.
\set QUIET on
\pset format unaligned
\pset tuples_only on
create or replace function t_ok(que text, bien boolean) returns text language sql as $$ select case when coalesce(bien, false) then '✓ ' else '✗ FALLA ' end || que $$;
create or replace function t_err(q text) returns text language plpgsql as $$ begin execute q; return 'bien'; exception when others then return sqlerrm; end $$;
\set A '''00000000-0000-4000-8000-00000000ba01'''
insert into auth.users values (:A);
insert into perfiles (id, alias, publico) values (:A, 'pausa_a', true);
select t_ok('se puede guardar en pausa', t_err($$insert into entradas (usuario, titulo, tipo, estado, progreso, media) values ('00000000-0000-4000-8000-00000000ba01', 'Pausado', 'anime', 'pausa', 7, '{"episodes": 12}')$$) = 'bien');
select t_ok('un estado inventado, no', t_err($$insert into entradas (usuario, titulo, tipo, estado) values ('00000000-0000-4000-8000-00000000ba01', 'X', 'anime', 'durmiendo')$$) like '%entradas_estado_check%');
select t_ok('en la zona también', t_err($$insert into adulto_entradas (usuario, titulo, tipo, estado, progreso) values ('00000000-0000-4000-8000-00000000ba01', 'Z', 'anime', 'pausa', 2)$$) not like '%estado_check%');
select t_ok('el enlace público cuenta sus episodios', (kiroku_publico('pausa_a')->'cifras'->>'eps')::int = 7);
delete from perfiles where id = :A; delete from auth.users where id = :A;
