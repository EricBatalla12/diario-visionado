-- Tirada de la semana del Gacha. Cada bloque dice qué espera.
\set QUIET on
\pset format unaligned
\pset tuples_only on
insert into auth.users values ('00000000-0000-0000-0000-00000000000c'); insert into perfiles (id,alias) values ('00000000-0000-0000-0000-00000000000c','cleo');
insert into gacha (usuario, piedad_anime) values ('00000000-0000-0000-0000-00000000000c', 29);
\set C '''[{"media_id":1,"rareza":"n","media":{"id":1},"brillante":true}]'''
select floor((current_date - date '2024-01-01') / 7.0)::int as s \gset
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-00000000000c';
\echo -- bien: sin tickets, y ni gasta ni toca la piedad → 0|29|true
select (r->'gacha'->>'gastados') || '|' || (r->'gacha'->>'piedad_anime') || '|' || (r->'gacha'->>'semanal' = :'s')::text from kiroku_invoca('anime', :C, p_semanal => :s) r;
\echo -- ERROR ×6: ya hecha, dos cartas, con la diaria, semana que viene de lejos, la pasada, y editar la tabla a mano
select kiroku_invoca('anime', :C, null, :s);
select kiroku_invoca('manga', '[{"media_id":1,"rareza":"n","media":{"id":1}},{"media_id":2,"rareza":"n","media":{"id":2}}]', null, :s);
select kiroku_invoca('anime', :C, current_date, :s);
select kiroku_invoca('anime', :C, null, :s + 2);
select kiroku_invoca('anime', :C, null, :s - 2);
update gacha set semanal = null;
\echo -- bien: la del día (3 parámetros con nombre, como la web de antes) sigue aparte → 1
select (kiroku_invoca(p_pozo => 'anime', p_cartas => :C, p_diaria => current_date)->'gacha'->>'racha');
\echo -- la normal sí gasta y sí cuenta para la piedad (el techo de tickets es generoso a propósito) → 1|30
select (r->'gacha'->>'gastados') || '|' || (r->'gacha'->>'piedad_anime') from kiroku_invoca('anime', :C) r;
reset role;
\echo -- suerte: semanal cerca de 5 %, diaria cerca de 0,5 % (4000 tiradas de cada)
do $$ declare b int := 0; d int := 0; r jsonb; s int := floor((current_date - date '2024-01-01') / 7.0)::int;
begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', true);
  for i in 1..4000 loop
    update public.gacha set semanal = null, diaria = null where usuario = auth.uid();
    r := public.kiroku_invoca('anime', '[{"media_id":1,"rareza":"n","media":{"id":1}}]', null, s); b := b + (r->'cartas'->0->>'brilla')::boolean::int;
    r := public.kiroku_invoca('anime', '[{"media_id":1,"rareza":"n","media":{"id":1}}]', current_date); d := d + (r->'cartas'->0->>'brilla')::boolean::int;
  end loop;
  raise notice 'semanal % %%, diaria % %% → %', round(b / 40.0, 2), round(d / 40.0, 2), case when b between 150 and 250 and d between 5 and 40 then 'bien' else 'FALLA' end;
end $$;
set role anon;
\echo -- ERROR: sin sesión
select kiroku_invoca('anime', :C, null, :s);
