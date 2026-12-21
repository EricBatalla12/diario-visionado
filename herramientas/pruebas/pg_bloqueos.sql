-- 1.0 (F y H): reacciones a lo que termina otro, y bloquear. Reaccionar, cambiar,
-- quitar, leer (cuántas, la tuya, quién en lo tuyo), el aviso, limpieza al dejar
-- de estar terminado; bloquear tapa perfil, archivo, comentarios, notas,
-- reacciones, ranking y fotos en los dos sentidos, impide amistad, recomendar e
-- intercambiar, y borra lo que había. Lo lanza pg.sh.
\set QUIET on
\pset format unaligned
\pset tuples_only on
create or replace function t_ok(que text, bien boolean) returns text language sql as $$ select case when coalesce(bien, false) then '✓ ' else '✗ FALLA ' end || que $$;
grant execute on function t_ok(text, boolean) to anon, authenticated;

\set A '''00000000-0000-4000-8000-00000000f101'''
\set B '''00000000-0000-4000-8000-00000000f102'''
\set C '''00000000-0000-4000-8000-00000000f103'''
\set M '''00000000-0000-4000-8000-00000000f109'''
insert into auth.users values (:A), (:B), (:C), (:M);
insert into perfiles (id, alias, ve_archivo, ve_comentarios) values
  (:A, 'bloq_a', 'todos', 'todos'), (:B, 'bloq_b', 'todos', 'todos'), (:C, 'bloq_c', 'todos', 'todos'), (:M, 'bloq_admin', 'todos', 'todos');
insert into admins (usuario) values (:M);
-- A ha terminado 700 (con comentario) y está viendo 701; B ha terminado 700
insert into entradas (usuario, media_id, titulo, tipo, estado, progreso, comentario) values
  (:A, 700, 'Frieren', 'anime', 'visto', 28, 'qué maravilla'), (:A, 701, 'T701', 'anime', 'viendo', 3, ''),
  (:B, 700, 'Frieren', 'anime', 'visto', 28, 'lloré'), (:C, 700, 'Frieren', 'anime', 'viendo', 5, '');
select id as "EA" from entradas where usuario = :A and media_id = 700 \gset
select id as "EA2" from entradas where usuario = :A and media_id = 701 \gset
select id as "EB" from entradas where usuario = :B and media_id = 700 \gset

create or replace function t_como(quien uuid, q text) returns jsonb language plpgsql as $$
declare r jsonb;
begin
  perform set_config('request.jwt.claim.sub', coalesce(quien::text, ''), true);
  perform set_config('role', case when quien is null then 'anon' else 'authenticated' end, true);
  begin execute q into r; exception when others then r := to_jsonb(sqlerrm); end;
  perform set_config('role', 'postgres', true);
  return r;
end $$;
create or replace function t_reac(quien uuid, e uuid, emoji text) returns jsonb language sql as $$
  select t_como(quien, format('select to_jsonb(kiroku_reacciona(%L, %L))', e, emoji)) $$;
create or replace function t_lee(quien uuid, es uuid[]) returns jsonb language sql as $$
  select t_como(quien, format('select kiroku_reacciones(%L::uuid[])', es)) $$;
create or replace function t_de(j jsonb, e uuid) returns jsonb language sql as $$
  select x from jsonb_array_elements(j) x where x->>'entrada' = e::text $$;
create or replace function t_cuenta(quien uuid, q text) returns integer language sql as $$
  select (t_como(quien, format('select to_jsonb(count(*)) from (%s) s', q)))::text::integer $$;

