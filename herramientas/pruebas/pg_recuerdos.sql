-- Recuerdos, despertar, pulir, regalos, intercambio y cosméticos. Cada línea
-- «✓/✗» la imprime la propia prueba: si sale alguna ✗, algo falla.
\set QUIET on
\pset format unaligned
\pset tuples_only on
create or replace function t_ok(que text, bien boolean) returns text language sql as $$ select case when bien then '✓ ' else '✗ FALLA ' end || que $$;
-- Ejecuta y devuelve el error (o 'bien')
create or replace function t_err(q text) returns text language plpgsql as $$ begin execute q; return 'bien'; exception when others then return sqlerrm; end $$;
grant execute on function t_ok(text, boolean), t_err(text) to anon, authenticated;
\set A '''00000000-0000-0000-0000-0000000000a1'''
\set B '''00000000-0000-0000-0000-0000000000b1'''
\set C '''00000000-0000-0000-0000-0000000000c1'''
\set BAN '''https://s4.anilist.co/file/anilistcdn/media/anime/banner/10-x.jpg'''
\set PJ '''https://s4.anilist.co/file/anilistcdn/character/large/b1-x.png'''
insert into auth.users values (:A), (:B), (:C);
insert into perfiles (id, alias, privado) values (:A, 'aaa', false), (:B, 'bbb', false), (:C, 'ccc', true);
-- A: carta 10 vista con banner; 11 sin ver; 12 repetida SR; 13 brillante sin ver. B: 20 repetida SR, 21 repetida R
insert into entradas (usuario, media_id, titulo, estado, media) values (:A, 10, 'Diez', 'visto', jsonb_build_object('id', 10, 'bannerImage', :BAN)), (:A, 14, 'Catorce', 'visto', '{"id":14,"bannerImage":"https://s4.anilist.co/file/anilistcdn/media/anime/banner/14-x.jpg"}');
insert into cartas (usuario, media_id, pozo, rareza, media, numero, veces, brillante, despierta) values
 (:A, 10, 'anime', 'sr', '{"id":10}', 1, 1, false, now()), (:A, 11, 'anime', 'r', '{"id":11}', 2, 1, false, null), (:A, 12, 'anime', 'sr', '{"id":12}', 3, 3, false, null), (:A, 13, 'anime', 'n', '{"id":13}', 4, 2, true, null),
 (:B, 20, 'anime', 'sr', '{"id":20}', 1, 2, false, null), (:B, 21, 'manga', 'r', '{"id":21}', 1, 2, false, null), (:C, 30, 'anime', 'sr', '{"id":30}', 1, 2, false, null);
