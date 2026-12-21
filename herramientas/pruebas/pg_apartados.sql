-- 1.0 (H): la nota por apartados. Se guarda con kiroku_guarda, se valida, una
-- web de antes (sin la clave) no la borra, null la quita, y la leen los mismos
-- que la nota (entradas_ver), no si es «Solo yo». Lo lanza pg.sh.
\set QUIET on
\pset format unaligned
\pset tuples_only on
create or replace function t_ok(que text, bien boolean) returns text language sql as $$ select case when coalesce(bien, false) then '✓ ' else '✗ FALLA ' end || que $$;
\set A '''00000000-0000-4000-8000-00000000ab01'''
\set B '''00000000-0000-4000-8000-00000000ab02'''
\set E '''00000000-0000-4000-8000-0000000ab0e1'''
insert into auth.users values (:A), (:B);
insert into perfiles (id, alias, publico) values (:A, 'apart_a', true), (:B, 'apart_b', true);

-- Ejecutar como `quien`: el resultado (texto) o el error
create or replace function t_apa(quien uuid, q text) returns text language plpgsql as $$
declare r text;
begin
  perform set_config('request.jwt.claim.sub', coalesce(quien::text, ''), true);
  perform set_config('role', case when quien is null then 'anon' else 'authenticated' end, true);
  begin execute q into r; exception when others then r := 'ERROR ' || sqlstate || ' ' || sqlerrm; end;
  perform set_config('role', 'postgres', true);
  return r;
end $$;
create or replace function t_guarda(quien uuid, fila text) returns text language sql as $$
  select t_apa(quien, format('select count(*)::text from kiroku_guarda(%L::jsonb)', '[' || fila || ']')) $$;

