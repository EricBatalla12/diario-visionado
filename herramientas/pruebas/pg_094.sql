-- 0.9.4 «Amigos»: privacidad por amistad, comentarios cerrados, me gusta,
-- reportes, admin, avisos, baneos y el paso de las listas de antes.
-- Lo lanza pg.sh (que copia supabase/ en /kiroku-supabase del contenedor).
-- Cada línea «✓/✗» la imprime la propia prueba.
\set QUIET on
\pset format unaligned
\pset tuples_only on
create or replace function t_ok(que text, bien boolean) returns text language sql as $$ select case when coalesce(bien, false) then '✓ ' else '✗ FALLA ' end || que $$;
create or replace function t_err(q text) returns text language plpgsql as $$ begin execute q; return 'bien'; exception when others then return sqlerrm; end $$;
create or replace function t_uno(q text) returns text language plpgsql as $$ declare r text; begin execute q into r; return r; exception when others then return 'ERR ' || sqlerrm; end $$;
grant execute on function t_ok(text, boolean), t_err(text), t_uno(text) to anon, authenticated;
\set A '''00000000-0000-4000-8000-0000000094a1'''
\set B '''00000000-0000-4000-8000-0000000094b1'''
\set C '''00000000-0000-4000-8000-0000000094c1'''
\set D '''00000000-0000-4000-8000-0000000094d1'''
\set EA '''10000000-0000-4000-8000-0000000094a1'''
\set EB '''10000000-0000-4000-8000-0000000094b1'''
\set EC '''10000000-0000-4000-8000-0000000094c1'''
\set ED '''10000000-0000-4000-8000-0000000094d1'''
insert into auth.users values (:A), (:B), (:C), (:D);
insert into perfiles (id, alias) values (:A, 'a094'), (:B, 'b094'), (:C, 'c094'), (:D, 'd094');
insert into admins (usuario) values (:A);
insert into entradas (id, usuario, titulo, estado, comentario) values
  (:EA, :A, 'Frieren', 'visto', 'De A: lo mejor del año'), (:EB, :B, 'Bebop', 'visto', 'De B: el final me rompió'),
  (:EC, :C, 'Mushishi', 'visto', 'De C: calma'), (:ED, :D, 'Monster', 'visto', 'De D: Johan era su hermano');

\echo -- Ajustes: privado y ve_archivo van a la par (la web vieja escribe privado)
update perfiles set privado = true where id = :B;
select t_ok('privado = true → ve_archivo amigos', (select ve_archivo from perfiles where id = :B) = 'amigos');
update perfiles set ve_archivo = 'nadie' where id = :B;
select t_ok('ve_archivo nadie → privado', (select privado from perfiles where id = :B));
update perfiles set ve_archivo = 'todos' where id = :B;
select t_ok('ve_archivo todos → no privado', not (select privado from perfiles where id = :B));
update perfiles set ve_archivo = 'amigos' where id = :B;
update perfiles set ve_archivo = 'nadie' where id = :C;
update perfiles set ve_comentarios = 'amigos' where id = :D;
select t_ok('valor desconocido, no', t_err($q$update perfiles set ve_archivo = 'casi' where alias = 'a094'$q$) like '%perfiles_ve_archivo_check%');
set role authenticated; set request.jwt.claim.sub = :A;
select t_ok('cada uno cambia sus ajustes', t_err($q$update perfiles set ve_comentarios = 'amigos', normas = now() where alias = 'a094'$q$) = 'bien');
select t_ok('…pero no el baneo', t_err($q$update perfiles set baneado_hasta = null where alias = 'a094'$q$) like '%permission denied%');
update perfiles set ve_comentarios = 'todos' where id = :A;
reset role;

