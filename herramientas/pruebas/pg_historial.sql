-- 1.0.3: historial del Gacha, errores de la web e imagen del enlace público
-- (2027-01-06-historial-errores-imagen.sql). Lo lanza pg.sh.
\set QUIET on
\pset format unaligned
\pset tuples_only on
create or replace function t_ok(que text, bien boolean) returns text language sql as $$ select case when coalesce(bien, false) then '✓ ' else '✗ FALLA ' end || que $$;
create or replace function t_como(quien uuid, q text) returns text language plpgsql as $$
declare r text;
begin
  perform set_config('request.jwt.claim.sub', coalesce(quien::text, ''), true); perform set_config('role', case when quien is null then 'anon' else 'authenticated' end, true);
  begin execute q into r; exception when others then r := sqlerrm; end;
  perform set_config('role', 'postgres', true); return r;
end $$;
\set A '''00000000-0000-4000-8000-00000000da01'''
\set B '''00000000-0000-4000-8000-00000000da02'''
insert into auth.users values (:A), (:B); insert into perfiles (id, alias) values (:A, 'his_a'), (:B, 'his_b'); insert into admins (usuario) values (:A) on conflict do nothing;
insert into gacha (usuario, extra_tickets) values (:B, 9000) on conflict (usuario) do update set extra_tickets = 9000;

\echo -- Historial
select t_como(:B, $$select kiroku_invoca('anime', '[{"media_id": 1, "rareza": "n", "media": {"title": {"romaji": "Uno"}}}, {"media_id": 2, "rareza": "ssr", "media": {"title": {"romaji": "Dos", "english": "Two"}}}]')$$) \gset b_
select t_como(:B, format($$select kiroku_invoca('anime', '[{"media_id": 1, "rareza": "n", "media": {"title": {"romaji": "Uno"}}}]', %L)$$, current_date)) \gset c_
select t_ok('apunta en orden, con su título', (select string_agg(titulo || ':' || via || ':' || nueva, ' ' order by id) = 'Uno:tirada:true Two:tirada:true Uno:recuerdo:false' from gacha_historial where usuario = :B));
select t_ok('la SSR, a la cuántas', (select tras = 2 from gacha_historial where usuario = :B and media_id = 2) and (select count(*) = 1 from gacha_historial where usuario = :B and tras is not null));
select t_ok('cada uno ve el suyo', t_como(:B, 'select count(*) from gacha_historial') = '3' and t_como(:A, 'select count(*) from gacha_historial') = '0');
select t_ok('no se escribe a mano', t_como(:B, $$delete from gacha_historial$$) like '%permission denied%' and t_como(:B, format($$select kiroku_apunta_tirada(%L, 'tirada', '[]')$$, :B)) like '%permission denied%');
do $$ begin for i in 1..25 loop perform t_como('00000000-0000-4000-8000-00000000da02', format('select kiroku_invoca(''manga'', (select jsonb_agg(jsonb_build_object(''media_id'', %s * 10 + g, ''rareza'', ''r'', ''media'', ''{}''::jsonb)) from generate_series(1, 10) g))', i)); end loop; end $$;
select t_ok('se quedan las 200 últimas', (select count(*) = 200 and min(titulo) = '' and max(media_id) = 260 from gacha_historial where usuario = :B));

\echo -- Errores
select t_como(:B, $$select kiroku_fallo('x is null', 'archivo.js:10', 'archivo', '1.0.3', 'Chrome móvil')::text$$), t_como(:B, $$select kiroku_fallo('x is null', 'archivo.js:10', 'hoy', '1.0.3', 'Safari')::text$$), t_como(:B, $$select kiroku_fallo('')::text$$) \gset d_
select t_ok('el mismo dos veces, una fila', (select count(*) = 1 and max(veces) = 2 and max(vista) = 'hoy' from fallos_web));
select t_ok('B no los lee ni los quita', t_como(:B, 'select kiroku_fallos()') like '%solo el admin%' and t_como(:B, 'select kiroku_fallos_quita()') like '%solo el admin%' and t_como(:B, 'select count(*) from fallos_web') like '%permission denied%');
select t_ok('sin cuenta, ni apuntar', t_como(null, $$select kiroku_fallo('hola')$$) like '%permission denied%');
select t_ok('el admin sí, y sin saber de quién', (select (r->0->>'veces') = '2' and r::text not like '%da02%' from (select t_como(:A, 'select kiroku_fallos()')::jsonb as r) x));
do $$ begin for i in 1..320 loop perform t_como('00000000-0000-4000-8000-00000000da02', format('select kiroku_fallo(''e%s'')', i)); end loop; end $$;
select t_ok('300 distintos como mucho', (select count(*) = 300 from fallos_web));
select t_como(:A, format('select kiroku_fallos_quita(%L)', (select huella from fallos_web where mensaje = 'e1'))) \gset e_
select t_ok('quitar uno', (select count(*) = 299 from fallos_web));
select t_como(:A, 'select kiroku_fallos_quita()') \gset f_
select t_ok('quitar todos', (select count(*) = 0 from fallos_web));

\echo -- Imagen del enlace público
select encode('\xffd8ff'::bytea || decode(repeat('ab', 300), 'hex'), 'base64') as j \gset
select t_ok('con el enlace apagado, no', t_como(:B, format('select kiroku_imagen_guarda(%L)', :'j')) like '%apagado%');
update perfiles set publico = true where id = :B;
select t_como(:B, format('select kiroku_imagen_guarda(%L)', :'j')) \gset g_
select t_ok('la guarda y la lee cualquiera', length(t_como(null, $$select kiroku_imagen('HIS_B')$$)) > 300 and t_como(null, $$select kiroku_imagen('his_a')$$) is null);
select t_ok('solo JPEG', t_como(:B, format('select kiroku_imagen_guarda(%L)', encode(convert_to(repeat('<script>', 40), 'utf8'), 'base64'))) like '%no es una imagen%' and t_como(:B, $$select kiroku_imagen_guarda('***')$$) like '%no es una imagen%');
select t_ok('ni enormes', t_como(:B, $$select kiroku_imagen_guarda(repeat('A', 340004))$$) like '%demasiado grande%');
update perfiles set publico = false where id = :B;
select t_ok('al apagarlo, se borra', t_como(null, $$select kiroku_imagen('his_b')$$) is null and not exists (select 1 from imagenes_publicas));
