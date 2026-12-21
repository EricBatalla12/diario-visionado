-- 1.0 (C): diario con fechas. kiroku_guarda apunta en `visionados` lo que sube
-- el progreso; kiroku_diario lo lee con la regla del archivo. Lo lanza pg.sh.
\set QUIET on
\pset format unaligned
\pset tuples_only on
create or replace function t_ok(que text, bien boolean) returns text language sql as $$ select case when coalesce(bien, false) then '✓ ' else '✗ FALLA ' end || que $$;
create or replace function t_err(q text) returns text language plpgsql as $$ begin execute q; return 'bien'; exception when others then return sqlerrm; end $$;
grant execute on function t_ok(text, boolean), t_err(text) to anon, authenticated;
-- Otra prueba (pg_navidad) finge el día: aquí, el de verdad
create or replace function public.kiroku_dia_madrid(margen interval default interval '0')
returns date language sql stable as $$ select ((now() + margen) at time zone 'Europe/Madrid')::date $$;

\set A '''00000000-0000-4000-8000-00000000d101'''
\set B '''00000000-0000-4000-8000-00000000d102'''
insert into auth.users values (:A), (:B);
insert into perfiles (id, alias, ve_archivo) values (:A, 'diario_a', 'todos'), (:B, 'diario_b', 'nadie');

-- Guardar como `quien` (devuelve 'bien' o el error)
create or replace function t_guarda(quien uuid, filas jsonb) returns text language plpgsql as $$
declare r text := 'bien';
begin
  perform set_config('request.jwt.claim.sub', quien::text, true);
  perform set_config('role', 'authenticated', true);
  begin perform * from kiroku_guarda(filas); exception when others then r := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  return r;
end $$;
-- Leer el diario de `de` como `quien`
create or replace function t_lee(quien uuid, de uuid) returns jsonb language plpgsql as $$
declare r jsonb;
begin
  perform set_config('request.jwt.claim.sub', coalesce(quien::text, ''), true);
  perform set_config('role', case when quien is null then 'anon' else 'authenticated' end, true);
  begin r := kiroku_diario(de, current_date - 30); exception when others then r := to_jsonb(sqlerrm); end;
  perform set_config('role', 'postgres', true);
  return r;
end $$;
create or replace function t_fila(id uuid, media integer, estado text, progreso integer, anio integer default 2026, eps integer default 12, tipo text default 'anime')
returns jsonb language sql as $$
  select jsonb_build_object('id', id, 'media_id', media, 'titulo', 'T' || media, 'tipo', tipo, 'estado', estado, 'progreso', progreso, 'anio', anio,
    'media', case when tipo = 'manga' then jsonb_build_object('chapters', eps) else jsonb_build_object('episodes', eps) end) $$;
-- Las filas del diario de A para un título, «desde-hasta[*]» por orden (* = termina)
create or replace function t_filas(media integer) returns text language sql as $$
  select coalesce(string_agg(desde || '-' || hasta || case when termina then '*' else '' end, ' ' order by id), '')
    from visionados where usuario = '00000000-0000-4000-8000-00000000d101' and media_id = media $$;

\set X '''00000000-0000-4000-8000-0000000d1e01'''
\set Y '''00000000-0000-4000-8000-0000000d1e02'''
\set Z '''00000000-0000-4000-8000-0000000d1e03'''
\set M '''00000000-0000-4000-8000-0000000d1e04'''

\echo -- Apuntar
select t_ok('título nuevo en Viendo por el 3: 0-3', t_guarda(:A, jsonb_build_array(t_fila(:X, 101, 'viendo', 3))) = 'bien' and t_filas(101) = '0-3');
select t_guarda(:A, jsonb_build_array(t_fila(:X, 101, 'viendo', 4))) \gset
select t_ok('+1: 3-4', t_filas(101) = '0-3 3-4');
select t_guarda(:A, jsonb_build_array(t_fila(:X, 101, 'viendo', 3))) \gset
select t_ok('deshacer el +1 lo quita', t_filas(101) = '0-3');
select t_guarda(:A, jsonb_build_array(t_fila(:X, 101, 'viendo', 2))) \gset
select t_ok('bajar más recorta lo de hoy', t_filas(101) = '0-2');
select t_guarda(:A, jsonb_build_array(t_fila(:X, 101, 'viendo', 2))) \gset
select t_ok('guardar sin cambiar nada no apunta', t_filas(101) = '0-2');
select t_guarda(:A, jsonb_build_array(t_fila(:X, 101, 'visto', 12))) \gset
select t_ok('terminarlo: 2-12 y termina', t_filas(101) = '0-2 2-12*');
select t_guarda(:A, jsonb_build_array(t_fila(:X, 101, 'visto', 12, 2025))) \gset
select t_ok('cambiarle el año no apunta', t_filas(101) = '0-2 2-12*');
select t_guarda(:A, jsonb_build_array(t_fila(:X, 101, 'revisto', 12))) \gset
select t_ok('de Visto a Revisto: lo has vuelto a ver', t_filas(101) = '0-2 2-12* 12-12*');
select t_guarda(:A, jsonb_build_array(t_fila(:X, 101, 'visto', 12))) \gset
select t_ok('de Revisto a Visto, no', t_filas(101) = '0-2 2-12* 12-12*');
select t_guarda(:A, jsonb_build_array(t_fila(:X, 101, 'viendo', 11))) \gset
select t_ok('quitarle uno a lo terminado: deja de estar terminado hoy', t_filas(101) = '0-2 2-11');