\echo -- Amigos
set role authenticated; set request.jwt.claim.sub = :A;
select t_ok('A pide a B', public.kiroku_pide_amistad(:B) = 'pedida');
select t_ok('pedirla otra vez no duplica', public.kiroku_pide_amistad(:B) = 'pedida' and (select count(*) from amistades) = 1);
select t_ok('no se crean a mano', t_err(format($q$insert into amistades (de, para) values (%L, %L)$q$, :A, :C)) like '%permission denied%');
select t_ok('no se aceptan a mano', t_err($q$update amistades set aceptada = now()$q$) like '%permission denied%');
select t_ok('a uno mismo, no', t_err(format('select kiroku_pide_amistad(%L)', :A)) like '%kiroku_amistad_quien%');
select t_ok('aún no ve el archivo de B (amigos)', not exists (select 1 from entradas where usuario = :B));
set request.jwt.claim.sub = :C;
select t_ok('C no ve la solicitud de A a B', not exists (select 1 from amistades));
select t_ok('C no la puede aceptar', t_err(format('select kiroku_acepta_amistad(%L)', :A)) like '%kiroku_amistad_id%');
set request.jwt.claim.sub = :B;
select t_ok('B la ve', exists (select 1 from amistades where de = :A and para = :B and aceptada is null));
select t_ok('B la acepta', public.kiroku_acepta_amistad(:A) = 'amigos');
set request.jwt.claim.sub = :A;
select t_ok('ahora A ve el archivo de B', exists (select 1 from entradas where usuario = :B) and public.kiroku_puede_ver(:B));
select t_ok('…y su comentario (vista)', (select comentario from entradas_ver where id = :EB) = 'De B: el final me rompió');
select t_ok('nadie ve el archivo de C (nadie)', not exists (select 1 from entradas where usuario = :C) and not public.kiroku_puede_ver(:C));
set request.jwt.claim.sub = :C;
select t_ok('C no ve el archivo de B', not exists (select 1 from entradas_ver where usuario = :B));
set request.jwt.claim.sub = :D;
select public.kiroku_pide_amistad(:C) is not null as x \gset
set request.jwt.claim.sub = :C;
select t_ok('C pide a D, que ya se la había pedido → amigos', public.kiroku_pide_amistad(:D) = 'amigos');
select t_err(format('delete from amistades where (de = %L and para = %L) or (de = %L and para = %L)', :C, :D, :D, :C)) as r \gset
select t_ok('C deja de ser amiga de D', :'r' = 'bien' and not exists (select 1 from amistades));
reset role;

