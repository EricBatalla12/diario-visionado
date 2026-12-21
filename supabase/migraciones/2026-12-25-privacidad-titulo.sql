-- 1.0 (D): privacidad por título. «Solo yo»: un título que nadie más ve.
-- Ejecutar en el SQL Editor de Supabase ANTES de publicar la web que lo usa.
-- Se puede ejecutar dos veces. Una web de antes no manda «solo_yo» y lo deja como estaba.

alter table public.entradas add column if not exists solo_yo boolean not null default false;

-- La regla de lectura de la tabla
drop policy if exists "entradas: leer si se puede" on public.entradas;
create policy "entradas: leer si se puede" on public.entradas
  for select to authenticated using (usuario in (select public.kiroku_visibles()) and (not solo_yo or usuario = (select auth.uid())));

-- La vista con los comentarios (la columna nueva, al final)

create or replace view public.entradas_ver with (security_barrier = true) as
  select e.id, e.usuario, e.media_id, e.media, e.titulo, e.tipo, e.estado, e.nota,
         case when e.usuario = auth.uid() then e.comentario
              when not e.oculto and e.usuario in (select public.kiroku_comentarios_visibles()) then e.comentario
              else '' end as comentario,
         case when e.usuario = auth.uid() then e.oculto else false end as oculto,
         e.progreso, e.anio, e.mes, e.generos, e.recomendado_por, e.creado, e.editado,
         -- 1.0 (D): al final (una vista solo admite columnas nuevas detrás)
         e.solo_yo
    from public.entradas e
   where e.usuario in (select public.kiroku_visibles()) and (not e.solo_yo or e.usuario = auth.uid());
revoke all on public.entradas_ver from public, anon, authenticated;
grant select on public.entradas_ver to authenticated;

-- ¿Puedo leer (y dar me gusta, o reportar) su comentario?
create or replace function public.kiroku_ve_comentario(p_entrada uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.entradas e
                  where e.id = p_entrada and btrim(e.comentario) <> '' and not e.oculto and not e.solo_yo and e.usuario <> auth.uid()
                    and e.usuario in (select public.kiroku_comentarios_visibles()));
$$;
revoke all on function public.kiroku_ve_comentario(uuid) from public, anon;
grant execute on function public.kiroku_ve_comentario(uuid) to authenticated;

