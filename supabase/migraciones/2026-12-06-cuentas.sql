-- ============================================================================
-- KIROKU 記録 — 0.9.1: cuentas claras
--
-- Se pega entero en Supabase → SQL Editor → Run. Se puede ejecutar más de una
-- vez. La web nueva funciona antes y después (sin esto, el enlace público
-- cuenta como antes). Hace dos cosas:
--
-- 1. El enlace público cuenta como la web: los «contemplativos» (las series de
--    Doraemon y Shin-chan) no suman horas, episodios ni experiencia, y
--    «Terminados» cuenta una saga como un título (cifra nueva `vistos`).
-- 2. Visto = todos los episodios: lo que ya estaba en Visto o Revisto con el
--    progreso a medias se completa, si AniList dice el total y ya no se emite.
--    Sin tocar `editado`: no es actividad de nadie y no debe salir en la
--    «Actividad» de Operadores como recién hecho.
-- ============================================================================
begin;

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
    'perfil', (select jsonb_build_object('alias', alias, 'nombre', nombre, 'avatar_url', avatar_url, 'marco', marco, 'fondo', fondo, 'banner', banner, 'emblema', emblema, 'titulo', titulo, 'desde', creado::date) from p),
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


-- 2. Visto = todos los episodios (o capítulos)
alter table public.entradas disable trigger entradas_editado;
update public.entradas e
   set progreso = case when e.tipo = 'manga' then (e.media->>'chapters')::integer else (e.media->>'episodes')::integer end
 where e.estado in ('visto', 'revisto')
   and coalesce(e.media->>'status', '') not in ('RELEASING', 'NOT_YET_RELEASED')
   and case when e.tipo = 'manga' then jsonb_typeof(e.media->'chapters') = 'number' and (e.media->>'chapters')::numeric between 1 and 100000
                                       and e.progreso < (e.media->>'chapters')::numeric
            else jsonb_typeof(e.media->'episodes') = 'number' and (e.media->>'episodes')::numeric between 1 and 100000
                 and e.progreso < (e.media->>'episodes')::numeric end;
alter table public.entradas enable trigger entradas_editado;

commit;

-- Tiene que salir «true» en las dos columnas
select (select prosrc like '%contemplativo%' and prosrc like '%''vistos''%' from pg_proc where proname = 'kiroku_publico') as listo,
       not exists (select 1 from public.entradas e where e.estado in ('visto', 'revisto') and e.tipo <> 'manga'
                     and coalesce(e.media->>'status', '') not in ('RELEASING', 'NOT_YET_RELEASED')
                     and jsonb_typeof(e.media->'episodes') = 'number' and (e.media->>'episodes')::numeric between 1 and 100000
                     and e.progreso < (e.media->>'episodes')::numeric) as completos;
