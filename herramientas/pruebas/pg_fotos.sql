-- 0.9.3: fotos de eventos (tabla, tope de 3, privacidad y reglas de Storage).
-- Cada línea «✓/✗» la imprime la propia prueba.
\set QUIET on
\pset format unaligned
\pset tuples_only on
create or replace function t_ok(que text, bien boolean) returns text language sql as $$ select case when bien then '✓ ' else '✗ FALLA ' end || que $$;
create or replace function t_err(q text) returns text language plpgsql as $$ begin execute q; return 'bien'; exception when others then return sqlerrm; end $$;
grant execute on function t_ok(text, boolean), t_err(text) to anon, authenticated;
\set A '''00000000-0000-4000-8000-0000000000a1'''
\set B '''00000000-0000-4000-8000-0000000000b1'''
\set C '''00000000-0000-4000-8000-0000000000c1'''
insert into auth.users values (:A), (:B), (:C);
insert into perfiles (id, alias, privado) values (:A, 'afotos', true), (:B, 'bfotos', false), (:C, 'cfotos', false);
insert into permisos (dueno, invitado) values (:A, :B);
\echo -- Subir (fichero + fila) y el tope de 3
set role authenticated; set request.jwt.claim.sub = :A;
select t_ok('A sube a su carpeta', t_err(format($q$insert into storage.objects (bucket_id, name) values ('fotos', %L)$q$, :A || '/11111111-1111-4111-8111-000000000001.webp')) = 'bien');
select t_ok('…y pone la fila', t_err(format($q$insert into fotos (ruta, pie, ancho, alto) values (%L, 'Salón del manga', 1200, 900)$q$, :A || '/11111111-1111-4111-8111-000000000001.webp')) = 'bien');
select t_ok('a la carpeta de otro, no (fichero)', t_err(format($q$insert into storage.objects (bucket_id, name) values ('fotos', %L)$q$, :B || '/11111111-1111-4111-8111-000000000009.webp')) like '%row-level security%');
select t_ok('a la carpeta de otro, no (fila)', t_err(format($q$insert into fotos (ruta) values (%L)$q$, :B || '/11111111-1111-4111-8111-000000000009.webp')) <> 'bien');
select t_ok('otra extensión, no', t_err(format($q$insert into storage.objects (bucket_id, name) values ('fotos', %L)$q$, :A || '/11111111-1111-4111-8111-000000000002.png')) like '%row-level security%');
select t_ok('otro cajón, no', t_err(format($q$insert into storage.objects (bucket_id, name) values ('avatars', %L)$q$, :A || '/x.webp')) <> 'bien');
select t_ok('pie de más de 140, no', t_err(format($q$insert into fotos (ruta, pie) values (%L, %L)$q$, :A || '/11111111-1111-4111-8111-000000000002.webp', repeat('x', 141))) like '%fotos_pie_check%');
insert into storage.objects (bucket_id, name) values ('fotos', :A || '/11111111-1111-4111-8111-000000000002.webp'), ('fotos', :A || '/11111111-1111-4111-8111-000000000003.webp');
insert into fotos (ruta) values (:A || '/11111111-1111-4111-8111-000000000002.webp'), (:A || '/11111111-1111-4111-8111-000000000003.webp');
select t_ok('la cuarta foto, no (fila)', t_err(format($q$insert into fotos (ruta) values (%L)$q$, :A || '/11111111-1111-4111-8111-000000000004.webp')) like '%kiroku_fotos_tope%');
select t_ok('el cuarto fichero, no', t_err(format($q$insert into storage.objects (bucket_id, name) values ('fotos', %L)$q$, :A || '/11111111-1111-4111-8111-000000000004.webp')) like '%row-level security%');
select t_err($q$update fotos set pie = 'Con Kai' where ruta like '%01.webp'$q$) as r \gset
select t_ok('cambiar el pie, sí', :'r' = 'bien' and (select pie from fotos where ruta like '%01.webp') = 'Con Kai');
select t_ok('cambiar la ruta, no', t_err($q$update fotos set ruta = 'x' where ruta like '%01.webp'$q$) like '%permission denied%');
\echo -- Quién las ve (A tiene el archivo privado y deja ver a B)
set request.jwt.claim.sub = :B;
select t_ok('archivo (lo de serie): B, con permiso, las ve', (select count(*) from fotos where usuario = :A) = 3 and (select count(*) from storage.objects where bucket_id = 'fotos' and name like :A || '/%') = 3);
set request.jwt.claim.sub = :C;
select t_ok('archivo: C, sin permiso, no ve ni filas ni ficheros', (select count(*) from fotos where usuario = :A) = 0 and (select count(*) from storage.objects where name like :A || '/%') = 0);
set request.jwt.claim.sub = :A; update perfiles set fotos_ve = 'todos' where id = :A;
set request.jwt.claim.sub = :C;
select t_ok('todos: C las ve aunque el archivo sea privado', (select count(*) from fotos where usuario = :A) = 3 and (select count(*) from storage.objects where name like :A || '/%') = 3);
select t_ok('C no puede borrar las de A', t_err(format($q$delete from fotos where usuario = %L$q$, :A)) = 'bien' and (select count(*) from fotos where usuario = :A) = 3);
set request.jwt.claim.sub = :A; update perfiles set fotos_ve = 'nadie' where id = :A;
set request.jwt.claim.sub = :B;
select t_ok('nadie: ni B con permiso', (select count(*) from fotos where usuario = :A) = 0 and (select count(*) from storage.objects where name like :A || '/%') = 0);
set request.jwt.claim.sub = :A;
select t_ok('nadie: A sí ve las suyas', (select count(*) from fotos where usuario = :A) = 3);
select t_ok('un valor raro de fotos_ve, no', t_err($q$update perfiles set fotos_ve = 'raro' where id = auth.uid()$q$) like '%perfiles_fotos_ve_check%');
reset role; set role anon; set request.jwt.claim.sub = '';
select t_ok('sin sesión, nada', t_err('select count(*) from fotos') like '%permission denied%');
reset role;
\echo -- Borrar y el perfil
set role authenticated; set request.jwt.claim.sub = :A;
delete from storage.objects where name like '%03.webp'; delete from fotos where ruta like '%03.webp';
select t_ok('A borra una y vuelve a poder subir', t_err(format($q$insert into storage.objects (bucket_id, name) values ('fotos', %L)$q$, :A || '/11111111-1111-4111-8111-000000000005.webp')) = 'bien'
  and t_err(format($q$insert into fotos (ruta) values (%L)$q$, :A || '/11111111-1111-4111-8111-000000000005.webp')) = 'bien');
reset role;
delete from perfiles where id = :A;
select t_ok('borrar el perfil borra las filas', not exists (select 1 from fotos where usuario = :A));
select t_ok('el cajón es privado y solo admite WebP o JPEG', (select not public and allowed_mime_types = array['image/webp', 'image/jpeg'] and file_size_limit = 614400 from storage.buckets where id = 'fotos'));
select t_ok('las internas, cerradas', has_function_privilege('authenticated', 'public.kiroku_tope_fotos()', 'execute') = false);
