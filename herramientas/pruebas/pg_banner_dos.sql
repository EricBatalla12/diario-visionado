-- El banner pide 2 brillantes; los demás fondos, 3. Cada línea dice qué espera.
\set QUIET on
\pset format unaligned
\pset tuples_only on
insert into auth.users values ('00000000-0000-0000-0000-00000000000b'); insert into perfiles (id,alias,publico) values ('00000000-0000-0000-0000-00000000000b','bea',true);
insert into cartas (usuario, media_id, pozo, rareza, media, numero, brillante) select '00000000-0000-0000-0000-00000000000b', i, 'anime', 'n', '{"id":1}', i, i<=1 from generate_series(1,4) i;
\set B '''https://s4.anilist.co/file/anilistcdn/media/anime/banner/x.jpg'''
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-00000000000b';
\echo -- con 1: banner ERROR (pide 2)
select kiroku_cosmeticos(null,'banner',null,:B);
reset role; update cartas set brillante = media_id <= 2 where usuario='00000000-0000-0000-0000-00000000000b'; set role authenticated;
\echo -- con 2: banner bien; noche ERROR (pide 3); título ERROR (pide 5); marco con el banner puesto bien; quitarlo bien
select kiroku_cosmeticos(null,'banner',null,:B);
select kiroku_cosmeticos(null,'noche',null);
select kiroku_cosmeticos(null,'banner','Reina',:B);
select kiroku_cosmeticos('oro','banner',null,:B);
select kiroku_cosmeticos('oro',null,null);
reset role; update cartas set brillante = media_id <= 3 where usuario='00000000-0000-0000-0000-00000000000b'; set role authenticated;
\echo -- con 3: noche bien
select kiroku_cosmeticos(null,'noche',null);
reset role; set role anon;
\echo -- sin sesión: ERROR
select kiroku_cosmeticos(null,'banner',null,:B);
