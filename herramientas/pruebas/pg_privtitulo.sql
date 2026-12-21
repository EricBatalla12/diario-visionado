-- 1.0 (D): privacidad por título («Solo yo»). Repasa TODO lo que lee las entradas de
-- otro: la tabla, entradas_ver («quién lo ha visto», Gente, la actividad, Comparar),
-- comentarios (me gusta, reportar), el enlace público (cifras y favoritos), el ranking
-- de la semana, el diario, las notas por episodio y las reacciones. Y que guardar sin
-- la clave (una web de antes) no lo destapa. Lo lanza pg.sh.
\set QUIET on
\pset format unaligned
\pset tuples_only on
create or replace function t_ok(que text, bien boolean) returns text language sql as $$ select case when coalesce(bien, false) then '✓ ' else '✗ FALLA ' end || que $$;
grant execute on function t_ok(text, boolean) to anon, authenticated;

\set A '''00000000-0000-4000-8000-00000000d101'''
\set B '''00000000-0000-4000-8000-00000000d102'''
\set EV '''00000000-0000-4000-8000-00000000d201'''
\set EO '''00000000-0000-4000-8000-00000000d202'''
insert into auth.users values (:A), (:B);
-- Cuentas de hace dos meses (el ranking no cuenta las de menos de 30 días); archivo y comentarios a la vista
insert into perfiles (id, alias, ve_archivo, ve_comentarios, publico, creado) values
  (:A, 'priv_a', 'todos', 'todos', true, now() - interval '60 days'), (:B, 'priv_b', 'todos', 'todos', false, now() - interval '60 days');

create or replace function t_como(quien uuid, q text) returns jsonb language plpgsql as $$
declare r jsonb;
begin
  perform set_config('request.jwt.claim.sub', coalesce(quien::text, ''), true);
  perform set_config('role', case when quien is null then 'anon' else 'authenticated' end, true);
  begin execute q into r; exception when others then r := to_jsonb(sqlerrm); end;
  perform set_config('role', 'postgres', true);
  return r;
end $$;
create or replace function t_cuenta(quien uuid, q text) returns integer language sql as $$
  select (t_como(quien, format('select to_jsonb(count(*)) from (%s) s', q)))::text::integer $$;
-- Guardar como `quien` (como la web: kiroku_guarda)
create or replace function t_guarda(quien uuid, filas jsonb) returns jsonb language sql as $$
  select t_como(quien, format('select to_jsonb(count(*)) from kiroku_guarda(%L::jsonb)', filas)) $$;
create or replace function t_fila(id uuid, media integer, titulo text, estado text, progreso integer, solo jsonb default null) returns jsonb language sql as $$
  select jsonb_build_object('id', id, 'media_id', media, 'titulo', titulo, 'tipo', 'anime', 'estado', estado, 'progreso', progreso,
    'nota', 9, 'comentario', 'opinión de ' || titulo, 'anio', 2026, 'media', jsonb_build_object('id', media, 'episodes', 12, 'genres', jsonb_build_array('Drama')))
    || case when solo is null then '{}'::jsonb else jsonb_build_object('solo_yo', solo) end $$;

\echo -- Guardar
select t_ok('A guarda uno a la vista y otro «Solo yo» (los dos viendo, 2 episodios)',
  t_guarda(:A, jsonb_build_array(t_fila(:EV, 900, 'Visible', 'viendo', 2, 'false'), t_fila(:EO, 901, 'Oculto', 'viendo', 2, 'true')))::text = '2');
select t_ok('…y queda así', (select solo_yo from entradas where id = :EO) and not (select solo_yo from entradas where id = :EV));
select t_ok('una web de antes (sin la clave) lo guarda y no lo destapa',
  t_guarda(:A, jsonb_build_array(t_fila(:EO, 901, 'Oculto', 'viendo', 4)))::text = '1');
