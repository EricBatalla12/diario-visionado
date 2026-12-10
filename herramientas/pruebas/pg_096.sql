-- 0.9.6: invitaciones con recompensa y ranking de la semana. Lo lanza pg.sh;
-- cada línea «✓/✗» la imprime la propia prueba.
\set QUIET on
\pset format unaligned
\pset tuples_only on
create or replace function t_ok(que text, bien boolean) returns text language sql as $$ select case when coalesce(bien, false) then '✓ ' else '✗ FALLA ' end || que $$;
create or replace function t_err(q text) returns text language plpgsql as $$ begin execute q; return 'bien'; exception when others then return sqlerrm; end $$;
grant execute on function t_ok(text, boolean), t_err(text) to anon, authenticated;
\set A '''00000000-0000-4000-8000-0000000096a1'''
\set B '''00000000-0000-4000-8000-0000000096b1'''
\set C '''00000000-0000-4000-8000-0000000096c1'''
\set D '''00000000-0000-4000-8000-0000000096d1'''
\set E '''00000000-0000-4000-8000-0000000096e1'''
insert into auth.users values (:A), (:B), (:C), (:D), (:E);
-- A y C, cuentas viejas; B y D, nuevas (D después que B); E, de hace 10 días
insert into perfiles (id, alias, privado, creado) values (:A, 'a096', false, now() - interval '60 days'), (:B, 'b096', false, now() - interval '1 hour'),
  (:C, 'c096', false, now() - interval '30 days'), (:D, 'd096', false, now()), (:E, 'e096', false, now() - interval '10 days');
update perfiles set ve_archivo = 'todos' where id in (:A, :B, :C, :D, :E);
create or replace function t_filas(n integer, estado text, desde integer default 1) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('media_id', 9600 + desde + i, 'titulo', 'T' || i, 'tipo', 'anime', 'estado', estado, 'progreso', 0, 'media', '{}'::jsonb))
    from generate_series(0, n - 1) i $$;
grant execute on function t_filas(integer, text, integer) to authenticated;

\echo -- Invitaciones
set role authenticated; set request.jwt.claim.sub = :B;
select t_ok('B dice que le invitó @a096', (kiroku_invitado_por('@a096')->>'alias') = 'a096');
select t_ok('…solo una vez', t_err($$select kiroku_invitado_por('c096')$$) like 'kiroku_inv_ya%');
select t_ok('no se lee la tabla a mano', t_err('select * from invitaciones') like '%permission denied%');
select t_ok('ni se escribe', t_err(format('insert into invitaciones (invitado, invita) values (%L, %L)', :B, :C)) like '%permission denied%');
set request.jwt.claim.sub = :D;
select t_ok('D no puede invitarse', t_err($$select kiroku_invitado_por('d096')$$) like 'kiroku_inv_tu%');
select t_ok('…ni decir que le invitó alguien que llegó después', t_err($$select kiroku_invitado_por('nadie_096')$$) like 'kiroku_inv_alias%');
reset role; update perfiles set creado = now() + interval '1 minute' where id = :E; set role authenticated;
select t_ok('…ni alguien más nuevo que él', t_err($$select kiroku_invitado_por('e096')$$) like 'kiroku_inv_nuevo%');
reset role; update perfiles set creado = now() - interval '10 days' where id = :E; set role authenticated;
set request.jwt.claim.sub = :E;
select t_ok('con más de 7 días ya no se puede', t_err($$select kiroku_invitado_por('a096')$$) like 'kiroku_inv_plazo%');