\echo -- Reacciones
select t_ok('B reacciona 🔥 a que A terminó Frieren', t_reac(:B, :'EA', 'fuego') #>> '{}' = 'puesta');
select t_ok('C reacciona 😭', t_reac(:C, :'EA', 'llora') #>> '{}' = 'puesta');
select t_ok('no a lo tuyo', t_reac(:A, :'EA', 'amor')::text like '%kiroku_reac_falta%' or t_reac(:A, :'EA', 'amor')::text like '%reacciones_check%');
select t_ok('no a algo sin terminar', t_reac(:B, :'EA2', 'risa')::text like '%kiroku_reac_falta%');
select t_ok('un emoji que no existe, no', t_reac(:B, :'EA', 'caca')::text like '%kiroku_reac_emoji%');
select t_ok('sin sesión, no', t_reac(null, :'EA', 'fuego')::text like '%permission denied%');
select t_ok('la tabla no se lee directamente', t_como(:A, 'select to_jsonb(count(*)) from reacciones')::text like '%permission denied%');
select t_ok('B cambia la suya a 😂 (sigue siendo una)', t_reac(:B, :'EA', 'risa') #>> '{}' = 'puesta' and (select count(*) from reacciones where usuario = :B) = 1);
select t_ok('C ve las cuentas y la suya, sin quién',
  t_de(t_lee(:C, array[:'EA']::uuid[]), :'EA')->'cuenta' = '{"risa": 1, "llora": 1}'::jsonb
  and t_de(t_lee(:C, array[:'EA']::uuid[]), :'EA')->>'mia' = 'llora' and t_de(t_lee(:C, array[:'EA']::uuid[]), :'EA')->'quien' = 'null'::jsonb);
select t_ok('A, en lo suyo, ve quién', jsonb_array_length(t_de(t_lee(:A, array[:'EA']::uuid[]), :'EA')->'quien') = 2
  and t_de(t_lee(:A, array[:'EA']::uuid[]), :'EA')->'quien'->0->'autor'->>'alias' in ('bloq_b', 'bloq_c'));
select t_ok('sin reacciones, la entrada no sale', t_de(t_lee(:A, array[:'EB']::uuid[]), :'EB') is null);
select t_ok('el aviso: 2 reacciones nuevas a Frieren',
  (t_como(:A, 'select kiroku_reacciones_nuevas(now() - interval ''1 hour'')')->0->>'n')::int = 2
  and t_como(:A, 'select kiroku_reacciones_nuevas(now() - interval ''1 hour'')')->0->>'titulo' = 'Frieren');
select t_ok('…y nada desde ahora', jsonb_array_length(t_como(:A, 'select kiroku_reacciones_nuevas(now() + interval ''1 minute'')')) = 0);
select t_ok('quitar la tuya', t_reac(:C, :'EA', null) #>> '{}' = 'quitada');
select t_ok('…y se va', not exists (select 1 from reacciones where usuario = :C));
update entradas set estado = 'revisto' where id = :'EA';
select t_ok('pasar a Revisto no las borra', exists (select 1 from reacciones where entrada = :'EA'));
update entradas set estado = 'viendo', progreso = 3 where id = :'EA';
select t_ok('volver a Viendo, sí', not exists (select 1 from reacciones where entrada = :'EA'));
update entradas set estado = 'visto', progreso = 28 where id = :'EA';
update perfiles set baneado_hasta = now() + interval '1 day' where id = :C;
select t_ok('un baneado no reacciona', t_reac(:C, :'EA', 'fuego')::text like '%kiroku_baneado%');
update perfiles set baneado_hasta = null where id = :C;
update perfiles set ve_archivo = 'nadie' where id = :A;
select t_ok('si A cierra su archivo, nadie le reacciona', t_reac(:C, :'EA', 'fuego')::text like '%kiroku_reac_falta%');
update perfiles set ve_archivo = 'todos' where id = :A;

\echo -- Bloquear: lo de antes
select t_ok('B vuelve a reaccionar a A y A a B', t_reac(:B, :'EA', 'fuego') #>> '{}' = 'puesta' and t_reac(:A, :'EB', 'amor') #>> '{}' = 'puesta');
insert into amistades (de, para, aceptada) values (:A, :B, now());
-- (el disparador de megusta pone quién da el me gusta con auth.uid())
select set_config('request.jwt.claim.sub', :A::text, false) is not null as x \gset
insert into megusta (entrada, dueno) values (:'EB', :B);
select set_config('request.jwt.claim.sub', :B::text, false) is not null as x \gset
insert into megusta (entrada, dueno) values (:'EA', :A);
select set_config('request.jwt.claim.sub', '', false) is not null as x \gset
insert into recomendaciones (de, para, media_id, media) values (:B, :A, 900, '{}'::jsonb), (:A, :B, 901, '{}'::jsonb);
insert into permisos (dueno, invitado) values (:A, :B);
insert into notas_ep (autor, media_id, episodio, texto) values (:B, 700, 3, 'nota de B'), (:A, 700, 3, 'nota de A');
insert into semana (usuario, lunes, episodios) values (:B, kiroku_lunes(), 5);
update perfiles set creado = now() - interval '60 days' where id = :B;
select t_ok('antes: A ve a B en perfiles, archivo, comentario, notas y ranking',
  t_cuenta(:A, format('select 1 from perfiles where id = %L', :B)) = 1
  and t_cuenta(:A, format('select 1 from entradas_ver where usuario = %L and comentario <> %L', :B, '')) = 1
  and t_como(:A, 'select kiroku_notas(700)')::text like '%nota de B%'
  and t_como(:A, 'select kiroku_semana()')::text like '%bloq_b%');

\echo -- Bloquear
select t_ok('al admin no se le bloquea', t_como(:A, format('select to_jsonb(kiroku_bloquea(%L))', :M))::text like '%kiroku_bloqueo_admin%');
select t_ok('a uno mismo, no', t_como(:A, format('select to_jsonb(kiroku_bloquea(%L))', :A))::text like '%kiroku_bloqueo_quien%');
select t_ok('A bloquea a B', t_como(:A, format('select to_jsonb(kiroku_bloquea(%L))', :B)) #>> '{}' = 'bloqueado');
select t_ok('dos veces, igual', t_como(:A, format('select to_jsonb(kiroku_bloquea(%L))', :B)) #>> '{}' = 'bloqueado');
select t_ok('…y sigue habiendo uno', (select count(*) from bloqueos) = 1);
select t_ok('se borra la amistad, las recomendaciones, los permisos, los me gusta y las reacciones entre los dos',
  not exists (select 1 from amistades where :A in (de, para) and :B in (de, para))
  and not exists (select 1 from recomendaciones where :A in (de, para) and :B in (de, para))
  and not exists (select 1 from permisos where dueno = :A and invitado = :B)
  and not exists (select 1 from megusta where (usuario = :A and dueno = :B) or (usuario = :B and dueno = :A))
  and not exists (select 1 from reacciones where (usuario = :A and dueno = :B) or (usuario = :B and dueno = :A)));
select t_ok('las notas se quedan (solo dejan de verse)', (select count(*) from notas_ep where media_id = 700) = 2);
select t_ok('la tabla de bloqueos no se lee directamente', t_como(:A, 'select to_jsonb(count(*)) from bloqueos')::text like '%permission denied%');

\echo -- Ninguno ve al otro (en los dos sentidos)
select t_ok('A no ve el perfil de B, ni B el de A', t_cuenta(:A, format('select 1 from perfiles where id = %L', :B)) = 0 and t_cuenta(:B, format('select 1 from perfiles where id = %L', :A)) = 0);
select t_ok('…pero sí el suyo y el de C', t_cuenta(:A, format('select 1 from perfiles where id in (%L, %L)', :A, :C)) = 2);
select t_ok('ni su archivo (entradas y entradas_ver)', t_cuenta(:A, format('select 1 from entradas_ver where usuario = %L', :B)) = 0
  and t_cuenta(:B, format('select 1 from entradas where usuario = %L', :A)) = 0);
select t_ok('kiroku_puede_ver da false en los dos sentidos', (t_como(:A, format('select to_jsonb(kiroku_puede_ver(%L))', :B)))::text = 'false' and (t_como(:B, format('select to_jsonb(kiroku_puede_ver(%L))', :A)))::text = 'false');
select t_ok('ni sus notas', t_como(:A, 'select kiroku_notas(700)')::text not like '%nota de B%' and t_como(:B, 'select kiroku_notas(700)')::text not like '%nota de A%');
select t_ok('…y C ve las dos', t_como(:C, 'select kiroku_notas(700)')::text like '%nota de A%' and t_como(:C, 'select kiroku_notas(700)')::text like '%nota de B%');
select t_ok('ni en el ranking', t_como(:A, 'select kiroku_semana()')::text not like '%bloq_b%');
select t_ok('ni su diario', t_como(:A, format('select kiroku_diario(%L, current_date - 30)', :B))::text not like '%media_id%');
select t_ok('no se reaccionan', t_reac(:B, :'EA', 'fuego')::text like '%kiroku_reac_falta%' and t_reac(:A, :'EB', 'fuego')::text like '%kiroku_reac_falta%');
select t_ok('no se dan me gusta', t_como(:B, format('insert into megusta (entrada) values (%L) returning to_jsonb(1)', :'EA'))::text like '%row-level security%');
select t_ok('ni amistad (y no dice que hay un bloqueo)', t_como(:B, format('select to_jsonb(kiroku_pide_amistad(%L))', :A))::text like '%kiroku_amistad_quien%');
select t_ok('ni recomendaciones', t_como(:B, format('insert into recomendaciones (para, media_id, media) values (%L, 902, %L) returning to_jsonb(1)', :A, '{}'))::text ~ 'row-level security|kiroku_recos_no_acepta');
select t_ok('ni intercambios', t_como(:B, format('select to_jsonb(kiroku_propone(%L, 1, 2))', :A))::text like '%kiroku_cambio%');
select t_ok('ni sus fotos', (t_como(:B, format('select to_jsonb(kiroku_ve_fotos(%L))', :A)))::text = 'false');
-- C, que no tiene nada que ver, ve a los dos como siempre
select t_ok('C ve a los dos', t_cuenta(:C, format('select 1 from perfiles where id in (%L, %L)', :A, :B)) = 2
  and t_cuenta(:C, format('select 1 from entradas_ver where usuario in (%L, %L)', :A, :B)) >= 3);
select t_ok('A ve a quién ha bloqueado', t_como(:A, 'select kiroku_bloqueados()')->0->>'alias' = 'bloq_b');
select t_ok('B no ve que le han bloqueado', jsonb_array_length(t_como(:B, 'select kiroku_bloqueados()')) = 0);

\echo -- Desbloquear
select t_como(:B, format('select to_jsonb(kiroku_desbloquea(%L))', :A)) is not null as x \gset
select t_ok('B no puede quitar el bloqueo de A', exists (select 1 from bloqueos));
select t_ok('A desbloquea', t_como(:A, format('select to_jsonb(kiroku_desbloquea(%L))', :B)) #>> '{}' = 'desbloqueado');
select t_ok('…y ya no hay bloqueo', not exists (select 1 from bloqueos));
select t_ok('y vuelven a verse (la amistad no vuelve)', t_cuenta(:A, format('select 1 from perfiles where id = %L', :B)) = 1
  and t_cuenta(:B, format('select 1 from entradas_ver where usuario = %L', :A)) = 2
  and not exists (select 1 from amistades where :A in (de, para) and :B in (de, para)));
select t_ok('B ahora sí puede pedirle amistad', t_como(:B, format('select to_jsonb(kiroku_pide_amistad(%L))', :A)) #>> '{}' = 'pedida');

\echo -- Cascada
delete from auth.users where id = :B;
select t_ok('al borrar la cuenta de B se van sus reacciones', not exists (select 1 from reacciones where usuario = :B or dueno = :B));