-- El enlace público
create or replace function public.kiroku_publico(p_alias text)
returns jsonb
language sql stable security definer set search_path = public
as $$
  with p as (
    select * from public.perfiles where alias = lower(p_alias) and publico
  ), e as (
    select x.id, x.media_id, x.media, x.titulo, x.tipo, x.estado, x.nota, x.progreso, x.generos, x.creado, x.comentario,
           case when jsonb_typeof(x.media->'episodes') = 'number' then least(greatest((x.media->>'episodes')::numeric, 0), 100000)
                when x.tipo = 'peli' then 1 end as total,
           case when jsonb_typeof(x.media->'duration') = 'number' then least(greatest((x.media->>'duration')::numeric, 0), 1000) end as dura,
           case when jsonb_typeof(x.media->'chapters') = 'number' then least(greatest((x.media->>'chapters')::numeric, 0), 100000) end as caps,
           case when jsonb_typeof(x.media->'saga') = 'object' then x.media->'saga'->>'id' end as saga,
           -- Contemplativos (CONTEMPLATIVOS en stats.js): no suman horas, episodios, XP ni logros
           coalesce(x.media_id = any (array[501, 2471, 8687, 966, 138450]), false) as contemplativo
      from public.entradas x join p on p.id = x.usuario
     where not x.solo_yo   -- 1.0 (D)
  ), h as (
    select e.*,
           case when tipo = 'manga' then 0 when estado in ('visto', 'revisto') then coalesce(nullif(progreso, 0), total, 0)
                when estado in ('viendo', 'pausa', 'abandonado') then progreso else 0 end as eps,
           case when tipo <> 'manga' then 0 when estado in ('visto', 'revisto') then coalesce(nullif(progreso, 0), caps, 0)
                when estado in ('viendo', 'pausa', 'abandonado') then progreso else 0 end as leidos
      from e
  ), g as (
    select left(x.g, 40) as g, count(*) as n
      from h cross join lateral (
        select jsonb_array_elements_text(case when jsonb_typeof(h.media->'genres') = 'array' then h.media->'genres' else '[]'::jsonb end) as g
        union select unnest(h.generos)
      ) x
     where h.estado <> 'pendiente' group by 1 order by n desc, 1 limit 8
  ), fav as (
    select (v #>> '{}')::numeric as id, o
      from p cross join lateral jsonb_array_elements(case when jsonb_typeof(p.escaparate->'favoritos') = 'array' then p.escaparate->'favoritos' else '[]'::jsonb end) with ordinality t(v, o)
     where jsonb_typeof(v) = 'number'
  ), favoritos as (
    select h.titulo, h.nota, h.tipo, h.media, f.o::numeric as orden from fav f join h on h.media_id = f.id
    union all
    select * from (select h.titulo, h.nota, h.tipo, h.media, 100 - h.nota from h
       where h.nota is not null and h.media is not null and not exists (select 1 from fav) order by h.nota desc, h.creado desc limit 5) x
  ), car as (
    select (v #>> '{}')::numeric as id, o
      from p cross join lateral jsonb_array_elements(case when jsonb_typeof(p.escaparate->'cartas') = 'array' then p.escaparate->'cartas' else '[]'::jsonb end) with ordinality t(v, o)
     where jsonb_typeof(v) = 'number'
  ), cartas as (
    select c.media_id, c.pozo, c.rareza, c.media, c.numero, c.veces, c.brillante, r.o::numeric as orden
      from car r join public.cartas c on c.media_id = r.id join p on p.id = c.usuario
    union all
    select * from (select c.media_id, c.pozo, c.rareza, c.media, c.numero, c.veces, c.brillante, row_number() over (
             order by c.brillante desc, array_position(array['ssr', 'sr', 'r', 'n'], c.rareza), c.numero) as orden
        from public.cartas c join p on p.id = c.usuario where not exists (select 1 from car)) x where x.orden <= 5
  )
  select case when exists (select 1 from p) then jsonb_build_object(
    'perfil', (select jsonb_build_object('alias', alias, 'nombre', nombre, 'avatar_url', avatar_url, 'marco', marco, 'fondo', fondo, 'banner', banner, 'emblema', emblema, 'titulo', titulo, 'desde', creado::date,
        'eclipse', exists (select 1 from public.cartas c where c.usuario = p.id and c.eclipse)) from p),
    'cifras', (select jsonb_build_object(
        'titulos', count(distinct coalesce('s' || saga, id::text)),
        'terminados', count(*) filter (where estado in ('visto', 'revisto') and not contemplativo),
        -- Vistos: títulos (una saga es uno) con todas sus temporadas terminadas
        'vistos', (select count(*) from (select bool_and(estado in ('visto', 'revisto')) as t from h group by coalesce('s' || saga, id::text)) z where t),
        'viendo', count(*) filter (where estado = 'viendo'), 'pendientes', count(*) filter (where estado = 'pendiente'),
        'eps', coalesce(sum(eps) filter (where not contemplativo), 0), 'caps', coalesce(sum(leidos) filter (where not contemplativo), 0),
        'minutos', coalesce(sum(eps * coalesce(nullif(dura, 0), case tipo when 'peli' then 110 when 'serie' then 45 when 'manga' then 0 else 24 end)) filter (where not contemplativo), 0),
        'notas', count(nota) filter (where estado <> 'pendiente' and not contemplativo), 'media', round(avg(nota) filter (where estado <> 'pendiente' and not contemplativo), 2),
        'comentarios', count(*) filter (where estado <> 'pendiente' and not contemplativo and btrim(comentario) <> ''),
        'logros', (select count(*) from public.logros l join p on p.id = l.usuario),
        'cartas', (select count(*) from public.cartas c join p on p.id = c.usuario)) from h),
    'generos', coalesce((select jsonb_agg(jsonb_build_array(g, n) order by n desc, g) from g), '[]'::jsonb),
    'favoritos', coalesce((select jsonb_agg(jsonb_build_object('titulo', titulo, 'nota', nota, 'tipo', tipo, 'media', jsonb_build_object(
        'id', media->'id', 'type', media->'type', 'format', media->'format', 'title', media->'title', 'coverImage', media->'coverImage',
        'seasonYear', media->'seasonYear', 'countryOfOrigin', media->'countryOfOrigin')) order by orden)
        from (select * from favoritos order by orden limit 5) f), '[]'::jsonb),
    'cartas', coalesce((select jsonb_agg(to_jsonb(c) - 'orden' order by c.orden) from (select * from cartas order by orden limit 5) c), '[]'::jsonb),
    'listas', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'nombre', l.nombre, 'descripcion', l.descripcion, 'numerada', l.numerada, 'items', l.items) order by l.editado desc)
        from (select l.* from public.listas l join p on p.id = l.usuario where l.ve = 'enlace' order by l.editado desc limit 20) l), '[]'::jsonb)
  ) end;