set request.jwt.claim.sub = :B;
select count(*) from kiroku_guarda(t_filas(9, 'visto'));
select count(*) from kiroku_guarda(t_filas(5, 'pendiente', 50));
select kiroku_invitaciones() as inv \gset
select t_ok('B con 9 títulos (y 5 pendientes): aún no se cobra', (:'inv'::jsonb->'mia'->>'cuenta')::int = 9 and :'inv'::jsonb->'mia'->'cobrada' = 'null' and jsonb_array_length(:'inv'::jsonb->'ahora') = 0);
select t_ok('…y ve quién le invitó', :'inv'::jsonb->'invita'->>'alias' = 'a096');
reset role;
select coalesce((select invitaciones from gacha where usuario = :B), 0) = 0 as b0 \gset
select t_ok('sin tickets aún', :'b0');
select kiroku_techo_tickets(:A) as techo_a \gset
set role authenticated; set request.jwt.claim.sub = :B;
select count(*) from kiroku_guarda(t_filas(1, 'viendo', 30));
set request.jwt.claim.sub = :A;
select kiroku_invitaciones() as inv \gset
select t_ok('A entra y cobra la de B (10 títulos)', :'inv'::jsonb->'ahora' = to_jsonb(array[:B]::uuid[]) and (:'inv'::jsonb->'gacha'->>'invitaciones')::int = 5);
select t_ok('…y ve a B como cumplida', (select (x->>'cuenta')::int = 10 and x->>'cobrada' is not null from jsonb_array_elements(:'inv'::jsonb->'invitados') x));
reset role;
select t_ok('B también tiene sus 5', (select invitaciones from gacha where usuario = :B) = 5);
select t_ok('el techo de A sube 5', kiroku_techo_tickets(:A) = :techo_a + 5);
set role authenticated; set request.jwt.claim.sub = :B;
select kiroku_invitaciones() as inv \gset
select t_ok('volver a entrar no cobra otra vez', jsonb_array_length(:'inv'::jsonb->'ahora') = 0 and (:'inv'::jsonb->'gacha'->>'invitaciones')::int = 5);
reset role;
select t_ok('A sigue con 5', (select invitaciones from gacha where usuario = :A) = 5);
-- Tope: A ya ha cobrado 10 (B y 9 más de mentira); D, el undécimo
insert into auth.users select ('00000000-0000-4000-8000-00000096f0' || lpad(i::text, 2, '0'))::uuid from generate_series(1, 9) i;
insert into perfiles (id, alias, creado) select ('00000000-0000-4000-8000-00000096f0' || lpad(i::text, 2, '0'))::uuid, 'f096_' || i, now() from generate_series(1, 9) i;
insert into invitaciones (invitado, invita, cobrada) select ('00000000-0000-4000-8000-00000096f0' || lpad(i::text, 2, '0'))::uuid, :A, now() from generate_series(1, 9) i;
set role authenticated; set request.jwt.claim.sub = :D;
select kiroku_invitado_por('a096') is not null as x \gset
select count(*) from kiroku_guarda(t_filas(10, 'abandonado', 70));
select kiroku_invitaciones() as inv \gset
select t_ok('D cobra lo suyo', (:'inv'::jsonb->'gacha'->>'invitaciones')::int = 5);
reset role;
select t_ok('A, con 10 cobradas, ya no suma (tope)', (select invitaciones from gacha where usuario = :A) = 5);
set role anon;
select t_ok('sin sesión no hay nada', t_err('select kiroku_invitaciones()') like '%permission denied%' and t_err($$select kiroku_invitado_por('a096')$$) like '%permission denied%');
reset role;

\echo -- La semana
-- (0.9.7: lo Visto lleva año; sin año es Atemporal y no cuenta: lo prueba pg_097.sql)
set role authenticated; set request.jwt.claim.sub = :C;
select kiroku_guarda('[{"media_id": 9701, "titulo": "Doce", "tipo": "anime", "estado": "viendo", "progreso": 5, "media": {"episodes": 12}}]') as g \gset
reset role;
select id as e1 from entradas where usuario = :C and media_id = 9701 \gset
create or replace function t_sem(quien uuid) returns text language sql as $$
  select coalesce((select episodios || '/' || capitulos || '/' || terminados from semana where usuario = quien and lunes = kiroku_lunes()), '0/0/0') $$;