\echo -- Comentarios cerrados
set role authenticated; set request.jwt.claim.sub = :C;
select t_ok('leer entradas.comentario directamente, no', t_err($q$select comentario from entradas limit 1$q$) like '%permission denied%');
select t_ok('el resto de columnas, sí', t_err($q$select id, titulo, nota from entradas limit 1$q$) = 'bien');
select t_ok('D (comentarios: amigos) sale sin comentario para C', (select comentario from entradas_ver where id = :ED) = '');
select t_ok('…pero su entrada sí sale', exists (select 1 from entradas_ver where id = :ED));
select t_ok('A (todos) sale con comentario', (select comentario from entradas_ver where id = :EA) = 'De A: lo mejor del año');
select t_ok('los tuyos, siempre', (select comentario from entradas_ver where id = :EC) = 'De C: calma');
select t_ok('el upsert directo ya no vale', t_err(format($q$insert into entradas (id, titulo) values (%L, 'x') on conflict (id) do update set titulo = excluded.titulo$q$, :EC)) like '%permission denied%');
select t_err(format($q$select * from kiroku_guarda(jsonb_build_array(jsonb_build_object('id', %L, 'titulo', 'Mushishi', 'estado', 'visto', 'nota', 9.5, 'comentario', 'De C: muy calma')))$q$, :EC)) as r \gset
select t_ok('kiroku_guarda cambia lo tuyo', :'r' = 'bien' and (select nota from entradas where id = :EC) = 9.5 and (select comentario from entradas_ver where id = :EC) = 'De C: muy calma');
select count(*) as n from kiroku_guarda(jsonb_build_array(jsonb_build_object('titulo', 'Nueva de C', 'estado', 'pendiente'))) \gset
select t_ok('…y devuelve id y editado', :n = 1 and exists (select 1 from entradas where titulo = 'Nueva de C' and usuario = :C));
select t_ok('…pero no lo de otro con el mismo id', (select count(*) from kiroku_guarda(jsonb_build_array(jsonb_build_object('id', :EA, 'titulo', 'Robado')))) = 0);
reset role;
select t_ok('…(la de A sigue igual)', (select titulo from entradas where id = :EA) = 'Frieren');
set role authenticated; set request.jwt.claim.sub = :C;
select t_err(format($q$select * from kiroku_guarda(jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'usuario', %L, 'titulo', 'Suplantada')))$q$, :A)) as r \gset
select t_ok('kiroku_guarda no deja poner usuario de otro', :'r' = 'bien' and not exists (select 1 from entradas_ver where titulo = 'Suplantada' and usuario = :A));
select t_err(format($q$select * from kiroku_guarda(jsonb_build_array(jsonb_build_object('id', %L, 'titulo', 'Mushishi', 'oculto', true, 'comentario', 'De C: muy calma')))$q$, :EC)) as r \gset
select t_ok('…ni ocultar ni mostrar a mano', :'r' = 'bien' and not (select oculto from entradas_ver where id = :EC));
select t_ok('comentario de más de 600, no', t_err(format($q$select * from kiroku_guarda(jsonb_build_array(jsonb_build_object('id', %L, 'titulo', 'Mushishi', 'comentario', repeat('x', 601))))$q$, :EC)) like '%entradas_comentario_check%');
select t_ok('más de 200 filas de golpe, no', t_err($q$select * from kiroku_guarda((select jsonb_agg(jsonb_build_object('titulo', 't' || i)) from generate_series(1, 201) i))$q$) like '%kiroku_guarda%');
select t_err($q$delete from entradas where titulo = 'Nueva de C'$q$) as r \gset
select t_ok('borrar lo tuyo sigue igual', :'r' = 'bien' and not exists (select 1 from entradas where titulo = 'Nueva de C'));
reset role;
set role anon; set request.jwt.claim.sub = '';
select t_ok('sin sesión, ni la vista', t_err($q$select 1 from entradas_ver$q$) like '%permission denied%');
select t_ok('…ni guardar', t_err($q$select * from kiroku_guarda('[]')$q$) like '%permission denied%');
reset role;

\echo -- Me gusta
set role authenticated; set request.jwt.claim.sub = :A;
select t_ok('A da me gusta al comentario de B (amigos)', t_err(format('insert into megusta (entrada) values (%L)', :EB)) = 'bien');
select t_ok('dos veces, no', t_err(format('insert into megusta (entrada) values (%L)', :EB)) like '%duplicate key%');
select t_ok('al tuyo, no', t_err(format('insert into megusta (entrada) values (%L)', :EA)) like '%row-level security%');
select t_ok('el dueño lo pone la base de datos', t_err(format('insert into megusta (entrada, dueno) values (%L, %L)', :EC, :A)) like '%permission denied%');
select t_ok('al de D (solo amigos), no', t_err(format('insert into megusta (entrada) values (%L)', :ED)) like '%row-level security%');
set request.jwt.claim.sub = :B;
select t_ok('B ve quién le dio me gusta', (select count(*) from megusta where entrada = :EB and usuario = :A and dueno = :B) = 1);
set request.jwt.claim.sub = :C;
select t_ok('C no ve los me gusta de B (no ve su archivo)', not exists (select 1 from megusta));
select t_ok('…ni le puede dar', t_err(format('insert into megusta (entrada) values (%L)', :EB)) like '%row-level security%');
select t_ok('C da me gusta al de A', t_err(format('insert into megusta (entrada) values (%L)', :EA)) = 'bien');
set request.jwt.claim.sub = :A;
select t_err(format('delete from megusta where entrada = %L', :EB)) as r \gset
select t_ok('A quita su me gusta', :'r' = 'bien' and not exists (select 1 from megusta where entrada = :EB));
select t_err(format('delete from megusta where entrada = %L', :EA)) as r \gset
select t_ok('…y no el de otro', :'r' = 'bien' and exists (select 1 from megusta where entrada = :EA));
select t_err(format($q$select * from kiroku_guarda(jsonb_build_array(jsonb_build_object('id', %L, 'titulo', 'Frieren', 'estado', 'visto', 'comentario', '')))$q$, :EA)) as r \gset
select t_ok('si A borra el comentario, se van sus me gusta', :'r' = 'bien' and not exists (select 1 from megusta where entrada = :EA));
select * from kiroku_guarda(jsonb_build_array(jsonb_build_object('id', :EA, 'titulo', 'Frieren', 'estado', 'visto', 'comentario', 'De A: lo mejor del año'))) \gset
reset role;