$$;
revoke all on function public.kiroku_publico(text) from public;
grant execute on function public.kiroku_publico(text) to anon, authenticated;

-- El ranking de la semana
create or replace function public.kiroku_cuenta_semana(yo uuid, p_filas jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  r      public.entradas;
  viejo  public.entradas;
  marca  public.semana_marcas;
  habia  boolean;
  hay_marca boolean;
  base   integer;
  tope   integer;
  sube   integer;
  termina boolean;
  atemporal boolean;
  esta   boolean;
  manga  boolean;
  sumado integer;
  sumo_term boolean;
  total  jsonb;
  eps    integer := 0;
  caps   integer := 0;
  term   integer := 0;
  v_lunes date := public.kiroku_lunes();
begin
  -- Las cuentas nuevas están rellenando su archivo con lo que ya vieron: no
  -- cuentan hasta pasado un mes (0.9.9, Eric 12-12; antes, 7 días)
  if coalesce((select creado from public.perfiles where id = yo), now()) > now() - interval '30 days' then return; end if;
  for r in select * from jsonb_populate_recordset(null::public.entradas, p_filas) loop
    continue when r.media_id is null;
    select * into viejo from public.entradas e where e.id = r.id;
    habia := found;
    continue when habia and viejo.usuario <> yo;
    select * into marca from public.semana_marcas m where m.usuario = yo and m.media_id = r.media_id;
    hay_marca := found;
    base := greatest(coalesce(marca.progreso, 0), case when habia and viejo.media_id = r.media_id then viejo.progreso else 0 end);
    manga := coalesce(r.tipo, 'anime') = 'manga';
    total := case when manga then r.media->'chapters' else r.media->'episodes' end;
    tope := case when jsonb_typeof(total) = 'number' then least((total #>> '{}')::numeric, 100000)::integer else 100000 end;
    -- Como mucho 200 de una vez: lo que pase de ahí no cuenta
    sube := least(greatest(least(coalesce(r.progreso, 0), tope) - base, 0), 200);
    termina := coalesce(r.estado, 'pendiente') in ('visto', 'revisto') and not coalesce(marca.terminado, false)
       and not (habia and viejo.media_id = r.media_id and viejo.estado in ('visto', 'revisto'));
    atemporal := coalesce(r.estado, 'pendiente') in ('visto', 'revisto') and r.anio is null;
    -- 1.0 (D): lo de «Solo yo» tampoco cuenta (ni para el ranking, que ven otros),
    -- y quita lo que sumó esta semana. Sin la clave (web vieja), lo que había
    atemporal := atemporal or coalesce(r.solo_yo, case when habia then viejo.solo_yo end, false);
    esta := hay_marca and marca.lunes is not distinct from v_lunes;
    if atemporal then
      -- No suma, y se quita lo que este título sumó esta semana
      if esta then
        if manga then caps := caps - marca.sumado; else eps := eps - marca.sumado; end if;
        if marca.sumo_term then term := term - 1; end if;
      end if;
      sumado := 0; sumo_term := false;
    else
      if manga then caps := caps + sube; else eps := eps + sube; end if;
      if termina then term := term + 1; end if;
      sumado := case when esta then marca.sumado else 0 end + sube;
      sumo_term := (esta and marca.sumo_term) or termina;
    end if;
    insert into public.semana_marcas (usuario, media_id, progreso, terminado, lunes, sumado, sumo_term)
    values (yo, r.media_id, greatest(base, least(coalesce(r.progreso, 0), tope)),
            coalesce(r.estado, 'pendiente') in ('visto', 'revisto') or (habia and viejo.media_id = r.media_id and viejo.estado in ('visto', 'revisto')),
            v_lunes, sumado, sumo_term)
    on conflict (usuario, media_id) do update
      set progreso = greatest(semana_marcas.progreso, excluded.progreso), terminado = semana_marcas.terminado or excluded.terminado,
          lunes = excluded.lunes, sumado = excluded.sumado, sumo_term = excluded.sumo_term;
  end loop;
  if eps <> 0 or caps <> 0 or term <> 0 then
    insert into public.semana (usuario, lunes, episodios, capitulos, terminados) values (yo, v_lunes, greatest(eps, 0), greatest(caps, 0), greatest(term, 0))
    on conflict (usuario, lunes) do update
      set episodios = greatest(semana.episodios + eps, 0), capitulos = greatest(semana.capitulos + caps, 0),
          terminados = greatest(semana.terminados + term, 0);
    -- Se guardan 8 semanas
    delete from public.semana s where s.usuario = yo and s.lunes < v_lunes - 56;
  end if;
end $$;
revoke all on function public.kiroku_cuenta_semana(uuid, jsonb) from public, anon, authenticated;

-- Guardar (con «solo_yo»)
create or replace function public.kiroku_guarda(p_filas jsonb)
returns table (id uuid, editado timestamptz)
language plpgsql security definer set search_path = public
as $$
#variable_conflict use_column
begin
  if auth.uid() is null or not exists (select 1 from public.perfiles where perfiles.id = auth.uid()) then
    raise exception 'kiroku_guarda: hace falta un perfil' using errcode = '42501';
  end if;
  if jsonb_typeof(p_filas) is distinct from 'array' or jsonb_array_length(p_filas) > 200 then
    raise exception 'kiroku_guarda: de 1 a 200 filas' using errcode = '22023';
  end if;
  if jsonb_array_length(p_filas) <= 10 then
    perform public.kiroku_cuenta_semana(auth.uid(), p_filas);
    -- 1.0 (C): el diario, con lo de antes de guardar (importar, más de 10, no)
    perform public.kiroku_apunta_diario(auth.uid(), p_filas);
  end if;
  return query
  with r as (
    select * from jsonb_populate_recordset(null::public.entradas, p_filas)
  ), puestas as (
    insert into public.entradas as e (id, usuario, media_id, media, titulo, tipo, estado, nota, comentario, progreso, anio, mes, generos, recomendado_por, creado, solo_yo)
    select coalesce(r.id, gen_random_uuid()), auth.uid(), r.media_id, r.media, r.titulo, coalesce(r.tipo, 'anime'), coalesce(r.estado, 'pendiente'),
           r.nota, coalesce(r.comentario, ''), coalesce(r.progreso, 0), r.anio, r.mes, coalesce(r.generos, '{}'), r.recomendado_por, coalesce(r.creado, now()),
           coalesce(r.solo_yo, false)
      from r
    on conflict (id) do update set
      media_id = excluded.media_id, media = excluded.media, titulo = excluded.titulo, tipo = excluded.tipo, estado = excluded.estado,
      nota = excluded.nota, comentario = excluded.comentario, progreso = excluded.progreso, anio = excluded.anio, mes = excluded.mes,
      generos = excluded.generos, recomendado_por = excluded.recomendado_por, creado = excluded.creado,
      -- 1.0 (D): una web de antes no manda «solo_yo»: entonces se queda como estaba
      solo_yo = coalesce((select x.solo_yo from r x where x.id = e.id limit 1), e.solo_yo)
      where e.usuario = auth.uid()
    returning e.id, e.editado
  )
  select puestas.id, puestas.editado from puestas;
end $$;
revoke all on function public.kiroku_guarda(jsonb) from public, anon;
grant execute on function public.kiroku_guarda(jsonb) to authenticated;

-- El diario de otro
create or replace function public.kiroku_diario(p_usuario uuid, p_desde date)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'dia', (v.cuando at time zone 'Europe/Madrid')::date, 'media_id', v.media_id, 'manga', v.manga,
           'desde', v.desde, 'hasta', v.hasta, 'termina', v.termina)
         || case when p_usuario = auth.uid() then jsonb_build_object('cuando', v.cuando) else '{}'::jsonb end
         order by v.cuando, v.id), '[]'::jsonb)
    from public.visionados v
   where public.kiroku_puede_ver(p_usuario) and v.usuario = p_usuario
     and v.cuando >= (greatest(coalesce(p_desde, current_date), current_date - 800))::timestamp at time zone 'Europe/Madrid'
     and exists (select 1 from public.entradas e where e.usuario = v.usuario and e.media_id = v.media_id
                   and (not e.solo_yo or v.usuario = auth.uid()));   -- 1.0 (D)
