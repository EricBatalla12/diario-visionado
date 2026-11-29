\set QUIET on
\pset format unaligned
\pset tuples_only on
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'); insert into perfiles (id,alias,publico) values ('00000000-0000-0000-0000-00000000000a','ana',true);
insert into cartas (usuario, media_id, pozo, rareza, media, numero, brillante) select '00000000-0000-0000-0000-00000000000a', i, 'anime', 'n', '{"id":1}', i, i<=3 from generate_series(1,4) i;
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-00000000000a';
select kiroku_cosmeticos(null,'banner',null,'https://s4.anilist.co/file/anilistcdn/media/anime/banner/21-wf37VakJmZqs.jpg');
\echo -- deben fallar todas
select kiroku_cosmeticos(null,'banner',null,null); select kiroku_cosmeticos(null,'banner',null,'https://malo.example/x.jpg'); select kiroku_cosmeticos(null,'banner',null,'https://s4.anilist.co/file/anilistcdn/media/anime/banner/a.jpg'')//'); select kiroku_cosmeticos(null,'banner',null,'https://s4.anilist.co/file/anilistcdn/media/anime/banner/../../x.jpg'); select kiroku_cosmeticos(null,'banner',null,'https://s4.anilist.co.malo.com/file/anilistcdn/media/anime/banner/x.jpg'); update perfiles set banner='https://s4.anilist.co/file/anilistcdn/media/anime/banner/x.jpg' where id=auth.uid();
\echo -- sigue el bueno, y con tres parámetros (la web de antes) se quita
select fondo, banner from perfiles; reset role; set role anon; select kiroku_publico('ana')->'perfil'; reset role; set role authenticated;
select kiroku_cosmeticos(p_marco => 'oro', p_fondo => 'noche', p_titulo => null); select coalesce(banner,'null') from perfiles;
set request.jwt.claim.sub=''; reset role; update cartas set brillante=false; set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-00000000000a'; select kiroku_cosmeticos(null,'banner',null,'https://s4.anilist.co/file/anilistcdn/media/anime/banner/x.jpg'); reset role; set role anon; select kiroku_cosmeticos(null,null,null,null);
