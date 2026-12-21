-- 1.0 (H): la tabla `preferencias` (géneros que no quiero ver). Cada uno lee y
-- escribe solo la suya; anon nada; con límite de tamaño. Lo lanza pg.sh.
\set QUIET on
\pset format unaligned
\pset tuples_only on
create or replace function t_ok(que text, bien boolean) returns text language sql as $$ select case when coalesce(bien, false) then '✓ ' else '✗ FALLA ' end || que $$;
\set A '''00000000-0000-4000-8000-00000000fe01'''
\set B '''00000000-0000-4000-8000-00000000fe02'''
insert into auth.users values (:A), (:B);
insert into perfiles (id, alias) values (:A, 'pref_a'), (:B, 'pref_b');

-- Ejecutar como `quien`: devuelve el resultado (texto) o el error
create or replace function t_pref(quien uuid, q text) returns text language plpgsql as $$
declare r text;
begin
  perform set_config('request.jwt.claim.sub', coalesce(quien::text, ''), true);
  perform set_config('role', case when quien is null then 'anon' else 'authenticated' end, true);
  begin execute q into r; exception when others then r := 'ERROR ' || sqlstate || ' ' || sqlerrm; end;
  perform set_config('role', 'postgres', true);
  return r;
end $$;

select t_ok('A guarda las suyas (upsert)', t_pref(:A, $$insert into preferencias (generos_fuera) values ('{Horror,Ecchi}') on conflict (usuario) do update set generos_fuera = excluded.generos_fuera, actualizado = now() returning array_to_string(generos_fuera, ',')$$) = 'Horror,Ecchi');
select t_ok('A las cambia', t_pref(:A, $$insert into preferencias (generos_fuera) values ('{Horror}') on conflict (usuario) do update set generos_fuera = excluded.generos_fuera returning array_to_string(generos_fuera, ',')$$) = 'Horror');
select t_ok('A las lee', t_pref(:A, $$select array_to_string(generos_fuera, ',') from preferencias$$) = 'Horror');
select t_ok('B no ve las de A', t_pref(:B, $$select count(*)::text from preferencias$$) = '0');
select t_ok('B no puede escribir las de A', t_pref(:B, $$insert into preferencias (usuario, generos_fuera) values ('00000000-0000-4000-8000-00000000fe01', '{Romance}') returning 1$$) like 'ERROR 42501%');
select t_ok('B no puede cambiar las de A', t_pref(:B, $$with u as (update preferencias set generos_fuera = '{Romance}' where usuario = '00000000-0000-4000-8000-00000000fe01' returning 1) select count(*)::text from u$$) = '0');
select t_ok('…y siguen como estaban', (select array_to_string(generos_fuera, ',') from preferencias where usuario = :A) = 'Horror');
select t_ok('anon no lee nada', t_pref(null, $$select count(*)::text from preferencias$$) like 'ERROR 42501%');
select t_ok('nadie puede borrar (no hace falta)', t_pref(:A, $$delete from preferencias returning 1$$) like 'ERROR 42501%');
select t_ok('más de 30 géneros, no', t_pref(:A, $$update preferencias set generos_fuera = array_fill('X'::text, array[31]) returning 1$$) like 'ERROR 23514%');
select t_ok('textos enormes, no', t_pref(:A, $$update preferencias set generos_fuera = array[repeat('x', 700)] returning 1$$) like 'ERROR 23514%');
delete from perfiles where id in (:A, :B);
select t_ok('al borrar el perfil se va con él', not exists (select 1 from preferencias where usuario = :A));
delete from auth.users where id in (:A, :B);
