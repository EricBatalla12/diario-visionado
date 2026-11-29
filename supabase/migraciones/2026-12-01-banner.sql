-- ============================================================================
-- KIROKU 記録 — fondo de perfil con el banner de un título
--
-- Se pega entero en Supabase → SQL Editor → Run. Se puede ejecutar más de una
-- vez. Antes hay que haber ejecutado 2026-11-30-fase2.sql (si no, avisa y no
-- toca nada). La web funciona antes y después de ejecutarla.
-- ============================================================================
begin;

do $$ begin
  if to_regprocedure('public.kiroku_publico(text)') is null then
    raise exception 'Ejecuta antes supabase/migraciones/2026-11-30-fase2.sql';
  end if;
end $$;

alter table public.perfiles add column if not exists banner text;
do $$ begin
  alter table public.perfiles add constraint perfiles_banner_check check (banner is null or (char_length(banner) <= 200
    and banner ~ '^https://s[0-9]+\.anilist\.co/file/anilistcdn/media/(anime|manga)/banner/[A-Za-z0-9._-]+$'));
exception when duplicate_object then null; end $$;

-- El fondo «banner» es el de un título: se guarda su dirección, que solo puede
-- ser la de un banner de AniList. (La de tres parámetros es la de antes.)
drop function if exists public.kiroku_cosmeticos(text, text, text);
create or replace function public.kiroku_cosmeticos(p_marco text, p_fondo text, p_titulo text, p_banner text default null)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  yo uuid := auth.uid();
  n  integer;
  t  text := nullif(btrim(p_titulo), '');
  b  text := case when p_fondo = 'banner' then p_banner end;
begin
  if yo is null then raise exception 'kiroku_gacha_sesion: hace falta un perfil'; end if;
  select count(*) into n from public.cartas where usuario = yo and brillante;
  if p_marco is not null and n < 1 then raise exception 'kiroku_cosmetico: el marco pide 1 carta brillante'; end if;
  if p_fondo is not null and n < 3 then raise exception 'kiroku_cosmetico: el fondo pide 3 cartas brillantes'; end if;
  if t is not null and n < 5 then raise exception 'kiroku_cosmetico: el título propio pide 5 cartas brillantes'; end if;
  if p_fondo = 'banner' and b is null then raise exception 'kiroku_cosmetico: falta elegir el banner'; end if;
  update public.perfiles set marco = p_marco, fondo = p_fondo, titulo = t, banner = b where id = yo;
  if not found then raise exception 'kiroku_gacha_sesion: hace falta un perfil'; end if;
  return jsonb_build_object('marco', p_marco, 'fondo', p_fondo, 'titulo', t, 'banner', b);
end $$;
revoke all on function public.kiroku_cosmeticos(text, text, text, text) from public, anon;
grant execute on function public.kiroku_cosmeticos(text, text, text, text) to authenticated;

-- El enlace público también lo enseña (lo único que cambia es «banner» en perfil)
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
           case when jsonb_typeof(x.media->'saga') = 'object' then x.media->'saga'->>'id' end as saga
      from public.entradas x join p on p.id = x.usuario
  ), h as (
    select e.*,
           case when tipo = 'manga' then 0 when estado in ('visto', 'revisto') then coalesce(nullif(progreso, 0), total, 0)
                when estado in ('viendo', 'abandonado') then progreso else 0 end as eps,
           case when tipo <> 'manga' then 0 when estado in ('visto', 'revisto') then coalesce(nullif(progreso, 0), caps, 0)
                when estado in ('viendo', 'abandonado') then progreso else 0 end as leidos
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
    'perfil', (select jsonb_build_object('alias', alias, 'nombre', nombre, 'avatar_url', avatar_url, 'marco', marco, 'fondo', fondo, 'banner', banner, 'titulo', titulo, 'desde', creado::date) from p),
    'cifras', (select jsonb_build_object(
        'titulos', count(distinct coalesce('s' || saga, id::text)), 'terminados', count(*) filter (where estado in ('visto', 'revisto')),
        'viendo', count(*) filter (where estado = 'viendo'), 'pendientes', count(*) filter (where estado = 'pendiente'),
        'eps', coalesce(sum(eps), 0), 'caps', coalesce(sum(leidos), 0),
        'minutos', coalesce(sum(eps * coalesce(nullif(dura, 0), case tipo when 'peli' then 110 when 'serie' then 45 when 'manga' then 0 else 24 end)), 0),
        'notas', count(nota) filter (where estado <> 'pendiente'), 'media', round(avg(nota) filter (where estado <> 'pendiente'), 2),
        'comentarios', count(*) filter (where estado <> 'pendiente' and btrim(comentario) <> ''),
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

commit;