select t_ok('…sigue «Solo yo» (y con el progreso nuevo)', (select solo_yo and progreso = 4 from entradas where id = :EO));
select t_guarda(:A, jsonb_build_array(t_fila('00000000-0000-4000-8000-00000000d203', 903, 'Nueva', 'pendiente', 0))) \g /dev/null
select t_ok('una fila nueva sin la clave entra a la vista', not (select solo_yo from entradas where id = '00000000-0000-4000-8000-00000000d203'));
-- B también tiene el 901 (para las notas) y ha llegado al 3
insert into entradas (usuario, media_id, titulo, tipo, estado, progreso) values (:B, 901, 'Oculto', 'anime', 'viendo', 3);

\echo -- Leer el archivo
select t_ok('A ve sus 3 en la tabla', t_cuenta(:A, format('select 1 from entradas where usuario = %L', :A)) = 3);
select t_ok('B ve 2 (no el «Solo yo»)', t_cuenta(:B, format('select 1 from entradas where usuario = %L', :A)) = 2);
select t_ok('B no lo encuentra ni buscándolo por id', t_cuenta(:B, format('select 1 from entradas where id = %L', :EO)) = 0);
select t_ok('entradas_ver: A ve los 3, con «solo_yo»', t_cuenta(:A, format('select 1 from entradas_ver where usuario = %L', :A)) = 3
  and (t_como(:A, format('select to_jsonb(solo_yo) from entradas_ver where id = %L', :EO)))::text = 'true');
select t_ok('entradas_ver: B, 2', t_cuenta(:B, format('select 1 from entradas_ver where usuario = %L', :A)) = 2);
select t_ok('«quién lo ha visto» (por título): B no ve a A en el 901', t_cuenta(:B, format('select 1 from entradas_ver where media_id = 901 and usuario <> %L', :B)) = 0);
select t_ok('…y en el 900, sí', t_cuenta(:B, 'select 1 from entradas_ver where media_id = 900') = 1);
select t_ok('sin sesión, nada', t_como(null, 'select to_jsonb(count(*)) from entradas')::text like '%permission denied%');

\echo -- Comentarios
select t_ok('B no puede leer el comentario del «Solo yo»', not (t_como(:B, format('select to_jsonb(kiroku_ve_comentario(%L))', :EO)))::text::boolean);
select t_ok('…el del otro, sí', (t_como(:B, format('select to_jsonb(kiroku_ve_comentario(%L))', :EV)))::text::boolean);
select t_ok('ni darle me gusta', t_como(:B, format('insert into megusta (entrada) values (%L) returning to_jsonb(1)', :EO))::text like '%policy%'
  or t_como(:B, format('insert into megusta (entrada) values (%L) returning to_jsonb(1)', :EO))::text like '%kiroku_megusta%');
select t_ok('ni reportarlo', t_como(:B, format('select to_jsonb(kiroku_reporta(%L))', :EO))::text like '%kiroku_reporte_id%');

\echo -- El enlace público
select t_ok('cifras sin el «Solo yo» (2 títulos, no 3)', (t_como(null, 'select kiroku_publico(''priv_a'')')->'cifras'->>'titulos')::int = 2);
select t_ok('favoritos (los de más nota) sin él', not (t_como(null, 'select kiroku_publico(''priv_a'')')->'favoritos')::text like '%Oculto%'
  and (t_como(null, 'select kiroku_publico(''priv_a'')')->'favoritos')::text like '%Visible%');
update perfiles set escaparate = jsonb_build_object('favoritos', jsonb_build_array(901, 900)) where id = :A;
select t_ok('ni aunque lo hayas puesto en tu escaparate', jsonb_array_length(t_como(null, 'select kiroku_publico(''priv_a'')')->'favoritos') = 1);
select t_ok('…ni sus géneros', (t_como(null, 'select kiroku_publico(''priv_a'')')->'generos'->0->>1)::int = 1);

\echo -- El ranking de la semana
select t_ok('suma los 2 episodios del visible, no los del oculto',
  (select episodios from semana where usuario = :A and lunes = kiroku_lunes()) = 2);