\echo -- Guardar
select t_ok('A guarda con apartados', t_guarda(:A, '{"id": "00000000-0000-4000-8000-0000000ab0e1", "titulo": "T", "estado": "visto", "nota": 8.5, "apartados": {"historia": 9, "musica": 10, "disfrute": 8.5}}') = '1');
select t_ok('se han guardado', (select apartados->>'musica' from entradas where id = :E) = '10');
select t_ok('una web de antes (sin la clave) no los borra', t_guarda(:A, '{"id": "00000000-0000-4000-8000-0000000ab0e1", "titulo": "T", "estado": "visto", "nota": 9}') = '1');
select t_ok('…siguen ahí', (select apartados->>'historia' from entradas where id = :E) = '9');
select t_ok('cambiarlos', t_guarda(:A, '{"id": "00000000-0000-4000-8000-0000000ab0e1", "titulo": "T", "estado": "visto", "apartados": {"animacion": 7}}') = '1');
select t_ok('…se cambian enteros', (select apartados::text from entradas where id = :E) = '{"animacion": 7}');
select t_ok('un apartado inventado, no', t_guarda(:A, '{"id": "00000000-0000-4000-8000-0000000ab0e1", "titulo": "T", "apartados": {"opening": 9}}') like 'ERROR 23514%');
select t_ok('más de 10, no', t_guarda(:A, '{"id": "00000000-0000-4000-8000-0000000ab0e1", "titulo": "T", "apartados": {"musica": 11}}') like 'ERROR 23514%');
select t_ok('negativo, no', t_guarda(:A, '{"id": "00000000-0000-4000-8000-0000000ab0e1", "titulo": "T", "apartados": {"musica": -1}}') like 'ERROR 23514%');
select t_ok('texto en vez de número, no', t_guarda(:A, '{"id": "00000000-0000-4000-8000-0000000ab0e1", "titulo": "T", "apartados": {"musica": "9"}}') like 'ERROR 23514%');
select t_ok('dos decimales, no', t_guarda(:A, '{"id": "00000000-0000-4000-8000-0000000ab0e1", "titulo": "T", "apartados": {"musica": 8.25}}') like 'ERROR 23514%');
select t_ok('una lista, no', t_guarda(:A, '{"id": "00000000-0000-4000-8000-0000000ab0e1", "titulo": "T", "apartados": [9]}') like 'ERROR 23514%');
select t_ok('…y siguen como estaban', (select apartados::text from entradas where id = :E) = '{"animacion": 7}');
\echo -- Apartados propios (21-12)
select t_ok('uno propio vale', t_guarda(:A, '{"id": "00000000-0000-4000-8000-0000000ab0e1", "titulo": "T", "apartados": {"historia": 8, "x:Construcción de mundo": 9.5}}') = '1');
select t_ok('…guardado con su nombre', (select apartados->>'x:Construcción de mundo' from entradas where id = :E) = '9.5');
select t_ok('«disfrute» (lo de antes) sigue valiendo', t_guarda(:A, '{"id": "00000000-0000-4000-8000-0000000ab0e1", "titulo": "T", "apartados": {"disfrute": 7}}') = '1');
select t_ok('sin nombre, no', t_guarda(:A, '{"id": "00000000-0000-4000-8000-0000000ab0e1", "titulo": "T", "apartados": {"x:": 7}}') like 'ERROR 23514%');
select t_ok('con espacios a los lados, no', t_guarda(:A, '{"id": "00000000-0000-4000-8000-0000000ab0e1", "titulo": "T", "apartados": {"x: Relaciones": 7}}') like 'ERROR 23514%');
select t_ok('de más de 30 letras, no', t_guarda(:A, '{"id": "00000000-0000-4000-8000-0000000ab0e1", "titulo": "T", "apartados": {"x:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa": 7}}') like 'ERROR 23514%');
select t_ok('de 30 letras, sí', t_guarda(:A, '{"id": "00000000-0000-4000-8000-0000000ab0e1", "titulo": "T", "apartados": {"x:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa": 7}}') = '1');
select t_ok('con un salto de línea, no', t_guarda(:A, '{"id": "00000000-0000-4000-8000-0000000ab0e1", "titulo": "T", "apartados": {"x:A\nB": 7}}') like 'ERROR 23514%');
select t_ok('once apartados, no', t_guarda(:A, '{"id": "00000000-0000-4000-8000-0000000ab0e1", "titulo": "T", "apartados": {"x:a0": 5, "x:a1": 5, "x:a2": 5, "x:a3": 5, "x:a4": 5, "x:a5": 5, "x:a6": 5, "x:a7": 5, "x:a8": 5, "x:a9": 5, "x:a10": 5}}') like 'ERROR 23514%');
select t_ok('diez, sí', t_guarda(:A, '{"id": "00000000-0000-4000-8000-0000000ab0e1", "titulo": "T", "apartados": {"x:a0": 5, "x:a1": 5, "x:a2": 5, "x:a3": 5, "x:a4": 5, "x:a5": 5, "x:a6": 5, "x:a7": 5, "x:a8": 5, "x:a9": 5}}') = '1');
select t_ok('sin «x:», un nombre suelto sigue sin valer', t_guarda(:A, '{"id": "00000000-0000-4000-8000-0000000ab0e1", "titulo": "T", "apartados": {"Relaciones": 7}}') like 'ERROR 23514%');
select t_ok('vuelta a como estaba', t_guarda(:A, '{"id": "00000000-0000-4000-8000-0000000ab0e1", "titulo": "T", "apartados": {"animacion": 7}}') = '1');
select t_ok('B no puede cambiar los de A', t_guarda(:B, '{"id": "00000000-0000-4000-8000-0000000ab0e1", "titulo": "T", "apartados": {"musica": 1}}') = '0');
select t_ok('…siguen como estaban', (select apartados::text from entradas where id = :E) = '{"animacion": 7}');

\echo -- Leer
select t_ok('B los lee en entradas_ver (archivo público)', t_apa(:B, $$select apartados::text from entradas_ver where id = '00000000-0000-4000-8000-0000000ab0e1'$$) = '{"animacion": 7}');
update entradas set solo_yo = true where id = :E;
select t_ok('con «Solo yo», B ya no la ve', t_apa(:B, $$select count(*)::text from entradas_ver where id = '00000000-0000-4000-8000-0000000ab0e1'$$) = '0');
select t_ok('A sí', t_apa(:A, $$select apartados::text from entradas_ver where id = '00000000-0000-4000-8000-0000000ab0e1'$$) = '{"animacion": 7}');
update entradas set solo_yo = false where id = :E;
update perfiles set ve_archivo = 'nadie' where id = :A;
select t_ok('con el archivo cerrado, B no la ve', t_apa(:B, $$select count(*)::text from entradas_ver where id = '00000000-0000-4000-8000-0000000ab0e1'$$) = '0');

\echo -- Quitar
select t_ok('null los quita', t_guarda(:A, '{"id": "00000000-0000-4000-8000-0000000ab0e1", "titulo": "T", "apartados": null}') = '1');
select t_ok('…quitados', (select apartados from entradas where id = :E) is null);
select t_ok('una nueva sin apartados', t_guarda(:A, '{"titulo": "Otra", "estado": "pendiente"}') = '1' and (select apartados from entradas where usuario = :A and titulo = 'Otra') is null);

delete from perfiles where id in (:A, :B); delete from auth.users where id in (:A, :B);
