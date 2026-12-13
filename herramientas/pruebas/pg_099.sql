-- 0.9.9: el ranking pide un mes de cuenta (antes, 7 días) y el aviso de
-- honestidad (ranking_aviso). Lo lanza pg.sh; cada línea «✓/✗» la imprime la prueba.
\set QUIET on
\pset format unaligned
\pset tuples_only on
create or replace function t_ok(que text, bien boolean) returns text language sql as $$ select case when coalesce(bien, false) then '✓ ' else '✗ FALLA ' end || que $$;
create or replace function t_err(q text) returns text language plpgsql as $$ begin execute q; return 'bien'; exception when others then return sqlerrm; end $$;
grant execute on function t_ok(text, boolean), t_err(text) to anon, authenticated;
\set V '''00000000-0000-4000-8000-0000000099a1'''
\set N '''00000000-0000-4000-8000-0000000099b1'''
\set X '''00000000-0000-4000-8000-0000000099c1'''
insert into auth.users values (:V), (:N), (:X);
insert into perfiles (id, alias, creado) values (:V, 'v099', now() - interval '45 days'), (:N, 'n099', now() - interval '20 days'), (:X, 'x099', now() - interval '60 days');
update perfiles set ve_archivo = 'todos' where id in (:V, :N, :X);
insert into admins (usuario) values (:X) on conflict do nothing;
create or replace function t_sem(quien uuid) returns text language sql as $$
  select coalesce((select episodios || '/' || capitulos || '/' || terminados from semana where usuario = quien and lunes = kiroku_lunes()), '0/0/0') $$;
create or replace function t_guarda(quien uuid, filas text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', quien::text, true);
  perform set_config('role', 'authenticated', true);
  perform count(*) from kiroku_guarda(filas::jsonb);
  perform set_config('role', 'postgres', true);
end $$;

\echo -- Un mes de cuenta
select t_guarda(:N, '[{"media_id": 9901, "titulo": "Uno", "tipo": "anime", "estado": "viendo", "progreso": 4, "media": {"episodes": 12}}]');
select t_ok('una cuenta de 20 días (antes contaba) ya no suma', t_sem(:N) = '0/0/0');
select t_guarda(:V, '[{"media_id": 9901, "titulo": "Uno", "tipo": "anime", "estado": "viendo", "progreso": 4, "media": {"episodes": 12}}]');
select t_ok('una de 45 días sí', t_sem(:V) = '4/0/0');
-- Si N tuviera algo ya sumado (de antes del cambio), no sale en el ranking
insert into semana (usuario, lunes, episodios, capitulos, terminados) values (:N, kiroku_lunes(), 9, 0, 0);
set role authenticated; set request.jwt.claim.sub = :X;
select t_ok('el ranking no enseña a la de 20 días', not exists (select 1 from jsonb_array_elements(kiroku_semana()->'esta') x where x->>'alias' = 'n099'));
select t_ok('…y sí a la de 45', exists (select 1 from jsonb_array_elements(kiroku_semana()->'esta') x where x->>'alias' = 'v099'));
set request.jwt.claim.sub = :N;
select t_ok('ni siquiera a sí misma', not exists (select 1 from jsonb_array_elements(kiroku_semana()->'esta') x where x->>'alias' = 'n099'));

\echo -- El aviso de honestidad
select t_ok('sin leerlo, no hay fila', (select count(*) from ranking_aviso) = 0);
select t_ok('lo lee y deja su opinión', t_err($$insert into ranking_aviso (opinion) values ('Me parece bien')$$) = 'bien');
select t_ok('solo una vez', t_err($$insert into ranking_aviso (opinion) values ('Otra')$$) like '%duplicate%');
select t_ok('no puede cambiarla', t_err($$update ranking_aviso set opinion = 'x'$$) like '%permission denied%');
select t_ok('ni borrarla', t_err($$delete from ranking_aviso$$) like '%permission denied%');
select t_ok('ni poner la fecha', t_err($$insert into ranking_aviso (usuario, leido) values ('00000000-0000-4000-8000-0000000099a1', now())$$) like '%permission denied%');
select t_ok('ni escribir por otro', t_err(format('insert into ranking_aviso (usuario) values (%L)', '00000000-0000-4000-8000-0000000099a1')) like '%row-level security%');
select t_ok('más de 1000 letras, no', t_err(format('insert into ranking_aviso (usuario, opinion) values (%L, %L)', '00000000-0000-4000-8000-0000000099b1', repeat('a', 1001))) not like 'bien');
select t_ok('ve la suya', (select opinion from ranking_aviso) = 'Me parece bien');
set request.jwt.claim.sub = :V;
select t_ok('otro no la ve', (select count(*) from ranking_aviso) = 0);
select t_ok('sin opinión también vale', t_err($$insert into ranking_aviso default values$$) = 'bien');
set request.jwt.claim.sub = :X;
select t_ok('el admin las ve todas', (select count(*) from ranking_aviso) = 2);
set role anon;
select t_ok('sin sesión, nada', t_err('select count(*) from ranking_aviso') like '%permission denied%');
reset role;
delete from perfiles where id in (:V, :N, :X);
delete from auth.users where id in (:V, :N, :X);
select t_ok('al borrar la cuenta se va', (select count(*) from ranking_aviso) = 0);