\echo -- Reportes y admin
set role authenticated; set request.jwt.claim.sub = :C;
select t_ok('C reporta el comentario de A', public.kiroku_reporta(:EA) = 'hecho');
select t_ok('otra vez → ya', public.kiroku_reporta(:EA) = 'ya');
select t_ok('el de D (no lo ve), no', t_err(format('select kiroku_reporta(%L)', :ED)) like '%kiroku_reporte_id%');
select t_ok('el tuyo, no', t_err(format('select kiroku_reporta(%L)', :EC)) like '%kiroku_reporte_id%');
select t_ok('a mano, no', t_err(format($q$insert into reportes (entrada, autor, texto) values (%L, %L, 'x')$q$, :EA, :A)) like '%permission denied%');
select t_ok('C ve su reporte', (select count(*) from reportes) = 1);
select t_ok('C no es admin', not public.kiroku_soy_admin() and public.kiroku_reportes_abiertos() = 0);
select t_ok('…ni lee los reportes', t_err('select kiroku_reportes()') like '%kiroku_admin%');
select t_ok('…ni modera', t_err(format($q$select kiroku_modera(%L, 'oculta')$q$, :EA)) like '%kiroku_admin%');
select t_ok('…ni se hace admin', t_err(format('insert into admins values (%L)', :C)) like '%permission denied%');
set request.jwt.claim.sub = :A;
select t_ok('A (el reportado) no ve el reporte', not exists (select 1 from reportes));
select t_ok('A es admin y ve 1 abierto', public.kiroku_soy_admin() and public.kiroku_reportes_abiertos() = 1);
select t_ok('kiroku_reportes da el texto y quién', (select kiroku_reportes()->'reportes'->0->>'texto') = 'De A: lo mejor del año'
  and (select kiroku_reportes()->'reportes'->0->'quienes'->0->>'alias') = 'c094' and (select (kiroku_reportes()->'reportes'->0->>'n')::int) = 1);
select editado as antes from entradas where id = :EA \gset
select t_ok('A oculta (su propio comentario, de prueba)', public.kiroku_modera(:EA, 'oculta') = 'hecho');
select t_ok('…se cierran sus reportes', public.kiroku_reportes_abiertos() = 0);
select t_ok('…el dueño lo ve marcado como oculto', (select oculto from entradas_ver where id = :EA) and (select comentario from entradas_ver where id = :EA) <> '');
select t_ok('…y le llega un aviso', (select tipo from avisos where para = :A) = 'oculto');
select t_ok('…ocultar no cambia «editado»', (select editado from entradas where id = :EA) = :'antes');
set request.jwt.claim.sub = :C;
select t_ok('C ya no lo ve', (select comentario from entradas_ver where id = :EA) = '');
select t_ok('…ni lo puede reportar otra vez', t_err(format('select kiroku_reporta(%L)', :EA)) like '%kiroku_reporte_id%');
select t_ok('C no ve los avisos de A', not exists (select 1 from avisos));
set request.jwt.claim.sub = :A;
select t_err(format($q$select * from kiroku_guarda(jsonb_build_array(jsonb_build_object('id', %L, 'titulo', 'Frieren', 'estado', 'visto', 'comentario', 'De A: sin spoilers')))$q$, :EA)) as r \gset
select t_ok('A lo reescribe y vuelve a verse', :'r' = 'bien' and not (select oculto from entradas where id = :EA));
select t_err('delete from avisos') as r \gset
select t_ok('A borra su aviso («Entendido»)', :'r' = 'bien' and not exists (select 1 from avisos));
reset role;