\echo -- Atemporal, tope y correcciones
select t_guarda(:A, jsonb_build_array(t_fila(:Y, 102, 'visto', 24, null, 24))) \gset
select t_ok('Visto sin año (Atemporal) no se apunta', t_filas(102) = '');
select t_guarda(:A, jsonb_build_array(t_fila(:X, 101, 'visto', 12, null))) \gset
select t_ok('pasar a Atemporal borra lo de esa semana', t_filas(101) = '');
select t_guarda(:A, jsonb_build_array(t_fila(:Z, 103, 'viendo', 500, 2026, 1000))) \gset
select t_ok('como mucho 200 de una vez', t_filas(103) = '0-200');
select t_guarda(:A, jsonb_build_array(t_fila(:Z, 103, 'viendo', 2000, 2026, 1000))) \gset
select t_ok('no pasa del total', t_filas(103) = '0-200 500-700');
\set W '''00000000-0000-4000-8000-0000000d1e05'''
select t_guarda(:A, jsonb_build_array(t_fila(:W, 104, 'viendo', 2))) \gset
select t_guarda(:A, jsonb_build_array(t_fila(:W, 106, 'viendo', 9))) \gset
select t_ok('cambiar a qué título apunta no apunta nada', t_filas(104) = '0-2' and t_filas(106) = '');
delete from entradas where id = :W;
select t_guarda(:A, jsonb_build_array(t_fila(:M, 105, 'viendo', 5, 2026, 100, 'manga'))) \gset
select t_ok('el manga va aparte', (select manga from visionados where media_id = 105));
select t_guarda(:A, (select jsonb_agg(t_fila(gen_random_uuid(), 200 + i, 'viendo', 3)) from generate_series(1, 11) i)) \gset
select t_ok('importar (más de 10) no apunta', not exists (select 1 from visionados where media_id between 201 and 211));
select t_guarda(:B, jsonb_build_array(t_fila(:M, 105, 'viendo', 50, 2026, 100, 'manga'))) \gset
select t_ok('el id de otro no apunta nada', not exists (select 1 from visionados where usuario = :B));

\echo -- Leer
select t_ok('el tuyo, con la hora', (select bool_and(x ? 'cuando' and x ? 'dia') from jsonb_array_elements(t_lee(:A, :A)) x) and jsonb_array_length(t_lee(:A, :A)) = 3);
select t_ok('otro, si te deja ver el archivo, sin la hora', jsonb_array_length(t_lee(:B, :A)) = 3 and (select bool_and(not x ? 'cuando') from jsonb_array_elements(t_lee(:B, :A)) x));
select t_ok('lo de un título borrado no se ve', (select count(*) from jsonb_array_elements(t_lee(:A, :A)) x where (x->>'media_id')::int = 104) = 0);
update perfiles set ve_archivo = 'nadie' where id = :A;
select t_ok('si no te deja, nada', t_lee(:B, :A) = '[]'::jsonb);
select t_ok('sin sesión no se puede llamar', t_lee(null, :A)::text like '%permission denied%');
create or replace function t_directo() returns text language plpgsql as $$
declare r text := 'bien';
begin
  perform set_config('role', 'authenticated', true);
  begin perform * from visionados; exception when others then r := sqlerrm; end;
  perform set_config('role', 'postgres', true);
  return r;
end $$;
select t_ok('la tabla no se lee directamente', t_directo() like '%permission denied%');

\echo -- Tope por persona
insert into visionados (usuario, media_id, desde, hasta, cuando) select :A, 103, 0, 1, now() - interval '1 year' - i * interval '1 minute' from generate_series(1, 20005) i;
select t_guarda(:A, jsonb_build_array(t_fila(:M, 105, 'viendo', 6, 2026, 100, 'manga'))) \gset
select t_ok('como mucho 20 000 filas, se van las más viejas', (select count(*) from visionados where usuario = :A) = 20000 and t_filas(105) = '0-5 5-6' and t_filas(103) like '0-200 500-700%');

delete from perfiles where id in (:A, :B);
select t_ok('borrar el perfil se lleva su diario', not exists (select 1 from visionados where usuario in (:A, :B)));
delete from auth.users where id in (:A, :B);
