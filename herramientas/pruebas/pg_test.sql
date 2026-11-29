\set ON_ERROR_STOP off
\set QUIET on
\pset format unaligned
\pset tuples_only on
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'),('00000000-0000-0000-0000-00000000000b'),('00000000-0000-0000-0000-00000000000c');
insert into perfiles (id, alias, nombre) values ('00000000-0000-0000-0000-00000000000a','ana','Ana'),('00000000-0000-0000-0000-00000000000b','beto','Beto'),('00000000-0000-0000-0000-00000000000c','cris','Cris');
update perfiles set privado = true where alias='cris';
insert into entradas (usuario, media_id, titulo, tipo, estado, nota, progreso, comentario, media, generos) values
 ('00000000-0000-0000-0000-00000000000a',1,'Uno','anime','visto',9,0,'secreto','{"id":1,"episodes":12,"duration":24,"genres":["Drama","Action"],"title":{"romaji":"Uno"},"coverImage":{"large":"https://s4.anilist.co/a.jpg"}}','{}'),
 ('00000000-0000-0000-0000-00000000000a',2,'Dos','peli','visto',10,0,'','{"id":2,"episodes":1,"duration":120,"genres":["Drama"],"saga":{"id":9}}','{Extra}'),
 ('00000000-0000-0000-0000-00000000000a',3,'Tres','manga','viendo',null,30,'','{"id":3,"chapters":100,"genres":"mal","episodes":"x","saga":{"id":9}}','{}'),
 ('00000000-0000-0000-0000-00000000000a',4,'Cuatro','anime','pendiente',null,0,'','{"id":4}','{}'),
 ('00000000-0000-0000-0000-00000000000a',null,'Suelta','peli','visto',5,0,'',null,'{}');