$$;
revoke all on function public.kiroku_diario(uuid, date) from public, anon;
grant execute on function public.kiroku_diario(uuid, date) to authenticated;

-- Notas: las de un título «Solo yo» no las ve nadie más
create or replace function public.kiroku_solo_yo(p_quien uuid, p_media integer)
returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.entradas e where e.usuario = p_quien and e.media_id = p_media and e.solo_yo) $$;
revoke all on function public.kiroku_solo_yo(uuid, integer) from public, anon, authenticated;

create or replace function public.kiroku_notas(p_media integer)
returns jsonb
language sql stable security definer set search_path = public
as $$
  with vis as (select public.kiroku_comentarios_visibles() as id),
  raices as (
    select n.*, public.kiroku_llego(auth.uid(), n.media_id, n.episodio) as llego
      from public.notas_ep n
     where n.media_id = p_media and n.responde_a is null
       and (n.autor = auth.uid() or (n.autor in (select id from vis) and not public.kiroku_solo_yo(n.autor, n.media_id)))
  ), abiertas as (
    select * from raices where autor = auth.uid() or llego
  ), todas as (
    select a.id, a.autor, a.episodio, a.texto, a.responde_a, a.creado from abiertas a
    union all
    select r.id, r.autor, r.episodio, r.texto, r.responde_a, r.creado
      from public.notas_ep r join abiertas a on r.responde_a = a.id
     where r.autor = auth.uid() or (r.autor in (select id from vis) and not public.kiroku_solo_yo(r.autor, r.media_id))
  )
  select jsonb_build_object(
    'notas', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'episodio', t.episodio, 'texto', t.texto, 'responde_a', t.responde_a,
        'creado', t.creado, 'mia', t.autor = auth.uid(),
        'autor', jsonb_build_object('id', p.id, 'alias', p.alias, 'nombre', p.nombre, 'avatar_url', p.avatar_url))
        order by t.episodio, t.creado)
      from todas t join public.perfiles p on p.id = t.autor), '[]'::jsonb),
    'bloqueadas', coalesce((select jsonb_agg(jsonb_build_object('episodio', b.episodio, 'n', b.n) order by b.episodio)
      from (select episodio, count(*) as n from raices where autor <> auth.uid() and not llego group by episodio) b), '[]'::jsonb))
  where auth.uid() is not null;