select t_ok('C añade algo por el 5: 5 episodios', t_sem(:C) = '5/0/0');
set role authenticated; set request.jwt.claim.sub = :C;
select count(*) from kiroku_guarda(format('[{"id": "%s", "media_id": 9701, "titulo": "Doce", "tipo": "anime", "estado": "visto", "anio": 2026, "progreso": 12, "media": {"episodes": 12}}]', :'e1')::jsonb);
reset role;
select t_ok('lo termina: 12 episodios y 1 terminado', t_sem(:C) = '12/0/1');
set role authenticated; set request.jwt.claim.sub = :C;
select count(*) from kiroku_guarda(format('[{"id": "%s", "media_id": 9701, "titulo": "Doce", "tipo": "anime", "estado": "viendo", "progreso": 3, "media": {"episodes": 12}}]', :'e1')::jsonb);
select count(*) from kiroku_guarda(format('[{"id": "%s", "media_id": 9701, "titulo": "Doce", "tipo": "anime", "estado": "visto", "anio": 2026, "progreso": 12, "media": {"episodes": 12}}]', :'e1')::jsonb);
reset role;
select t_ok('bajar y volver a subir no suma', t_sem(:C) = '12/0/1');
delete from entradas where id = :'e1';
set role authenticated; set request.jwt.claim.sub = :C;
select count(*) from kiroku_guarda('[{"media_id": 9701, "titulo": "Doce", "tipo": "anime", "estado": "visto", "anio": 2026, "progreso": 12, "media": {"episodes": 12}}]');
reset role;
select t_ok('borrar y volver a añadir tampoco', t_sem(:C) = '12/0/1');
set role authenticated; set request.jwt.claim.sub = :C;
select count(*) from kiroku_guarda('[{"media_id": 9702, "titulo": "Manga", "tipo": "manga", "estado": "viendo", "progreso": 50, "media": {"chapters": 300}},
  {"media_id": 9703, "titulo": "Sin total", "tipo": "anime", "estado": "viendo", "progreso": 1000, "media": {}},
  {"media_id": 9704, "titulo": "Pasado", "tipo": "anime", "estado": "viendo", "progreso": 99, "media": {"episodes": 24}}]');
reset role;
select t_ok('manga a capítulos; sin total, como mucho 200; más del total, el total', t_sem(:C) = (12 + 200 + 24) || '/50/1');
set role authenticated; set request.jwt.claim.sub = :C;
select count(*) from kiroku_guarda(t_filas(11, 'visto', 200));
reset role;
select t_ok('11 filas de golpe (importar) no cuentan', t_sem(:C) = '236/50/1');
set role authenticated; set request.jwt.claim.sub = :B;
select count(*) from kiroku_guarda('[{"media_id": 9801, "titulo": "Nuevo", "tipo": "anime", "estado": "visto", "anio": 2026, "progreso": 12, "media": {"episodes": 12}}]');
reset role;
select t_ok('una cuenta de menos de 7 días no cuenta', t_sem(:B) = '0/0/0');
select id as eb from entradas where usuario = :B and media_id = 9801 \gset
set role authenticated; set request.jwt.claim.sub = :C;
select count(*) from kiroku_guarda(format('[{"id": "%s", "media_id": 9801, "titulo": "Ajeno", "tipo": "anime", "estado": "visto", "anio": 2026, "progreso": 12, "media": {"episodes": 12}}]', :'eb')::jsonb);
reset role;
select t_ok('una fila de otro con el mismo id no cuenta (ni se toca)', t_sem(:C) = '236/50/1' and (select titulo from entradas where id = :'eb') = 'Nuevo');
select t_ok('no se lee ni se escribe a mano', t_err('set role authenticated; select * from semana') like '%permission denied%');
reset role;
insert into semana (usuario, lunes, episodios, capitulos, terminados) values (:A, kiroku_lunes() - 7, 40, 0, 3), (:A, kiroku_lunes() - 70, 1, 0, 0);
set role authenticated; set request.jwt.claim.sub = :A;
select kiroku_semana() as s \gset
select t_ok('el ranking: C esta semana, A la pasada', (select string_agg(x->>'alias' || ':' || (x->>'episodios'), ',') from jsonb_array_elements(:'s'::jsonb->'esta') x) = 'c096:236'
  and (select string_agg(x->>'alias' || ':' || (x->>'terminados'), ',') from jsonb_array_elements(:'s'::jsonb->'pasada') x) = 'a096:3');
reset role; update perfiles set ve_archivo = 'nadie' where id = :C; set role authenticated;
select t_ok('con el archivo cerrado, C no sale a los demás', jsonb_array_length(kiroku_semana()->'esta') = 0);
set request.jwt.claim.sub = :C;
select t_ok('…pero sí a sí mismo', jsonb_array_length(kiroku_semana()->'esta') = 1);
set role anon;
select t_ok('sin sesión, nada', t_err('select kiroku_semana()') like '%permission denied%');
reset role;
set role authenticated; set request.jwt.claim.sub = :C;
select count(*) from kiroku_guarda('[{"media_id": 9705, "titulo": "Uno más", "tipo": "anime", "estado": "viendo", "progreso": 1, "media": {"episodes": 12}}]');
reset role;
select t_ok('guardar borra las semanas de hace más de 8 (de cada uno)', (select count(*) from semana where usuario = :A) = 2 and t_sem(:C) = '237/50/1');
