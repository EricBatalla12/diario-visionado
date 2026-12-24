-- 24-12 (repaso de seguridad): permisos de TODAS las tablas con dos usuarios. A lo
-- tiene todo en «solo yo» y una fila en cada tabla; B (otro usuario) y anon (sin
-- cuenta) intentan leerla, meter una a nombre de A, cambiarla y borrarla. Recorre
-- las tablas que haya, así que una tabla nueva entra sola. Lo lanza pg.sh.
\set QUIET on
\pset format unaligned
\pset tuples_only on
\set A '''00000000-0000-4000-8000-0000000aa101'''
\set B '''00000000-0000-4000-8000-0000000aa102'''
\set C '''00000000-0000-4000-8000-0000000aa103'''
create or replace function t_ok(que text, bien boolean) returns text language sql as $$ select case when coalesce(bien, false) then '✓ ' else '✗ FALLA ' end || que $$;
insert into auth.users values (:A), (:B), (:C) on conflict do nothing;
insert into perfiles (id, alias, ve_archivo, ve_comentarios, fotos_ve) values (:A, 'per_a', 'nadie', 'nadie', 'nadie'), (:B, 'per_b', 'todos', 'todos', 'todos'), (:C, 'per_c', 'todos', 'todos', 'todos');

-- Una fila de A en cada tabla (sin mirar las reglas de contenido: es una base de usar y tirar)
create table t_res (tabla text, rol text, lee int, mete text, cambia int, borra int, dueno text);
create or replace function t_valor(tipo text, udt text) returns text language sql as $$
  select case when tipo = 'uuid' then quote_literal(gen_random_uuid()) when tipo in ('integer', 'bigint', 'smallint', 'numeric', 'real', 'double precision') then '1'
    when tipo = 'boolean' then 'false' when tipo = 'date' then 'current_date' when tipo like 'timestamp%' then 'now()'
    when tipo = 'jsonb' then '''{}''::jsonb' when tipo = 'ARRAY' then '''{}''::' || quote_ident(ltrim(udt, '_')) || '[]' when tipo = 'bytea' then '''\x00''::bytea' else '''x''' end $$;
create or replace function t_siembra(a uuid, c uuid) returns void language plpgsql as $$
declare t record; col record; k record; cols text; vals text; dueno text; v text;
begin
  for k in select conrelid::regclass as tb, conname from pg_constraint where contype = 'c' and connamespace = 'public'::regnamespace loop
    execute format('alter table %s drop constraint %I', k.tb, k.conname); end loop;
  perform set_config('session_replication_role', 'replica', true);
  for t in select c2.oid, c2.relname from pg_class c2 where c2.relnamespace = 'public'::regnamespace and c2.relkind = 'r' and c2.relname not like 't\_%' order by 2 loop
    cols := ''; vals := ''; dueno := null;
    for col in select i.*, (select count(*) from pg_constraint f join pg_attribute at on at.attrelid = f.conrelid and at.attnum = f.conkey[1]
                            where f.conrelid = t.oid and f.contype = 'f' and f.confrelid in ('public.perfiles'::regclass, 'auth.users'::regclass) and at.attname = i.column_name) > 0 as persona
               from information_schema.columns i where i.table_schema = 'public' and i.table_name = t.relname and i.is_generated = 'NEVER' and i.is_identity = 'NO' order by ordinal_position loop
      if col.persona then
        v := quote_literal(case when dueno is null then a else c end);
        dueno := coalesce(dueno, col.column_name);
      elsif col.column_default is not null or col.is_nullable = 'YES' then continue;
      else v := t_valor(col.data_type, col.udt_name); end if;
      cols := cols || ',' || quote_ident(col.column_name); vals := vals || ',' || v;
    end loop;
    if t.relname <> 'perfiles' then
      if cols = '' then execute format('insert into public.%I default values', t.relname);   -- todo tiene valor por defecto
      else execute format('insert into public.%I (%s) values (%s) on conflict do nothing', t.relname, ltrim(cols, ','), ltrim(vals, ',')); end if;
    end if;
    insert into t_res (tabla, dueno) values (t.relname, dueno);
  end loop;
end $$;
select t_siembra(:A, :C) \gset
create or replace function t_ataca(quien uuid, a uuid) returns void language plpgsql as $$
declare t record; r text := case when quien is null then 'anon' else 'authenticated' end; l int; m text; ca int; b int; d text; c1 text;
begin
  for t in select distinct tabla, dueno from t_res where rol is null loop
    d := t.dueno; l := 0; m := 'no'; ca := 0; b := 0;
    c1 := coalesce(d, (select attname from pg_attribute where attrelid = ('public.' || quote_ident(t.tabla))::regclass and attnum = 1));
    perform set_config('request.jwt.claim.sub', coalesce(quien::text, ''), true); perform set_config('role', r, true);
    begin execute format('select count(*) from public.%I %s', t.tabla, case when d is null then '' else format('where %I = %L', d, a) end) into l; exception when others then l := 0; end;
    begin execute format('update public.%I set %I = %I %s', t.tabla, c1, c1, case when d is null then '' else format('where %I = %L', d, a) end); get diagnostics ca = row_count; exception when others then ca := 0; end;
    begin
      if d is not null then execute format('insert into public.%I (%I) values (%L)', t.tabla, d, a); m := 'SÍ'; end if;
    exception when insufficient_privilege then m := 'no'; when others then m := 'no (' || sqlstate || ')'; end;
    begin execute format('delete from public.%I %s', t.tabla, case when d is null then '' else format('where %I = %L', d, a) end); get diagnostics b = row_count; exception when others then b := 0; end;
    perform set_config('role', 'postgres', true);
    insert into t_res values (t.tabla, r, l, m, ca, b, d);
  end loop;
end $$;
select t_ataca(:B, :A) \gset
select t_ataca(null, :A) \gset

\echo -- Lo que B y anon consiguen con lo de A (todo en «solo yo»)
select rpad(tabla, 22) || rpad(coalesce(dueno, '-'), 12) || rpad(rol, 15) || 'lee ' || lee || ' · mete ' || mete || ' · cambia ' || cambia || ' · borra ' || borra from t_res where rol is not null and (lee > 0 or cambia > 0 or borra > 0 or mete <> 'no') order by rol, tabla;
select t_ok('se han mirado las ' || (select count(*) from t_res where rol is null) || ' tablas con los dos', (select count(*) from t_res where rol is not null) = 2 * (select count(*) from t_res where rol is null));
select t_ok('todas con RLS', not exists (select 1 from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity and relname not like 't\_%'));
select t_ok('sin cuenta: nada de nada', not exists (select 1 from t_res where rol = 'anon' and (lee > 0 or cambia > 0 or borra > 0 or mete = 'SÍ')));
select t_ok('B no cambia nada de A', not exists (select 1 from t_res where rol = 'authenticated' and cambia > 0));
select t_ok('B no borra nada de A', not exists (select 1 from t_res where rol = 'authenticated' and borra > 0));
select t_ok('B no mete nada a nombre de A', not exists (select 1 from t_res where rol = 'authenticated' and mete = 'SÍ'));
-- Decidido así: el perfil (alias, nombre, foto) lo ve cualquiera con cuenta, el edit es para
-- todos, y el me gusta de A a un comentario de C se ve porque los de C son públicos
select t_ok('B solo lee de A el perfil, el edit y su me gusta en lo de C', not exists (select 1 from t_res where rol = 'authenticated' and lee > 0 and tabla not in ('edits', 'perfiles', 'megusta')));

\echo -- Funciones
select t_ok('sin cuenta solo se pueden llamar las 5 públicas', (select string_agg(p.proname, ',' order by p.proname) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'kiroku%' and has_function_privilege('anon', p.oid, 'execute') and p.prorettype <> 'trigger'::regtype and p.prosecdef) = 'kiroku_apoyo,kiroku_ics,kiroku_imagen,kiroku_kofi,kiroku_publico');
select t_ok('todas las que saltan RLS fijan su search_path', not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef and not coalesce(array_to_string(p.proconfig, ',') like '%search_path%', false)));
select t_ok('las demás miran quién llama: ' || coalesce(string_agg(p.proname, ', ' order by p.proname), 'todas'), count(*) = 0) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef and p.prorettype <> 'trigger'::regtype and has_function_privilege('authenticated', p.oid, 'execute') and p.prosrc not like '%auth.uid()%' and p.prosrc not like '%kiroku_soy_admin%' and p.proname not in ('kiroku_apoyo', 'kiroku_ics', 'kiroku_publico', 'kiroku_kofi', 'kiroku_imagen');

\echo -- Fotos (Storage)
insert into storage.objects (bucket_id, name, owner) values ('fotos', :A || '/x.webp', :A);
create or replace function t_foto(quien uuid, a uuid) returns text language plpgsql as $$
declare l int; b int; s text := 'no';
begin
  perform set_config('request.jwt.claim.sub', quien::text, true); perform set_config('role', 'authenticated', true);
  select count(*) into l from storage.objects where name like a || '/%';
  begin insert into storage.objects (bucket_id, name) values ('fotos', a || '/colada.webp'); s := 'SÍ'; exception when others then s := 'no'; end;
  delete from storage.objects where name like a || '/%'; get diagnostics b = row_count;
  perform set_config('role', 'postgres', true);
  return format('lee %s, sube %s, borra %s', l, s, b);
end $$;
select t_ok('B con las fotos de A: ' || r, r = 'lee 0, sube no, borra 0') from (select t_foto(:B, :A) as r) x;