$$;
revoke all on function public.kiroku_notas(integer) from public, anon;
grant execute on function public.kiroku_notas(integer) to authenticated;

-- Reacciones
create or replace function public.kiroku_reacciona(p_entrada uuid, p_emoji text)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  yo uuid := auth.uid();
  e  public.entradas;
begin
  if yo is null or not exists (select 1 from public.perfiles where id = yo) then raise exception 'kiroku_reac_sesion: hace falta un perfil'; end if;
  if p_emoji is null then
    delete from public.reacciones where entrada = p_entrada and usuario = yo;
    return 'quitada';
  end if;
  if public.kiroku_baneado(yo) then raise exception 'kiroku_baneado: estás baneado'; end if;
  if p_emoji not in ('fuego', 'llora', 'risa', 'susto', 'amor') then raise exception 'kiroku_reac_emoji: esa reacción no existe'; end if;
  select * into e from public.entradas where id = p_entrada;
  if not found or e.usuario = yo or e.estado not in ('visto', 'revisto') or e.solo_yo or e.usuario not in (select public.kiroku_visibles()) then
    raise exception 'kiroku_reac_falta: eso ya no se puede ver';
  end if;
  insert into public.reacciones (entrada, usuario, dueno, emoji) values (e.id, yo, e.usuario, p_emoji)
  on conflict (entrada, usuario) do update set emoji = excluded.emoji, creado = now();
  return 'puesta';
