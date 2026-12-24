-- ── El Gacha se sortea en la base de datos ───────────────────────────────────
-- (Eric, 24-12: «haz ya lo del gacha»; docs/ideas/gacha-servidor.md)
-- Hasta ahora la web elegía la carta y su rareza, y la base se lo creía. Ahora el
-- pozo (unos 6.000 títulos) y los sets viven aquí y sortea la base:
--   gacha_pozo / gacha_sets / gacha_estado   lo que puede salir
--   kiroku_pozo_guarda / kiroku_pozo_estado  rellenarlo (solo el admin: lo hace su
--                                            navegador, leyendo AniList; pozo.js)
--   kiroku_sets                              los miembros de cada set, para la web
--   kiroku_tira                              invocar y el Recuerdo del día
--   kiroku_adviento_abre                     las casillas, también la del 25 y el 6
-- Por dentro siguen kiroku_invoca y kiroku_adviento (tickets, piedad, brillo,
-- repetidas), así que las cuentas no cambian. Mientras el pozo esté sin rellenar
-- contestan «kiroku_gacha_vacio» y la web sigue como antes.
-- Las dos viejas se cierran después, con 2027-01-05-gacha-cierra.sql.
-- Ejecutar en el SQL Editor ANTES de publicar la web. Tiene que dar `listo = true`.
begin;

create table if not exists public.gacha_pozo (
  media_id  integer primary key check (media_id > 0),
  pozo      text not null check (pozo in ('anime', 'manga')),
  rareza    text not null check (rareza in ('n', 'r', 'sr', 'ssr')),
  media     jsonb not null check (jsonb_typeof(media) = 'object' and pg_column_size(media) <= 3000),
  general   boolean not null default false,   -- sale en el pozo completo; si no, solo en su set o en el Recuerdo
  visto     timestamptz not null default now()
);
create index if not exists gacha_pozo_idx on public.gacha_pozo (pozo, rareza) where general;
create table if not exists public.gacha_sets (
  set_id    text not null check (set_id ~ '^[a-z0-9-]{1,40}$'),
  media_id  integer not null references public.gacha_pozo (media_id) on delete cascade,
  orden     smallint not null default 0,
  puesto    timestamptz not null default now(),
  primary key (set_id, media_id)
);
create table if not exists public.gacha_estado (
  uno       boolean primary key default true check (uno),
  completo  timestamptz   -- la última vez que se rellenó entero
);
-- Nadie los toca a mano: solo las funciones de abajo
alter table public.gacha_pozo enable row level security;
alter table public.gacha_sets enable row level security;
alter table public.gacha_estado enable row level security;
revoke all on public.gacha_pozo, public.gacha_sets, public.gacha_estado from anon, authenticated;

-- Guardar una tanda (hasta 250 fichas). La rareza la pone la base con la nota.
-- Con `p_set`, esa lista pasa a ser el set. `p_fin`: ya está todo.
create or replace function public.kiroku_pozo_guarda(p_pozo text, p_lista jsonb, p_general boolean default false, p_set text default null, p_fin boolean default false)
returns integer
language plpgsql security definer set search_path = public
as $$
declare n integer;
begin
  if not public.kiroku_soy_admin() then raise exception 'kiroku_admin: solo el admin'; end if;
  if p_pozo not in ('anime', 'manga') then raise exception 'kiroku_gacha_pozo: pozo desconocido'; end if;
  if jsonb_typeof(p_lista) is distinct from 'array' or jsonb_array_length(p_lista) > 250 then raise exception 'kiroku_pozo_lista: hasta 250 fichas'; end if;
  insert into public.gacha_pozo as g (media_id, pozo, rareza, media, general, visto)
  select distinct on ((m->>'id')::integer) (m->>'id')::integer, p_pozo,
         case when s >= 85 then 'ssr' when s >= 78 then 'sr' when s >= 70 then 'r' else 'n' end, m, coalesce(p_general, false), now()
    from jsonb_array_elements(p_lista) m
    cross join lateral (select case when jsonb_typeof(m->'averageScore') = 'number' then (m->>'averageScore')::numeric else 0 end as s) x
   where jsonb_typeof(m) = 'object' and (m->>'id') ~ '^[1-9][0-9]{0,8}$'
  on conflict (media_id) do update set pozo = excluded.pozo, rareza = excluded.rareza, media = excluded.media,
     general = g.general or excluded.general, visto = now();
  get diagnostics n = row_count;
  if p_set is not null then
    if n < 10 then raise exception 'kiroku_pozo_set: faltan cartas en el set'; end if;
    delete from public.gacha_sets where set_id = p_set;
    insert into public.gacha_sets (set_id, media_id, orden)
    select p_set, (m->>'id')::integer, min(o) from jsonb_array_elements(p_lista) with ordinality t(m, o) group by 2;
  end if;
  if p_fin then
    -- No se da por bueno a medias: cada rareza de cada pozo tiene que tener cartas
    if (select count(*) from (select 1 from public.gacha_pozo where general group by pozo, rareza having count(*) >= 50) x) < 8 then
      raise exception 'kiroku_pozo_medias: el pozo está a medias';
    end if;
    insert into public.gacha_estado (completo) values (now()) on conflict (uno) do update set completo = now();
  end if;
  return n;