set role authenticated; set request.jwt.claim.sub = :A;
\echo -- Cosméticos (A tiene 1 brillante)
select t_ok('marco con 1', t_err($$select kiroku_cosmeticos('oro', null, null)$$) = 'bien');
select t_ok('los fondos ya no existen (0.9.2)', t_err($$select kiroku_cosmeticos(null, 'noche', null)$$) like '%ya no existe%');
select t_ok('título pide 5', t_err($$select kiroku_cosmeticos(null, null, 'Rey')$$) like '%título propio pide 5%');
select t_ok('banner de carta despertada', t_err(format('select kiroku_cosmeticos(null, ''banner'', null, %L)', :BAN)) = 'bien');
select t_ok('banner de un título visto sin carta, no', t_err($$select kiroku_cosmeticos(null, 'banner', null, 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/14-x.jpg')$$) like '%carta despertada%');
select t_ok('banner inventado, no', t_err($$select kiroku_cosmeticos(null, 'banner', null, 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/99-x.jpg')$$) like '%carta despertada%');
reset role; update perfiles set fondo = 'banner', banner = 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/viejo.jpg' where id = :A; set role authenticated;
select t_ok('el banner que ya llevaba se queda al cambiar el marco', t_err($$select kiroku_cosmeticos('oro', 'banner', null, 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/viejo.jpg')$$) = 'bien');
select t_ok('minifoto con su brillante', t_err(format('select kiroku_emblema(%L, 13)', :PJ)) = 'bien');
select t_ok('minifoto sin su brillante, no', t_err(format('select kiroku_emblema(%L, 10)', :PJ)) like '%minifoto pide%');
select t_ok('minifoto de otro sitio, no', t_err($$select kiroku_emblema('https://malo.example/x.png', 13)$$) like '%emblema_check%');
select t_ok('quitarla', t_err($$select kiroku_emblema(null)$$) = 'bien');
select t_ok('a mano, no', t_err($$update perfiles set emblema = null where id = auth.uid()$$) like '%permission denied%');
\echo -- Recuerdo y despertar
select t_ok('lo que sale ya visto nace despierto', (kiroku_invoca('anime', '[{"media_id":14,"rareza":"r","media":{"id":14}}]', current_date)->'cartas'->0->>'despierta') is not null);
select t_ok('una vez al día', t_err($$select kiroku_invoca('anime', '[{"media_id":14,"rareza":"r","media":{"id":14}}]', current_date)$$) like '%ya está hecha%');
select t_ok('lo que no has visto, no', (kiroku_invoca('anime', '[{"media_id":15,"rareza":"r","media":{"id":15}}]')->'cartas'->0->>'despierta') is null);
select t_ok('sin terminarlo no despierta', kiroku_despierta(array[11]) = '[]');
-- 0.9.4: con sesión, las entradas se guardan con kiroku_guarda
select id as x from kiroku_guarda('[{"media_id": 11, "titulo": "Once", "estado": "visto"}]') \gset
select t_ok('al terminarlo, sí', jsonb_array_length(kiroku_despierta(array[11, 10, 99])) = 1);
select t_ok('y solo una vez', kiroku_despierta(array[11]) = '[]');
select t_ok('no las de otro', kiroku_despierta(array[20]) = '[]');
\echo -- Pulir
select t_ok('sin fragmentos, no', t_err('select kiroku_pule(10)') like '%fragmentos suficientes%');
reset role; update gacha set fragmentos = 81 where usuario = :A; set role authenticated;
select t_ok('sin despertar, no', t_err('select kiroku_pule(12)') like '%solo se pule%');
select t_ok('pulir', (kiroku_pule(10)->'cartas'->0->>'brillante')::boolean);
select t_ok('cuesta 50', (select fragmentos from gacha where usuario = auth.uid()) = 31);
select t_ok('una brillante no se pule', t_err('select kiroku_pule(10)') like '%solo se pule%');
\echo -- Regalos
select t_ok('sin repetida no se regala', t_err(format('insert into recomendaciones (para, media_id, media, regalo) values (%L, 11, ''{}'', true)', :B)) like '%repetida%');
insert into recomendaciones (para, media_id, media, regalo) values (:B, 12, '{"id":12}', true);
select t_ok('sale una copia', (select veces from cartas where usuario = auth.uid() and media_id = 12) = 2);
delete from recomendaciones where media_id = 12;
select t_ok('al cancelar vuelve', (select veces from cartas where usuario = auth.uid() and media_id = 12) = 3);
select t_ok('a quien no acepta, ni sale', t_err(format('insert into recomendaciones (para, media_id, media, regalo) values (%L, 12, ''{}'', true)', '00000000-0000-0000-0000-0000000000ff')) like '%no_acepta%' and (select veces from cartas where usuario = auth.uid() and media_id = 12) = 3);
insert into recomendaciones (para, media_id, media, regalo) values (:B, 12, '{"id":12}', true);
select t_ok('cambiarlo a mano, no', t_err('update recomendaciones set regalo = false') like '%permission denied%');
set request.jwt.claim.sub = :C; select t_ok('un tercero no lo recibe', t_err(format('select kiroku_recibe_regalo(%L)', (select id from recomendaciones where media_id = 12))) <> 'bien');
set request.jwt.claim.sub = :B;
select t_ok('recibirlo', (kiroku_recibe_regalo((select id from recomendaciones where media_id = 12))->'cartas'->0->>'nueva')::boolean);
select t_ok('dos veces, no', t_err(format('select kiroku_recibe_regalo(%L)', (select id from recomendaciones where media_id = 12))) like '%ya no está%');
delete from recomendaciones where media_id = 12;
select t_ok('resuelta, no vuelve a quien regaló', (select veces from cartas where usuario = :A and media_id = 12) = 2);
select id as x from kiroku_guarda('[{"media_id": 12, "titulo": "Doce", "estado": "visto"}]') \gset
select t_ok('al terminarla despierta', jsonb_array_length(kiroku_despierta(array[12])) = 1);
select t_ok('y quien regaló gana un ticket', (select regalos from gacha where usuario = :A) = 1);
reset role; update cartas set brillante = false where usuario = :B; set role authenticated;
\echo -- Intercambio
set request.jwt.claim.sub = :A;
select t_ok('rareza distinta, no', t_err(format('select kiroku_propone(%L, 12, 21)', :B)) like '%misma rareza%');
select t_ok('la única copia también se puede proponer (0.9.2)', t_err(format('select kiroku_propone(%L, 10, 20)', :B)) = 'bien');
reset role; delete from intercambios; set role authenticated; set request.jwt.claim.sub = :A;
select t_ok('con quien no puedes ver, no', t_err(format('select kiroku_propone(%L, 12, 30)', :C)) like '%no se puede%');
select t_ok('conmigo, no', t_err(format('select kiroku_propone(%L, 12, 20)', :A)) like '%no se puede%');
select t_ok('proponer', t_err(format('select kiroku_propone(%L, 12, 20)', :B)) = 'bien');
select t_ok('la misma otra vez, no', t_err(format('select kiroku_propone(%L, 12, 20)', :B)) like '%duplicate%');
select t_ok('quien propone no acepta', t_err(format('select kiroku_intercambia(%L)', (select id from intercambios limit 1))) like '%ya no está%');
select t_ok('escribir la tabla a mano, no', t_err('delete from intercambios') like '%permission denied%' and t_err('update intercambios set hecho = now()') like '%permission denied%');
set request.jwt.claim.sub = :C; select t_ok('un tercero ni la ve', (select count(*) from intercambios) = 0);
set request.jwt.claim.sub = :B; select id as x from intercambios \gset
select t_ok('aceptar', t_err(format('select kiroku_intercambia(%L)', :'x')) = 'bien');
select t_ok('dos veces, no', t_err(format('select kiroku_intercambia(%L)', :'x')) like '%ya no está%');
reset role;
select t_ok('cada uno tiene lo del otro y conserva lo suyo', (select string_agg(left(u, 1) || m || '×' || v || case when br then '*' else '' end, ' ' order by u, m) from (select p.alias u, c.media_id m, c.veces v, c.brillante br from cartas c join perfiles p on p.id = c.usuario where c.media_id in (12, 20)) x) = 'a12×1 a20×1 b12×2 b20×1');
select t_ok('sin fragmentos de regalo', coalesce((select fragmentos from gacha where usuario = :B), 0) = 0);
-- La copia de una brillante no es brillante
update cartas set veces = 2, rareza = 'sr' where usuario = :A and media_id = 13; update cartas set veces = 2 where usuario = :B and media_id = 20;
set role authenticated; set request.jwt.claim.sub = :A; select kiroku_propone(:B, 13, 20) as x \gset
set request.jwt.claim.sub = :B; select kiroku_intercambia(:'x') is null as nada \gset
select t_ok('la copia de una brillante no lo es, y quien la da la conserva', not (select brillante from cartas where usuario = :B and media_id = 13)); reset role; select t_ok('…', (select brillante from cartas where usuario = :A and media_id = 13));
-- Si al aceptar ya no se puede (aquí, otra rareza), no se mueve nada
update cartas set veces = 2 where usuario in (:A, :B) and media_id in (12, 20); set role authenticated; set request.jwt.claim.sub = :A; select kiroku_propone(:B, 12, 20) as x \gset
reset role; update cartas set rareza = 'r' where usuario = :A and media_id = 12; set role authenticated; set request.jwt.claim.sub = :B;
select t_ok('si ya no se puede, no se hace', t_err(format('select kiroku_intercambia(%L)', :'x')) like '%misma rareza%' and (select veces from cartas where usuario = :B and media_id = 20) = 2);
reset role; update cartas set rareza = 'sr' where usuario = :A and media_id = 12; set role authenticated; set request.jwt.claim.sub = :B;
select kiroku_retira(:'x');
select t_ok('rechazar', (select count(*) from intercambios where hecho is null) = 0);
reset role; update cartas set veces = 9 where usuario in (:A, :B); set role authenticated; set request.jwt.claim.sub = :A; select kiroku_propone(:B, 12, 20) as x \gset
set request.jwt.claim.sub = :B; select t_ok('el tercero de la semana', t_err(format('select kiroku_intercambia(%L)', :'x')) = 'bien');
set request.jwt.claim.sub = :A; select t_ok('el cuarto, no', t_err(format('select kiroku_propone(%L, 12, 20)', :B)) like '%tres intercambios%');
\echo -- La busco
select t_ok('buscar', jsonb_array_length(kiroku_busca('[{"id":20}]')->'busca') = 1);
select t_ok('más de 12, no', t_err($$select kiroku_busca((select jsonb_agg(jsonb_build_object('id', i)) from generate_series(1, 13) i))$$) like '%busca_check%');
select t_ok('otra cosa, no', t_err($$select kiroku_busca('{"a":1}')$$) like '%check%');
\echo -- Por dentro y sin sesión
select t_ok('las internas, cerradas', t_err(format('select kiroku_saca_carta(%L, 12)', :B)) like '%permission denied%' and t_err(format('select kiroku_visto(%L, 12)', :B)) like '%permission denied%' and t_err(format('select kiroku_cambios_semana(%L)', :B)) like '%permission denied%');
set role anon; select t_ok('sin sesión, nada', t_err('select kiroku_despierta(array[1])') like '%permission denied%' and t_err('select kiroku_pule(1)') like '%permission denied%' and t_err('select kiroku_emblema(null)') like '%permission denied%' and t_err('select * from intercambios') like '%permission denied%' and t_err('select kiroku_busca(''[]'')') like '%permission denied%' and t_err(format('select kiroku_propone(%L, 1, 2)', :B)) like '%permission denied%');
reset role;
do $$ declare b int := 0; d int := 0; i int; begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
  for i in 1..5000 loop
    update public.gacha set diaria = null where usuario = auth.uid();
    d := d + (public.kiroku_invoca('anime', '[{"media_id":14,"rareza":"r","media":{"id":14}}]', current_date)->'cartas'->0->>'brilla')::boolean::int;
    update public.cartas set despierta = null, brillante = false where usuario = auth.uid() and media_id = 11;
    b := b + (public.kiroku_despierta(array[11])->0->>'brilla')::boolean::int;
  end loop;
  raise notice '% suerte: Recuerdo % %% (2), despertar % %% (20)', case when d between 70 and 135 and b between 880 and 1120 then '✓' else '✗ FALLA' end, round(d / 50.0, 2), round(b / 50.0, 2);
end $$;
-- Borrar la cuenta no deja nada colgado
delete from perfiles where id = :A; select t_ok('borrar la cuenta', not exists (select 1 from intercambios) and not exists (select 1 from cartas where usuario = :A));