select t_guarda(:A, jsonb_build_array(t_fila(:EV, 900, 'Visible', 'viendo', 5, 'false'))) \g /dev/null
select t_ok('el visible sube a 5: 5', (select episodios from semana where usuario = :A and lunes = kiroku_lunes()) = 5);
select t_guarda(:A, jsonb_build_array(t_fila(:EV, 900, 'Visible', 'viendo', 5, 'true'))) \g /dev/null
select t_ok('al ponerlo «Solo yo», se quita lo que sumó esta semana', (select episodios from semana where usuario = :A and lunes = kiroku_lunes()) = 0);
select t_guarda(:A, jsonb_build_array(t_fila(:EV, 900, 'Visible', 'viendo', 6, 'false'))) \g /dev/null
select t_ok('al destaparlo, solo cuenta lo nuevo (1)', (select episodios from semana where usuario = :A and lunes = kiroku_lunes()) = 1);

\echo -- El diario
select t_ok('A ve en su diario los dos títulos', (select count(distinct x->>'media_id') from jsonb_array_elements(t_como(:A, format('select kiroku_diario(%L, current_date - 1)', :A))) x) = 2);
select t_ok('B, solo el visible', (select count(distinct x->>'media_id') from jsonb_array_elements(t_como(:B, format('select kiroku_diario(%L, current_date - 1)', :A))) x) = 1
  and not t_como(:B, format('select kiroku_diario(%L, current_date - 1)', :A))::text like '%901%');

\echo -- Notas por episodio
select t_ok('A deja una nota en el episodio 2 del oculto', t_como(:A, 'select kiroku_nota_escribe(901, 2, ''qué giro'')')->>'mia' = 'true');
select t_ok('A la ve', jsonb_array_length(t_como(:A, 'select kiroku_notas(901)')->'notas') = 1);
select t_ok('B (que ha llegado al 3) no', jsonb_array_length(t_como(:B, 'select kiroku_notas(901)')->'notas') = 0
  and jsonb_array_length(t_como(:B, 'select kiroku_notas(901)')->'bloqueadas') = 0);
update entradas set solo_yo = false where id = :EO;
select t_ok('al destaparlo, B la ve', jsonb_array_length(t_como(:B, 'select kiroku_notas(901)')->'notas') = 1);
select t_ok('B contesta', t_como(:B, format('select kiroku_nota_escribe(null, null, ''¿verdad?'', %L)', (select id from notas_ep where autor = :A)))->>'mia' = 'true');
update entradas set solo_yo = true where usuario = :B and media_id = 901;
select t_ok('si B lo pone «Solo yo», A no ve su respuesta', jsonb_array_length(t_como(:A, 'select kiroku_notas(901)')->'notas') = 1);
select t_ok('…y B sí (las suyas, siempre)', jsonb_array_length(t_como(:B, 'select kiroku_notas(901)')->'notas') = 2);
update entradas set solo_yo = true where id = :EO;

\echo -- Reacciones
update entradas set estado = 'visto', progreso = 12 where id in (:EV, :EO);
update entradas set solo_yo = false where id = :EV;
select t_ok('B reacciona al visible', t_como(:B, format('select to_jsonb(kiroku_reacciona(%L, ''fuego''))', :EV)) #>> '{}' = 'puesta');
select t_ok('al oculto, no', t_como(:B, format('select to_jsonb(kiroku_reacciona(%L, ''fuego''))', :EO))::text like '%kiroku_reac_falta%');
update entradas set solo_yo = true where id = :EV;
select t_ok('si lo tapa después, B ya no ve las reacciones', jsonb_array_length(t_como(:B, format('select kiroku_reacciones(array[%L]::uuid[])', :EV))) = 0);
select t_ok('…A sí (y quién)', jsonb_array_length(t_como(:A, format('select kiroku_reacciones(array[%L]::uuid[])', :EV))->0->'quien') = 1);
select t_ok('…y no se han borrado (al destaparlo vuelven)', exists (select 1 from reacciones where entrada = :EV));