end $$;
revoke all on function public.kiroku_pozo_guarda(text, jsonb, boolean, text, boolean) from public, anon;
grant execute on function public.kiroku_pozo_guarda(text, jsonb, boolean, text, boolean) to authenticated;

-- Cómo está: para que el navegador del admin sepa qué falta. `faltan`: títulos que
-- alguien ha terminado y no están (solo el número de AniList, no de quién).
create or replace function public.kiroku_pozo_estado()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.kiroku_soy_admin() then raise exception 'kiroku_admin: solo el admin'; end if;
  return jsonb_build_object(
    'completo', (select completo from public.gacha_estado),
    'total', (select count(*) from public.gacha_pozo where general),
    'sets', coalesce((select jsonb_object_agg(set_id, puesto) from (select set_id, max(puesto) as puesto from public.gacha_sets group by set_id) s), '{}'::jsonb),
    'faltan', coalesce((select jsonb_agg(media_id) from (
        select distinct e.media_id from public.entradas e
         where e.estado in ('visto', 'revisto') and e.media_id is not null
           and not exists (select 1 from public.gacha_pozo g where g.media_id = e.media_id) limit 500) f), '[]'::jsonb));
end $$;
revoke all on function public.kiroku_pozo_estado() from public, anon;
grant execute on function public.kiroku_pozo_estado() to authenticated;

-- Los miembros de los sets que se pidan: { id: [ficha, …] } (los que no estén, no salen)
create or replace function public.kiroku_sets(p_sets text[])
returns jsonb
language sql stable security definer set search_path = public
as $$
  select coalesce(jsonb_object_agg(set_id, l), '{}'::jsonb) from (
    select s.set_id, jsonb_agg(g.media order by s.orden) as l
      from public.gacha_sets s join public.gacha_pozo g using (media_id)
     where auth.uid() is not null and s.set_id = any (p_sets[1:40]) group by s.set_id) x
$$;
revoke all on function public.kiroku_sets(text[]) from public, anon;
grant execute on function public.kiroku_sets(text[]) to authenticated;

-- Los sets de banner de un día, en el mismo orden que SETS en web/js/gacha.js (dos
-- por semana, contadas desde el lunes 1-1-2024; en Navidad, además, Invierno).
-- Al añadir un set allí, añadirlo aquí y en kiroku_premio (lo mira gacha-servidor.mjs).
create or replace function public.kiroku_sets_banner(p_pozo text, d date)
returns text[]
language sql immutable
as $$
  with l as (select case when p_pozo = 'anime' then array['leyendas', 'ghibli',
      'temporada-' || (array['winter', 'spring', 'summer', 'fall'])[extract(quarter from d)::integer] || '-' || extract(year from d)::integer,
      'noventa', 'dosmil', 'pelis', 'mecha', 'deporte', 'terror', 'romance', 'mente', 'isekai']
    else array['leyendas-m', 'manhwa', 'manhua', 'clasicos-m', 'seinen', 'terror-m', 'romance-m', 'deporte-m', 'mente-m', 'risa-m'] end as s),
  i as (select s, cardinality(s) as n, (((d - date '2024-01-01') / 7) * 2) % cardinality(s) as i from l)
  select array[s[i + 1], s[(i + 1) % n + 1]]
      || case when p_pozo = 'anime' and d between date '2026-12-20' and date '2027-01-06' then array['invierno'] else '{}'::text[] end from i
$$;
revoke all on function public.kiroku_sets_banner(text, date) from public, anon, authenticated;

