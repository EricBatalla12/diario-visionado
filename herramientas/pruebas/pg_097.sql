-- 0.9.7: lo Atemporal (Visto/Revisto sin año) no cuenta para la semana. Lo
-- lanza pg.sh; cada línea «✓/✗» la imprime la propia prueba.
\set QUIET on
\pset format unaligned
\pset tuples_only on
create or replace function t_ok(que text, bien boolean) returns text language sql as $$ select case when coalesce(bien, false) then '✓ ' else '✗ FALLA ' end || que $$;
grant execute on function t_ok(text, boolean) to anon, authenticated;
\set C '''00000000-0000-4000-8000-0000000097c1'''
insert into auth.users values (:C);
insert into perfiles (id, alias, privado, creado) values (:C, 'c097', false, now() - interval '30 days');
create or replace function t_sem(quien uuid) returns text language sql as $$
  select coalesce((select episodios || '/' || capitulos || '/' || terminados from semana where usuario = quien and lunes = kiroku_lunes()), '0/0/0') $$;
create or replace function t_guarda(quien uuid, filas text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', quien::text, true);
  perform set_config('role', 'authenticated', true);
  perform count(*) from kiroku_guarda(filas::jsonb);
  perform set_config('role', 'postgres', true);
end $$;
create or replace function t_id(quien uuid, m integer) returns text language sql as $$ select id::text from entradas where usuario = quien and media_id = m $$;

\echo -- Visto con el año de hoy y luego Atemporal (lo que hace la web)
select t_guarda(:C, '[{"media_id": 9971, "titulo": "Doce", "tipo": "anime", "estado": "visto", "progreso": 12, "anio": 2026, "mes": 12, "media": {"episodes": 12}}]');
select t_ok('Visto con año: 12 episodios y 1 terminado', t_sem(:C) = '12/0/1');
select t_guarda(:C, format('[{"id": "%s", "media_id": 9971, "titulo": "Doce", "tipo": "anime", "estado": "visto", "progreso": 12, "anio": null, "media": {"episodes": 12}}]', t_id(:C, 9971)));
select t_ok('al pasarlo a Atemporal se quita lo que sumó', t_sem(:C) = '0/0/0');
select t_guarda(:C, format('[{"id": "%s", "media_id": 9971, "titulo": "Doce", "tipo": "anime", "estado": "visto", "progreso": 12, "anio": 2026, "mes": 12, "media": {"episodes": 12}}]', t_id(:C, 9971)));
select t_ok('volver a ponerle año no lo cuenta otra vez', t_sem(:C) = '0/0/0');

\echo -- Añadido ya como Atemporal
select t_guarda(:C, '[{"media_id": 9972, "titulo": "Viejo", "tipo": "manga", "estado": "visto", "progreso": 80, "anio": null, "media": {"chapters": 80}}]');
select t_ok('un manga añadido como Visto atemporal no suma', t_sem(:C) = '0/0/0');

\echo -- Lo que se está viendo sin año sí cuenta
select t_guarda(:C, '[{"media_id": 9973, "titulo": "En curso", "tipo": "anime", "estado": "viendo", "progreso": 3, "anio": null, "media": {"episodes": 24}}]');
select t_guarda(:C, format('[{"id": "%s", "media_id": 9973, "titulo": "En curso", "tipo": "anime", "estado": "viendo", "progreso": 5, "anio": null, "media": {"episodes": 24}}]', t_id(:C, 9973)));
select t_ok('Viendo sin año: sus +1 cuentan (3 + 2)', t_sem(:C) = '5/0/0');
select t_guarda(:C, format('[{"id": "%s", "media_id": 9973, "titulo": "En curso", "tipo": "anime", "estado": "visto", "progreso": 24, "anio": 2026, "mes": 12, "media": {"episodes": 24}}]', t_id(:C, 9973)));
select t_ok('…y al terminarlo con año, el resto y el terminado', t_sem(:C) = '24/0/1');
select t_guarda(:C, format('[{"id": "%s", "media_id": 9973, "titulo": "En curso", "tipo": "anime", "estado": "visto", "progreso": 24, "anio": null, "media": {"episodes": 24}}]', t_id(:C, 9973)));
select t_ok('si luego lo pasa a Atemporal, se quita todo lo de esta semana', t_sem(:C) = '0/0/0');

\echo -- Lo de otras semanas no se toca
select t_guarda(:C, '[{"media_id": 9974, "titulo": "Otro", "tipo": "anime", "estado": "visto", "progreso": 10, "anio": 2026, "mes": 12, "media": {"episodes": 10}}]');
update semana_marcas set lunes = kiroku_lunes() - 7 where usuario = :C and media_id = 9974;
select t_guarda(:C, format('[{"id": "%s", "media_id": 9974, "titulo": "Otro", "tipo": "anime", "estado": "visto", "progreso": 10, "anio": null, "media": {"episodes": 10}}]', t_id(:C, 9974)));
select t_ok('lo que sumó la semana pasada no se resta de esta', t_sem(:C) = '10/0/1');
select t_ok('nunca baja de cero', (select bool_and(episodios >= 0 and capitulos >= 0 and terminados >= 0) from semana where usuario = :C));
-- Lo suyo fuera: las demás pruebas miran quién sale en el ranking
delete from perfiles where id = :C;
delete from auth.users where id = :C;