\echo -- Baneo
set role authenticated; set request.jwt.claim.sub = :A;
select t_ok('A es amigo de D para verlo', public.kiroku_pide_amistad(:D) = 'pedida');
set request.jwt.claim.sub = :D;
select public.kiroku_acepta_amistad(:A) as x \gset
set request.jwt.claim.sub = :A;
select t_ok('A ve el comentario de D (amigos)', (select comentario from entradas_ver where id = :ED) = 'De D: Johan era su hermano');
reset role;
-- B no ve el archivo de D (todos) sí; D tiene comentarios «amigos»: B no los ve. Lo reporta A.
set role authenticated; set request.jwt.claim.sub = :A;
select t_ok('A reporta el de D', public.kiroku_reporta(:ED) = 'hecho');
select t_ok('no te puedes banear', t_err(format($q$select kiroku_modera(%L, 'banea', null, 7)$q$, :EA)) <> 'bien');
select t_ok('A banea a D 7 días', public.kiroku_modera(:ED, 'banea', 'Spoiler gordo de Monster', 7) = 'hecho');
select t_ok('…sale en la lista de baneados', (select jsonb_array_length(kiroku_reportes()->'baneados')) = 1);
select t_ok('…sus comentarios no se ven (ni a amigos)', (select comentario from entradas_ver where id = :ED) = '');
set request.jwt.claim.sub = :D;
select t_ok('D tiene un aviso de baneo con fecha', (select tipo = 'baneo' and hasta > now() + interval '6 days' from avisos));
select t_ok('D no puede escribir comentarios', t_err(format($q$select * from kiroku_guarda(jsonb_build_array(jsonb_build_object('id', %L, 'titulo', 'Monster', 'estado', 'visto', 'comentario', 'Otra vez')))$q$, :ED)) like '%kiroku_baneado%');
select t_ok('…ni nuevos', t_err($q$select * from kiroku_guarda(jsonb_build_array(jsonb_build_object('titulo', 'Pluto', 'comentario', 'hola')))$q$) like '%kiroku_baneado%');
select t_ok('…pero sí guardar sin comentario', t_err($q$select * from kiroku_guarda(jsonb_build_array(jsonb_build_object('titulo', 'Pluto', 'estado', 'pendiente')))$q$) = 'bien');
select t_ok('…y borrar el suyo', t_err(format($q$select * from kiroku_guarda(jsonb_build_array(jsonb_build_object('id', %L, 'titulo', 'Monster', 'estado', 'visto', 'comentario', '')))$q$, :ED)) = 'bien');
select t_ok('D no puede recomendar', t_err(format($q$insert into recomendaciones (para, media_id, media) values (%L, 1, '{}')$q$, :A)) like '%kiroku_baneado%');
select t_ok('…ni pedir amistad', t_err(format('select kiroku_pide_amistad(%L)', :B)) like '%kiroku_baneado%');
select t_ok('…ni dar me gusta', t_err(format('insert into megusta (entrada) values (%L)', :EA)) like '%kiroku_baneado%');
select t_ok('…ni reportar', t_err(format('select kiroku_reporta(%L)', :EA)) like '%kiroku_baneado%');
set request.jwt.claim.sub = :A;
select t_ok('A quita el baneo', public.kiroku_desbanea(:D) = 'hecho');
select t_ok('…y ya no lo está', (select baneado_hasta from perfiles where id = :D) is null);
set request.jwt.claim.sub = :D;
select t_ok('D vuelve a escribir', t_err(format($q$select * from kiroku_guarda(jsonb_build_array(jsonb_build_object('id', %L, 'titulo', 'Monster', 'estado', 'visto', 'comentario', 'Sin destripar')))$q$, :ED)) = 'bien');
reset role;
set role authenticated; set request.jwt.claim.sub = :A;
select public.kiroku_reporta(:ED) as x \gset
select t_ok('baneo «para siempre» con 0 días', public.kiroku_modera(:ED, 'banea', null, 0) = 'hecho'
  and true);