-- Una rareza al azar con las tasas de siempre (las del Recuerdo son más generosas)
create or replace function public.kiroku_rareza_azar(p_diaria boolean)
returns text
language sql volatile
as $$ select case when p_diaria then case when t < 15 then 'ssr' when t < 40 then 'sr' when t < 75 then 'r' else 'n' end
                  else case when t < 3 then 'ssr' when t < 15 then 'sr' when t < 50 then 'r' else 'n' end end from (select random() * 100 as t) x $$;
revoke all on function public.kiroku_rareza_azar(boolean) from public, anon, authenticated;

-- Invocar: solo se dice el pozo, cuántas y, si acaso, el set. Con `p_diaria` (la
-- fecha de hoy del navegador), el Recuerdo: una carta de algo que hayas terminado
-- mientras te falte alguna; si no, del set o del pozo.
-- En un set no se sortea la rareza: todas pesan igual y las que te faltan, cuatro veces más.
create or replace function public.kiroku_tira(p_pozo text, p_n integer, p_set text default null, p_diaria date default null)
returns jsonb
language plpgsql volatile security definer set search_path = public
as $$
declare
  yo      uuid := auth.uid();
  est     public.gacha;
  hoy     date := public.kiroku_dia_madrid();
  piedad  integer;
  premio  boolean := false;   -- séptimo día seguido: SR o más
  modo    text;               -- 'recuerdo', 'set' o 'pozo'
  quiere  text[];
  rar     text;
  hubo    boolean := false;   -- ya ha salido una SR o más
  usadas  integer[] := '{}';
  f       public.gacha_pozo;
  cartas  jsonb := '[]'::jsonb;
begin
  if yo is null or not exists (select 1 from public.perfiles where id = yo) then raise exception 'kiroku_gacha_sesion: hace falta un perfil'; end if;
  if p_pozo is null or p_pozo not in ('anime', 'manga') then raise exception 'kiroku_gacha_pozo: pozo desconocido'; end if;
  if p_n is null or p_n < 1 or p_n > 10 then raise exception 'kiroku_gacha_cartas: de 1 a 10 cartas por invocación'; end if;
  if p_diaria is not null and p_n <> 1 then raise exception 'kiroku_gacha_diaria: la tirada del día es de una carta'; end if;
  if (select completo from public.gacha_estado) is null then raise exception 'kiroku_gacha_vacio: el pozo se está preparando'; end if;

  perform pg_advisory_xact_lock(hashtextextended('kiroku_gacha:' || yo::text, 0));
  insert into public.gacha (usuario) values (yo) on conflict (usuario) do nothing;
  select * into est from public.gacha where usuario = yo;
  piedad := case when p_pozo = 'anime' then est.piedad_anime else est.piedad_manga end;

  modo := case when p_set is null then 'pozo' else 'set' end;
  if p_diaria is not null then
    premio := (case when est.diaria = p_diaria - 1 then est.racha + 1 else 1 end) % 7 = 0;
    if exists (select 1 from public.entradas e join public.gacha_pozo g on g.media_id = e.media_id and g.pozo = p_pozo
                where e.usuario = yo and e.estado in ('visto', 'revisto')
                  and not exists (select 1 from public.cartas c where c.usuario = yo and c.media_id = e.media_id)) then modo := 'recuerdo'; end if;
  end if;
  if modo = 'set' then
    -- El de esta semana, con un día de margen por la hora de cada sitio
    if not (p_set = any (public.kiroku_sets_banner(p_pozo, hoy - 1) || public.kiroku_sets_banner(p_pozo, hoy) || public.kiroku_sets_banner(p_pozo, hoy + 1))) then
      raise exception 'kiroku_gacha_set: ese set no está esta semana';
    end if;
    if not exists (select 1 from public.gacha_sets where set_id = p_set) then raise exception 'kiroku_gacha_vacio: ese set se está preparando'; end if;
  end if;

  for i in 1..p_n loop
    f := null; quiere := null;
    if modo = 'pozo' then
      rar := case when p_diaria is null and piedad >= 29 then 'ssr' else public.kiroku_rareza_azar(p_diaria is not null) end;
      if premio and rar not in ('sr', 'ssr') then rar := 'sr'; end if;
      if p_n = 10 and i = 10 and not hubo and rar not in ('sr', 'ssr') then rar := 'sr'; end if;   -- ×10: una SR o más
      select g.* into f from public.gacha_pozo g
       where g.general and g.pozo = p_pozo and g.rareza = rar and g.media_id <> all (usadas) order by random() limit 1;
    else
      if premio then quiere := array['sr', 'ssr']; elsif p_diaria is null and piedad >= 29 then quiere := array['ssr']; end if;
      -- Dos vueltas: con la rareza que toca y, si no hay ninguna así, cualquiera
      for vuelta in 1..2 loop
        select g.* into f from public.gacha_pozo g left join public.cartas c on c.usuario = yo and c.media_id = g.media_id
         where g.media_id <> all (usadas) and (quiere is null or g.rareza = any (quiere))
           and case when modo = 'set' then g.media_id in (select s.media_id from public.gacha_sets s where s.set_id = p_set)
                    else g.pozo = p_pozo and g.media_id in (select e.media_id from public.entradas e where e.usuario = yo and e.estado in ('visto', 'revisto')) end
         order by -ln(1 - random()) / case when c.media_id is null then 4 else 1 end limit 1;
        exit when f.media_id is not null;
        quiere := null;
      end loop;
    end if;
    if f.media_id is null then raise exception 'kiroku_gacha_vacio: no quedan cartas que sacar'; end if;
    hubo := hubo or f.rareza in ('sr', 'ssr');
    piedad := case when f.rareza = 'ssr' then 0 else piedad + 1 end;
    usadas := usadas || f.media_id;
    cartas := cartas || jsonb_build_array(jsonb_build_object('media_id', f.media_id, 'rareza', f.rareza, 'media', f.media));
  end loop;
  return public.kiroku_invoca(p_pozo, cartas, p_diaria);