end $$;
revoke all on function public.kiroku_reacciona(uuid, text) from public, anon;
grant execute on function public.kiroku_reacciona(uuid, text) to authenticated;

create or replace function public.kiroku_reacciones(p_entradas uuid[])
returns jsonb
language sql stable security definer set search_path = public
as $$
  with e as (
    select x.id, x.usuario from public.entradas x
     where x.id = any (p_entradas[1:200]) and x.usuario in (select public.kiroku_visibles())
       and (not x.solo_yo or x.usuario = auth.uid())   -- 1.0 (D)
  ), r as (
    select r.*, e.usuario = auth.uid() as mia from public.reacciones r join e on e.id = r.entrada
     where not public.kiroku_bloqueo(r.usuario, auth.uid())
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'entrada', e.id,
    'cuenta', (select coalesce(jsonb_object_agg(c.emoji, c.n), '{}'::jsonb) from (select emoji, count(*) as n from r where r.entrada = e.id group by emoji) c),
    'mia', (select r.emoji from r where r.entrada = e.id and r.usuario = auth.uid()),
    'quien', case when e.usuario = auth.uid() then (select coalesce(jsonb_agg(jsonb_build_object('emoji', r.emoji, 'creado', r.creado,
                  'autor', jsonb_build_object('id', p.id, 'alias', p.alias, 'nombre', p.nombre, 'avatar_url', p.avatar_url)) order by r.creado desc), '[]'::jsonb)
                from r join public.perfiles p on p.id = r.usuario where r.entrada = e.id) end)), '[]'::jsonb)
    from e where auth.uid() is not null and exists (select 1 from r where r.entrada = e.id);
$$;
revoke all on function public.kiroku_reacciones(uuid[]) from public, anon;
grant execute on function public.kiroku_reacciones(uuid[]) to authenticated;

-- Tiene que dar true
select exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'entradas' and column_name = 'solo_yo')
   and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'entradas_ver' and column_name = 'solo_yo')
   and exists (select 1 from pg_proc where proname = 'kiroku_solo_yo')
   and position('solo_yo' in pg_get_functiondef('public.kiroku_publico(text)'::regprocedure)) > 0
   and position('solo_yo' in pg_get_functiondef('public.kiroku_cuenta_semana(uuid, jsonb)'::regprocedure)) > 0
   and position('solo_yo' in pg_get_functiondef('public.kiroku_guarda(jsonb)'::regprocedure)) > 0
   and position('solo_yo' in pg_get_functiondef('public.kiroku_diario(uuid, date)'::regprocedure)) > 0
   and position('solo_yo' in pg_get_functiondef('public.kiroku_notas(integer)'::regprocedure)) > 0
   and position('solo_yo' in pg_get_functiondef('public.kiroku_reacciones(uuid[])'::regprocedure)) > 0
   and position('solo_yo' in pg_get_functiondef('public.kiroku_reacciona(uuid, text)'::regprocedure)) > 0
   and position('solo_yo' in pg_get_functiondef('public.kiroku_ve_comentario(uuid)'::regprocedure)) > 0 as listo;