insert into cartas (usuario, media_id, pozo, rareza, media, numero, brillante) select '00000000-0000-0000-0000-00000000000a', i, 'anime', case when i%2=0 then 'ssr' else 'n' end, '{"id":1}', i, i<=2 from generate_series(1,7) i;
\echo == anon: tablas cerradas
set role anon;
select 'perfiles', count(*) from perfiles; select 'entradas', count(*) from entradas; select 'logros', count(*) from logros; select 'listas', count(*) from listas; select 'misiones', count(*) from misiones; select 'cartas', count(*) from cartas;
select kiroku_mision_cobra(1,'peli'); select kiroku_cosmeticos('aurora',null,null); select kiroku_semana_valida(1); select kiroku_techo_tickets('00000000-0000-0000-0000-00000000000a');
\echo == anon: publico apagado y alias inexistente (null los dos)
select coalesce(kiroku_publico('ana')::text,'NULL'), coalesce(kiroku_publico('nadie')::text,'NULL'), coalesce(kiroku_publico(null)::text,'NULL');
reset role;
\echo == Ana: cosméticos con 2 brillantes (marco sí; fondo y título no)
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select kiroku_cosmeticos('aurora', null, null); select kiroku_cosmeticos('aurora','noche',null); select kiroku_cosmeticos(null,null,'Reina'); select kiroku_cosmeticos('A B',null,null);
\echo == Ana: no puede ponerse columnas a mano ni tickets
update perfiles set marco='oro' where id = auth.uid(); update perfiles set titulo='x' where id = auth.uid(); update gacha set misiones = 99; insert into misiones (semana, base) values (1,'{}'); update logros set logro='x'; delete from logros;
\echo == Ana: escaparate y publico propios sí; los de Beto no (0 filas)
update perfiles set escaparate='{"favoritos":[2,1],"cartas":[3,2]}', publico=true where id = auth.uid(); update perfiles set publico=true where alias='beto'; select alias, publico from perfiles order by 1;
update perfiles set escaparate='[1]' where id=auth.uid(); update perfiles set escaparate=jsonb_build_object('x', repeat('abcdefghij',200)) where id=auth.uid();
\echo == Ana: logros
insert into logros (logro) values ('primer'); insert into logros (logro) values ('primer') on conflict do nothing; insert into logros (usuario, logro) values ('00000000-0000-0000-0000-00000000000b','primer'); insert into logros (logro) values ('<script>'); insert into logros(logro, creado) values ('viejo','2000-01-01');
\echo == Ana: misiones
select (kiroku_misiones(floor((current_date - date '2024-01-01')/7.0)::int, '{"eps":1}'))->>'base'; select (kiroku_misiones(floor((current_date - date '2024-01-01')/7.0)::int, '{"eps":0}'))->>'base';
select kiroku_misiones(5,'{}'); select kiroku_misiones(9999,'{}'); select kiroku_misiones(floor((current_date - date '2024-01-01')/7.0)::int + 2, '{}');
select kiroku_mision_cobra(floor((current_date - date '2024-01-01')/7.0)::int, m)->'gacha'->>'misiones' from (values ('peli')) v(m);
select kiroku_mision_cobra(floor((current_date - date '2024-01-01')/7.0)::int, 'peli'); select kiroku_mision_cobra(floor((current_date - date '2024-01-01')/7.0)::int, 'inventada');
select kiroku_mision_cobra(floor((current_date - date '2024-01-01')/7.0)::int, 'notas')->'gacha'->>'misiones'; select kiroku_mision_cobra(floor((current_date - date '2024-01-01')/7.0)::int, 'cartas')->'gacha'->>'misiones'; select kiroku_mision_cobra(floor((current_date - date '2024-01-01')/7.0)::int, 'drama');
\echo == Ana: listas
insert into listas (nombre, ve, items) values ('Privada','yo','[]'),('Operadores','operadores','[{"id":1}]'),('Enlace','enlace','[{"id":1,"t":"Uno"}]');
insert into listas (nombre, items) values ('mal','{"a":1}'); insert into listas (nombre, items) values ('muchos',(select jsonb_agg(i) from generate_series(1,101) i)); insert into listas (nombre) values ('   '); insert into listas (usuario, nombre) values ('00000000-0000-0000-0000-00000000000b','ajena'); update listas set usuario='00000000-0000-0000-0000-00000000000b';
\echo == Beto mira a Ana (ve 2 listas, 1 logro, 0 misiones) e intenta tocar
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
select count(*) from listas; select count(*) from logros; select count(*) from misiones; update listas set nombre='hack'; delete from listas; select count(*) from listas;
\echo == Cris (privada) tiene lista para operadores: Beto no la ve
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c'; insert into listas (nombre) values ('De Cris'); insert into logros (logro) values ('primer'); set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b'; select count(*) from listas where nombre='De Cris'; select count(*) from logros;
\echo == anon: enlace de Ana
reset role; set role anon; set request.jwt.claim.sub = '';
select jsonb_pretty(kiroku_publico('ANA'));
select 'contiene comentario: ' || (kiroku_publico('ana')::text like '%secreto%')::text, 'contiene Cuatro (pendiente): ' || (kiroku_publico('ana')::text like '%Cuatro%')::text, 'contiene Privada: ' || (kiroku_publico('ana')::text like '%Privada%')::text, 'contiene uuid de usuario: ' || (kiroku_publico('ana')::text like '%0000000a%')::text;
reset role; update perfiles set escaparate='{"favoritos":"x","cartas":[{"a":1},"z",null]}' where alias='ana'; set role anon; select jsonb_array_length(kiroku_publico('ana')->'favoritos'), jsonb_array_length(kiroku_publico('ana')->'cartas'); reset role;
update entradas set media = '{"episodes":1e300,"duration":"NaN","genres":{"a":1},"saga":[1],"chapters":-5}' where titulo='Uno'; set role anon; select kiroku_publico('ana')->'cifras'; reset role;
\echo == techo de tickets incluye misiones
select kiroku_techo_tickets('00000000-0000-0000-0000-00000000000a'); update gacha set misiones=106; select kiroku_techo_tickets('00000000-0000-0000-0000-00000000000a');
\echo == borrar el perfil arrastra todo
delete from perfiles where alias='ana'; select (select count(*) from logros where usuario::text like '%a'), (select count(*) from listas where usuario::text like '%a'), (select count(*) from misiones);
