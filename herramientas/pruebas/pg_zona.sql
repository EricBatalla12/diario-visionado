-- 0.9.8: funciones por usuario y zona +18. Lo lanza pg.sh; cada línea «✓/✗»
-- la imprime la propia prueba.
\set QUIET on
\pset format unaligned
\pset tuples_only on
create or replace function t_ok(que text, bien boolean) returns text language sql as $$ select case when coalesce(bien, false) then '✓ ' else '✗ FALLA ' end || que $$;
create or replace function t_err(q text) returns text language plpgsql as $$ begin execute q; return 'bien'; exception when others then return sqlerrm; end $$;
grant execute on function t_ok(text, boolean), t_err(text) to anon, authenticated;
\set A '''00000000-0000-4000-8000-0000000098a1'''
\set B '''00000000-0000-4000-8000-0000000098b1'''
\set C '''00000000-0000-4000-8000-0000000098c1'''
\set D '''00000000-0000-4000-8000-0000000098d1'''
insert into auth.users values (:A), (:B), (:C), (:D);
insert into perfiles (id, alias) values (:A, 'z_admin'), (:B, 'z_b'), (:C, 'z_c'), (:D, 'z_d');
insert into admins (usuario) values (:A);

\echo -- Sin la función no hay zona
set role authenticated; set request.jwt.claim.sub = :B;
select t_ok('sin la función no se puede añadir nada', t_err($$insert into adulto_entradas (titulo) values ('Uno')$$) like '%row-level security%');
select t_ok('ni dar permiso', t_err(format('insert into adulto_permisos (invitado) values (%L)', '00000000-0000-4000-8000-0000000098c1')) like '%row-level security%');
select t_ok('ni guardar ajustes', t_err($$insert into adulto_ajustes (velo) values (false)$$) like '%row-level security%');
select t_ok('nadie se da la función a sí mismo', t_err(format('select kiroku_funcion(%L, ''adulto'', true)', '00000000-0000-4000-8000-0000000098b1')) like 'kiroku_admin%');
select t_ok('ni la escribe en la tabla', t_err(format('insert into funciones (usuario, funcion) values (%L, ''adulto'')', '00000000-0000-4000-8000-0000000098b1')) like '%permission denied%');
select t_ok('kiroku_zona_lee(yo) sin la función = false', not kiroku_zona_lee(:B));

\echo -- El admin la da
set request.jwt.claim.sub = :A;
select t_ok('el admin da la zona a B', kiroku_funcion(:B, 'adulto', true) = 'hecho');
select t_ok('y a C', kiroku_funcion(:C, 'adulto', true) = 'hecho');
select t_ok('dos veces no falla', kiroku_funcion(:C, 'adulto', true) = 'hecho');
select t_ok('una función inventada, no', t_err(format('select kiroku_funcion(%L, ''otra'', true)', '00000000-0000-4000-8000-0000000098d1')) like 'kiroku_funcion%');
select t_ok('el admin ve las de todos', (select count(*) from funciones) = 2);

\echo -- B con su zona
set request.jwt.claim.sub = :B;
select t_ok('B ve solo la suya en funciones', (select count(*) from funciones) = 1 and (select usuario from funciones) = :B);
select t_ok('B añade un título', t_err($$insert into adulto_entradas (media_id, titulo, estado, nota, comentario) values (501, 'Uno', 'visto', 8.5, 'Me gustó')$$) = 'bien');
select t_ok('y otro', t_err($$insert into adulto_entradas (media_id, titulo, estado) values (502, 'Dos', 'viendo')$$) = 'bien');
select t_ok('no puede añadir a nombre de otro', t_err(format('insert into adulto_entradas (usuario, titulo) values (%L, ''Ajeno'')', '00000000-0000-4000-8000-0000000098c1')) like '%row-level security%');
select t_ok('lee sus 2 títulos', (select count(*) from adulto_entradas) = 2);
select t_ok('cambia una nota', t_err($$update adulto_entradas set nota = 9 where media_id = 501$$) = 'bien');
select t_ok('…(cambiada)', (select nota from adulto_entradas where media_id = 501) = 9);
select t_ok('confirma la edad y quita el velo', t_err($$insert into adulto_ajustes (edad, velo) values (now(), false)$$) = 'bien');
select t_ok('tipo «serie» no vale en la zona', t_err($$insert into adulto_entradas (titulo, tipo) values ('Tres', 'serie')$$) like '%check%');
select t_ok('nada de la zona en entradas', (select count(*) from entradas where usuario = :B) = 0);