select t_ok('…hasta = infinity', (select baneado_hasta = 'infinity'::timestamptz from perfiles where id = :D));
select public.kiroku_desbanea(:D) as x \gset
reset role;
set role authenticated; set request.jwt.claim.sub = :C;
select public.kiroku_reporta(:EA) as x \gset
set request.jwt.claim.sub = :A;
select public.kiroku_modera(:EA, 'avisa', 'Cuidado') as r \gset
select t_ok('A avisa (oculta y avisa)', :'r' = 'hecho' and (select tipo from avisos where para = :A) = 'aviso' and (select oculto from entradas_ver where id = :EA));
select t_ok('descartar sin reportes no falla', public.kiroku_modera(:EA, 'descarta') = 'hecho');
reset role;

\echo -- Recomendaciones y fotos con amigos
update perfiles set recibe_recos = 'amigos', fotos_ve = 'amigos' where id = :B;
set role authenticated; set request.jwt.claim.sub = :C;
select t_ok('C (no amiga) no recomienda a B', t_err(format($q$insert into recomendaciones (para, media_id, media) values (%L, 2, '{}')$q$, :B)) like '%kiroku_recos_no_acepta%');
select t_ok('C no ve las fotos de B', not public.kiroku_ve_fotos(:B));
set request.jwt.claim.sub = :A;
select t_ok('A (amigo) sí recomienda a B', t_err(format($q$insert into recomendaciones (para, media_id, media) values (%L, 2, '{}')$q$, :B)) = 'bien');
select t_ok('…y ve sus fotos', public.kiroku_ve_fotos(:B));
reset role;

\echo -- Las listas de antes pasan a solicitudes
delete from amistades;
update perfiles set ve_archivo = 'amigos', recibe_recos = 'lista' where id = :B;
insert into permisos (dueno, invitado) values (:B, :C);
insert into permisos_reco (dueno, autorizado) values (:B, :D), (:D, :B);
set role authenticated; set request.jwt.claim.sub = :C;
select t_ok('antes: C ve a B por el permiso viejo', public.kiroku_puede_ver(:B));
reset role;
set client_min_messages = warning;
\o /dev/null
-- La vista de ahora tiene más columnas (1.0: solo_yo) y una vista no deja quitarlas
drop view if exists public.entradas_ver;
\i /kiroku-supabase/migraciones/2026-12-10-amigos.sql
\o
select t_ok('recibe_recos lista → amigos', (select recibe_recos from perfiles where id = :B) = 'amigos');
select t_ok('el permiso B→C es una solicitud de B a C', exists (select 1 from amistades where de = :B and para = :C and aceptada is null));
select t_ok('…y el permiso viejo sigue', exists (select 1 from permisos where dueno = :B and invitado = :C));
select t_ok('B y D se dejaban los dos: amigos ya', exists (select 1 from amistades where aceptada is not null and :B in (de, para) and :D in (de, para)));
select t_ok('…y sus permisos viejos se han ido', not exists (select 1 from permisos_reco));
set role authenticated; set request.jwt.claim.sub = :C;
select t_ok('mientras, C sigue viendo a B', public.kiroku_puede_ver(:B) and exists (select 1 from entradas_ver where usuario = :B));
select t_ok('C rechaza la solicitud', t_err(format('delete from amistades where de = %L and para = %L', :B, :C)) = 'bien');
select t_ok('…y deja de ver a B', not public.kiroku_puede_ver(:B) and not exists (select 1 from entradas_ver where usuario = :B));
reset role;
select t_ok('…porque el permiso viejo se ha borrado', not exists (select 1 from permisos));
select t_ok('volver a ejecutar no crea más', (select count(*) from amistades) = 1);
set client_min_messages = warning;
\o /dev/null
-- La vista de ahora tiene más columnas (1.0: solo_yo) y una vista no deja quitarlas
drop view if exists public.entradas_ver;
\i /kiroku-supabase/migraciones/2026-12-10-amigos.sql
\o
select t_ok('…(después de otra vez)', (select count(*) from amistades) = 1);

\echo -- Sin sesión
set role anon; set request.jwt.claim.sub = '';
select t_ok('sin sesión, nada de amistades', t_err('select 1 from amistades') like '%permission denied%');
select t_ok('…ni me gusta', t_err('select 1 from megusta') like '%permission denied%');
select t_ok('…ni pedir amistad', t_err(format('select kiroku_pide_amistad(%L)', :A)) like '%permission denied%');
reset role;

