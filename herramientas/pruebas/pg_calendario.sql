-- 1.0 (E): el calendario en el móvil. Crear da un token (solo se guarda su huella),
-- kiroku_ics con él da lo que está en Viendo (sin manga, sin lo de otros), cambiarlo
-- invalida el de antes y quitarlo también; sin perfil, nada. Lo lanza pg.sh.
\set QUIET on
\pset format unaligned
\pset tuples_only on
create or replace function t_ok(que text, bien boolean) returns text language sql as $$ select case when coalesce(bien, false) then '✓ ' else '✗ FALLA ' end || que $$;
\set A '''00000000-0000-4000-8000-0000000ca101'''
\set B '''00000000-0000-4000-8000-0000000ca102'''
insert into auth.users values (:A), (:B);
insert into perfiles (id, alias) values (:A, 'cal_a'), (:B, 'cal_b');
insert into entradas (usuario, media_id, titulo, tipo, estado) values
  (:A, 101, 'Viendo uno', 'anime', 'viendo'), (:A, 102, 'Una peli', 'peli', 'viendo'), (:A, 103, 'Un manga', 'manga', 'viendo'),
  (:A, 104, 'Ya visto', 'anime', 'visto'), (:A, null, 'Sin id', 'anime', 'viendo'), (:B, 201, 'De B', 'anime', 'viendo');

create or replace function t_cal(quien uuid, q text) returns text language plpgsql as $$
declare r text;
begin
  perform set_config('request.jwt.claim.sub', coalesce(quien::text, ''), true);
  perform set_config('role', case when quien is null then 'anon' else 'authenticated' end, true);
  begin execute q into r; exception when others then r := 'ERROR ' || sqlstate || ' ' || sqlerrm; end;
  perform set_config('role', 'postgres', true);
  return r;
end $$;

select t_ok('sin sesión no se crea', t_cal(null, 'select kiroku_cal_crea()') like 'ERROR 42501%');
select t_ok('sin enlace, el estado está vacío', t_cal(:A, 'select count(*)::text from kiroku_cal_estado()') = '0');
select t_cal(:A, 'select kiroku_cal_crea()') as tok1 \gset
select t_ok('A crea su enlace: 64 letras', :'tok1' ~ '^[0-9a-f]{64}$');
select t_ok('se guarda la huella, no el token', (select token_sha from calendarios where usuario = :A) = encode(sha256(convert_to(:'tok1', 'UTF8')), 'hex')
  and not exists (select 1 from calendarios where token_sha = :'tok1'));
select t_ok('nadie lee la tabla', t_cal(:A, 'select count(*)::text from calendarios') like 'ERROR 42501%' and t_cal(null, 'select count(*)::text from calendarios') like 'ERROR 42501%');
select t_ok('el estado dice cuándo', t_cal(:A, 'select (creado is not null and usado is null)::text from kiroku_cal_estado()') = 'true');

select t_ok('sin sesión, con el token: lo de Viendo (anime y peli, con id)', t_cal(null, format('select string_agg(media_id::text, %L order by media_id) from kiroku_ics(%L)', ',', :'tok1')) = '101,102');
select t_ok('…y el título que le pusiste', t_cal(null, format('select string_agg(titulo, %L order by media_id) from kiroku_ics(%L)', ',', :'tok1')) = 'Viendo uno,Una peli');
select t_ok('apunta cuándo se usó', (select usado is not null from calendarios where usuario = :A));
select t_ok('un token inventado, no', t_cal(null, format('select count(*)::text from kiroku_ics(%L)', repeat('a', 64))) like '%kiroku_ics: token%');
select t_ok('vacío, no', t_cal(null, 'select count(*)::text from kiroku_ics(null)') like '%kiroku_ics: token%');

select t_cal(:A, 'select kiroku_cal_crea()') as tok2 \gset
select t_ok('cambiarlo da otro', :'tok2' ~ '^[0-9a-f]{64}$' and :'tok2' <> :'tok1');
select t_ok('el de antes deja de valer', t_cal(null, format('select count(*)::text from kiroku_ics(%L)', :'tok1')) like '%kiroku_ics: token%');
select t_ok('el nuevo vale', t_cal(null, format('select count(*)::text from kiroku_ics(%L)', :'tok2')) = '2');
select t_ok('sigue habiendo uno por persona', (select count(*) from calendarios where usuario = :A) = 1);
select t_cal(:B, 'select kiroku_cal_crea()') as tokb \gset
select t_ok('el de B da solo lo de B', t_cal(null, format('select string_agg(media_id::text, %L) from kiroku_ics(%L)', ',', :'tokb')) = '201');
select t_ok('B quita el suyo', coalesce(t_cal(:B, 'select coalesce(kiroku_cal_quita()::text, ''ok'')'), 'ok') not like 'ERROR%');
select t_ok('…ya no tiene fila', not exists (select 1 from calendarios where usuario = :B));
select t_ok('…el de B ya no vale', t_cal(null, format('select count(*)::text from kiroku_ics(%L)', :'tokb')) like '%kiroku_ics: token%');
select t_ok('…y el de A sí', t_cal(null, format('select count(*)::text from kiroku_ics(%L)', :'tok2')) = '2');
select t_ok('quitar sin sesión no hace nada', t_cal(null, 'select kiroku_cal_quita()::text') like 'ERROR 42501%');
delete from perfiles where id = :A;
select t_ok('al borrar la cuenta, se va su enlace', not exists (select 1 from calendarios where usuario = :A));

delete from perfiles where id in (:A, :B); delete from auth.users where id in (:A, :B);