\echo -- Los demás no la ven
set request.jwt.claim.sub = :C;
select t_ok('C (con la función) no ve la zona de B sin permiso', (select count(*) from adulto_entradas) = 0);
select t_ok('kiroku_zona_lee(B) para C = false', not kiroku_zona_lee(:B));
select t_ok('C no ve los ajustes de B', (select count(*) from adulto_ajustes) = 0);
select t_ok('C no ve las funciones de B', (select count(*) from funciones where usuario = :B) = 0);
set request.jwt.claim.sub = :D;
select t_ok('D (sin la función) tampoco', (select count(*) from adulto_entradas) = 0);

\echo -- B deja pasar a C y a D
set request.jwt.claim.sub = :B;
select t_ok('B deja pasar a C', t_err(format('insert into adulto_permisos (invitado) values (%L)', '00000000-0000-4000-8000-0000000098c1')) = 'bien');
select t_ok('y a D', t_err(format('insert into adulto_permisos (invitado) values (%L)', '00000000-0000-4000-8000-0000000098d1')) = 'bien');
select t_ok('no a sí mismo', t_err(format('insert into adulto_permisos (invitado) values (%L)', '00000000-0000-4000-8000-0000000098b1')) like '%check%');
select t_ok('B ve a quién ha dejado pasar', (select count(*) from adulto_permisos) = 2);
set request.jwt.claim.sub = :C;
select t_ok('C ya ve los 2 títulos de B, con nota y comentario', (select count(*) from adulto_entradas where usuario = :B) = 2
  and (select comentario from adulto_entradas where media_id = 501) = 'Me gustó');
select t_ok('C ve que B le dejó pasar', (select count(*) from adulto_permisos where invitado = :C) = 1);
select t_ok('C no ve a quién más dejó pasar B', (select count(*) from adulto_permisos) = 1);
select t_ok('C no cambia nada de B', t_err($$update adulto_entradas set nota = 1 where media_id = 501$$) = 'bien');
select t_ok('…(no ha cambiado)', (select nota from adulto_entradas where media_id = 501) = 9);
select t_ok('C no borra nada de B', t_err($$delete from adulto_entradas where media_id = 501$$) = 'bien');
select t_ok('…(siguen los 2)', (select count(*) from adulto_entradas) = 2);
select t_ok('C no ve los ajustes de B', (select count(*) from adulto_ajustes) = 0);
set request.jwt.claim.sub = :D;
select t_ok('D, elegido pero sin la función, no ve nada', (select count(*) from adulto_entradas) = 0);
select t_ok('ni el permiso', (select count(*) from adulto_permisos) = 0);

\echo -- Lo que no sale fuera de la zona
set request.jwt.claim.sub = :C;
select t_ok('nada de la zona en entradas_ver', (select count(*) from entradas_ver where usuario = :B) = 0);
reset role;
select t_ok('anon no puede leer la zona', t_err($$set local role anon; select count(*) from adulto_entradas$$) like '%permission denied%');
select t_ok('kiroku_publico no cuenta la zona', coalesce((kiroku_publico('z_b') -> 'resumen' ->> 'titulos')::int, 0) = 0);

\echo -- Irse y quitar
set role authenticated; set request.jwt.claim.sub = :C;
select t_ok('C puede irse de la zona de B', t_err(format('delete from adulto_permisos where dueno = %L', '00000000-0000-4000-8000-0000000098b1')) = 'bien');
select t_ok('…y deja de verla', (select count(*) from adulto_entradas) = 0);
set request.jwt.claim.sub = :A;
select t_ok('el admin quita la zona a B', kiroku_funcion(:B, 'adulto', false) = 'hecho');
set request.jwt.claim.sub = :B;
select t_ok('B ya no ve su zona', (select count(*) from adulto_entradas) = 0);
select t_ok('ni puede escribir', t_err($$insert into adulto_entradas (titulo) values ('Otro')$$) like '%row-level security%');
reset role;
select t_ok('sus datos siguen (por si se la vuelven a dar)', (select count(*) from adulto_entradas where usuario = :B) = 2);
set role authenticated; set request.jwt.claim.sub = :A;
select kiroku_funcion(:B, 'adulto', true);
set request.jwt.claim.sub = :B;
select t_ok('al devolvérsela, vuelve todo', (select count(*) from adulto_entradas) = 2 and (select velo from adulto_ajustes) = false);

\echo -- Borrar la cuenta se lo lleva todo
reset role;
delete from perfiles where id in (:A, :B, :C, :D);
delete from auth.users where id in (:A, :B, :C, :D);
select t_ok('sin rastro', (select count(*) from adulto_entradas) + (select count(*) from adulto_permisos) + (select count(*) from adulto_ajustes) + (select count(*) from funciones) = 0);