end $$;
revoke all on function public.kiroku_tira(text, integer, text, date) from public, anon;
grant execute on function public.kiroku_tira(text, integer, text, date) to authenticated;

-- Las casillas del adviento. En la del 25 y la del 6 la carta (una que no tengas
-- brillante) la elige la base, del pozo que digas.
create or replace function public.kiroku_adviento_abre(p_dia date, p_pozo text default 'anime')
returns jsonb
language plpgsql volatile security definer set search_path = public
as $$
declare
  yo  uuid := auth.uid();
  rar text := public.kiroku_rareza_azar(false);
  f   public.gacha_pozo;
begin
  if p_dia is null or p_dia not in (date '2026-12-25', date '2027-01-06') then return public.kiroku_adviento(p_dia); end if;
  if yo is null then raise exception 'kiroku_gacha_sesion: hace falta un perfil'; end if;
  if p_pozo is null or p_pozo not in ('anime', 'manga') then raise exception 'kiroku_gacha_pozo: pozo desconocido'; end if;
  if (select completo from public.gacha_estado) is null then raise exception 'kiroku_gacha_vacio: el pozo se está preparando'; end if;
  perform pg_advisory_xact_lock(hashtextextended('kiroku_gacha:' || yo::text, 0));
  select g.* into f from public.gacha_pozo g
   where g.general and g.pozo = p_pozo
     and not exists (select 1 from public.cartas c where c.usuario = yo and c.media_id = g.media_id and c.brillante)
   order by (g.rareza = rar) desc, random() limit 1;
  if f.media_id is null then raise exception 'kiroku_gacha_vacio: no quedan cartas que sacar'; end if;
  return public.kiroku_adviento(p_dia, jsonb_build_object('media_id', f.media_id, 'pozo', p_pozo, 'rareza', f.rareza, 'media', f.media));
end $$;
revoke all on function public.kiroku_adviento_abre(date, text) from public, anon;
grant execute on function public.kiroku_adviento_abre(date, text) to authenticated;

select to_regprocedure('public.kiroku_tira(text, integer, text, date)') is not null
   and to_regprocedure('public.kiroku_adviento_abre(date, text)') is not null
   and to_regprocedure('public.kiroku_pozo_guarda(text, jsonb, boolean, text, boolean)') is not null
   and to_regprocedure('public.kiroku_pozo_estado()') is not null
   and to_regprocedure('public.kiroku_sets(text[])') is not null
   and not has_table_privilege('authenticated', 'public.gacha_pozo', 'select, insert, update, delete')
   and not has_function_privilege('anon', 'public.kiroku_tira(text, integer, text, date)', 'execute') as listo;

commit;
