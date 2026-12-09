-- ============================================================================
-- KIROKU 記録 — 0.9.2: Eclipse, calendario, más tickets, intercambio sin
-- repetidas, fuera los fondos y la minifoto como foto de perfil
--
-- Se pega entero en Supabase → SQL Editor → Run. Se puede ejecutar más de una
-- vez. Antes, 2026-12-06-cuentas.sql. La web de la 0.9.1 sigue funcionando con
-- esto (solo añade columnas y cambia funciones).
-- ============================================================================
begin;

alter table public.cartas add column if not exists eclipse boolean not null default false;
alter table public.gacha add column if not exists calendario integer not null default 0 check (calendario >= 0);
alter table public.gacha add column if not exists cal_dia date;
alter table public.gacha add column if not exists cal_tickets integer not null default 0 check (cal_tickets >= 0);
alter table public.intercambios add column if not exists da_brilla boolean not null default false;
alter table public.intercambios add column if not exists pide_brilla boolean not null default false;

create or replace function public.kiroku_techo_tickets(quien uuid)
returns integer
language sql stable security definer set search_path = public
as $$
  with e as (
    select estado, nota, comentario, tipo, progreso,
           case when jsonb_typeof(media->'episodes') = 'number' then least((media->>'episodes')::numeric, 100000)::integer else 1 end as eps
      from public.entradas where usuario = quien and estado <> 'pendiente'
  ), s as (
    select count(*) filter (where estado in ('visto', 'revisto')) as terminados, count(nota) as notas,
           coalesce(sum(case when tipo = 'manga' then 0
                             when estado in ('visto', 'revisto') then greatest(progreso, eps, 1)
                             else progreso end), 0)::numeric * 10
             + count(*) filter (where estado in ('visto', 'revisto')) * 40
             + count(nota) * 5 + count(*) filter (where comentario <> '') * 5 + 10000 as xp
      from e
  )
  -- 0.9.2: 2 por terminado, 3 por saga completa (como mucho una por cada dos
  -- terminados), 1 por logro (64 como mucho), 1 por cada 10 notas y el calendario
  select least(1000000, 2 * floor(sqrt(s.xp / 25)) + 2 * s.terminados + ceil(1.5 * s.terminados) + 64 + floor(s.notas / 10) + 10
         + coalesce((select canjeados + 3 * cardinality(premios) + misiones + regalos + cal_tickets from public.gacha where usuario = quien), 0))::integer
    from s;
$$;

create or replace function public.kiroku_invoca(p_pozo text, p_cartas jsonb, p_diaria date default null)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  yo       uuid := auth.uid();
  est      public.gacha;
  c        jsonb;
  fila     public.cartas;
  nueva    boolean;
  brilla   boolean;
  eclipsa  boolean;
  piedad   integer;
  salida   jsonb := '[]'::jsonb;
  n        integer := jsonb_array_length(coalesce(p_cartas, '[]'::jsonb));
begin
  if yo is null or not exists (select 1 from public.perfiles where id = yo) then
    raise exception 'kiroku_gacha_sesion: hace falta un perfil';
  end if;
  if p_pozo not in ('anime', 'manga') then raise exception 'kiroku_gacha_pozo: pozo desconocido'; end if;
  if n < 1 or n > 10 then raise exception 'kiroku_gacha_cartas: de 1 a 10 cartas por invocación'; end if;
  if p_diaria is not null and n <> 1 then raise exception 'kiroku_gacha_diaria: la tirada del día es de una carta'; end if;
  -- El día del navegador puede ir algo por delante o por detrás del servidor
  if p_diaria is not null and abs(p_diaria - current_date) > 1 then
    raise exception 'kiroku_gacha_diaria: fecha fuera de plazo';
  end if;

  -- Una invocación cada vez por operador: el número del álbum y los
  -- contadores no se pisan aunque haya dos pestañas
  perform pg_advisory_xact_lock(hashtextextended('kiroku_gacha:' || yo::text, 0));
  insert into public.gacha (usuario) values (yo) on conflict (usuario) do nothing;
  select * into est from public.gacha where usuario = yo;

  if p_diaria is not null then
    if est.diaria is not null and est.diaria >= p_diaria then
      raise exception 'kiroku_gacha_diaria: la tirada de hoy ya está hecha';
    end if;
    est.racha := case when est.diaria = p_diaria - 1 then est.racha + 1 else 1 end;
    est.diaria := p_diaria;
  else
    est.gastados := est.gastados + n;
    if est.gastados > public.kiroku_techo_tickets(yo) then
      raise exception 'kiroku_gacha_tickets: no tienes tickets suficientes';
    end if;
  end if;

  if (select count(*) from public.cartas where usuario = yo) + n > 8000 then
    raise exception 'kiroku_gacha_tope: límite de 8000 cartas';
  end if;

  piedad := case when p_pozo = 'anime' then est.piedad_anime else est.piedad_manga end;
  for c in select * from jsonb_array_elements(p_cartas) loop
    if (c->>'rareza') not in ('n', 'r', 'sr', 'ssr') then raise exception 'kiroku_gacha_cartas: rareza desconocida'; end if;
    if p_diaria is null then
      piedad := case when c->>'rareza' = 'ssr' then 0 else least(piedad + 1, 1000) end;
    end if;
    -- El brillo (1 de cada 200; 1 de cada 50 en el Recuerdo) lo sortea la base
    -- de datos: lo que diga el navegador no cuenta
    brilla := random() < case when p_diaria is null then 1.0 / 200 else 1.0 / 50 end;
    eclipsa := random() < 1.0 / 1000;
    select * into fila from public.cartas where usuario = yo and media_id = (c->>'media_id')::integer;
    nueva := not found;
    if nueva then
      insert into public.cartas (usuario, media_id, pozo, rareza, media, numero, brillante, despierta, eclipse)
      values (yo, (c->>'media_id')::integer, p_pozo, c->>'rareza', c->'media',
              coalesce((select max(numero) from public.cartas where usuario = yo and pozo = p_pozo), 0) + 1,
              brilla, case when public.kiroku_visto(yo, (c->>'media_id')::integer) then now() end, eclipsa)
      returning * into fila;
    else
      -- Repetida: un fragmento, y se queda la ficha más reciente
      update public.cartas set veces = veces + 1, rareza = c->>'rareza', media = c->'media',
             brillante = brillante or brilla, eclipse = eclipse or eclipsa, editado = now()
       where usuario = yo and media_id = fila.media_id
      returning * into fila;
      est.fragmentos := est.fragmentos + 1;
    end if;
    salida := salida || jsonb_build_array(to_jsonb(fila) || jsonb_build_object('nueva', nueva, 'brilla', brilla, 'eclipsa', eclipsa));
  end loop;
  if p_diaria is null then
    if p_pozo = 'anime' then est.piedad_anime := piedad; else est.piedad_manga := piedad; end if;
  end if;

  update public.gacha set gastados = est.gastados, fragmentos = est.fragmentos, piedad_anime = est.piedad_anime,
         piedad_manga = est.piedad_manga, diaria = est.diaria, racha = est.racha, editado = now()
   where usuario = yo returning * into est;
  return jsonb_build_object('gacha', to_jsonb(est), 'cartas', salida);
end $$;

create or replace function public.kiroku_calendario(p_dia date)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  yo  uuid := auth.uid();
  est public.gacha;
  t   integer;
  f   integer;
begin
  if yo is null or not exists (select 1 from public.perfiles where id = yo) then raise exception 'kiroku_gacha_sesion: hace falta un perfil'; end if;
  if p_dia is null or abs(p_dia - current_date) > 1 then raise exception 'kiroku_calendario: fecha fuera de plazo'; end if;
  perform pg_advisory_xact_lock(hashtextextended('kiroku_gacha:' || yo::text, 0));
  insert into public.gacha (usuario) values (yo) on conflict (usuario) do nothing;
  select * into est from public.gacha where usuario = yo;
  if est.cal_dia is not null and est.cal_dia >= p_dia then raise exception 'kiroku_calendario: el de hoy ya está recogido'; end if;
  t := case when (est.calendario + 1) % 7 = 0 then 5 else 1 end;
  f := case when (est.calendario + 1) % 7 = 0 then 10 else 0 end;
  update public.gacha set calendario = calendario + 1, cal_dia = p_dia, cal_tickets = cal_tickets + t, fragmentos = fragmentos + f, editado = now()
   where usuario = yo returning * into est;
  return jsonb_build_object('gacha', to_jsonb(est), 'tickets', t, 'fragmentos', f);
end $$;

create or replace function public.kiroku_avatar()
returns trigger language plpgsql set search_path = public as $$
begin
  -- 0.9.2: también la minifoto como foto de perfil (la misma dirección que el
  -- emblema, que ya comprobó kiroku_emblema). Si cambia la minifoto, la foto se va.
  if new.avatar_url is not null
     and new.avatar_url !~ '^https://(cdn\.discordapp\.com|lh[0-9]+\.googleusercontent\.com)/'
     and new.avatar_url is distinct from new.emblema then
    new.avatar_url := null;
  end if;
  return new;
end $$;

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
  -- Los fondos se quitaron en la 0.9.2: solo queda el banner
  if p_fondo is not null and p_fondo <> 'banner' then raise exception 'kiroku_cosmetico: ese fondo ya no existe'; end if;
  if t is not null and n < 5 then raise exception 'kiroku_cosmetico: el título propio pide 5 cartas brillantes'; end if;
  if p_fondo = 'banner' and b is null then raise exception 'kiroku_cosmetico: falta elegir el banner'; end if;
  -- El banner es de una carta despertada. El que ya llevabas se queda hasta que lo cambies.
  if b is not null and not exists (select 1 from public.perfiles where id = yo and fondo = 'banner' and banner = b)
     and not exists (select 1 from public.cartas c join public.entradas e on e.usuario = c.usuario and e.media_id = c.media_id
                      where c.usuario = yo and e.estado in ('visto', 'revisto') and e.media->>'bannerImage' = b) then
    raise exception 'kiroku_cosmetico: el banner pide la carta despertada de ese título';
  end if;
  update public.perfiles set marco = p_marco, fondo = p_fondo, titulo = t, banner = b where id = yo;
  if not found then raise exception 'kiroku_gacha_sesion: hace falta un perfil'; end if;
  return jsonb_build_object('marco', p_marco, 'fondo', p_fondo, 'titulo', t, 'banner', b);
end $$;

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

create or replace function public.kiroku_cambia_saca(quien uuid, m integer, brilla boolean)
returns public.cartas
language plpgsql security definer set search_path = public
as $$
declare fila public.cartas;
begin
  select * into fila from public.cartas where usuario = quien and media_id = m;
  if not found then raise exception 'kiroku_cambio_repetida: esa carta ya no está'; end if;
  if brilla and not fila.brillante then raise exception 'kiroku_cambio_repetida: esa carta ya no es brillante'; end if;
  if fila.veces >= 2 then
    update public.cartas set veces = veces - 1, brillante = brillante and not brilla, editado = now()
     where usuario = quien and media_id = m returning * into fila;
  else
    if fila.eclipse then raise exception 'kiroku_cambio_eclipse: la Eclipse no se cambia'; end if;
    delete from public.cartas where usuario = quien and media_id = m;
  end if;
  return fila;
end $$;

create or replace function public.kiroku_cambia_pon(quien uuid, c public.cartas, brilla boolean)
returns public.cartas
language plpgsql security definer set search_path = public
as $$
declare fila public.cartas;
begin
  update public.cartas set veces = veces + 1, brillante = brillante or brilla, editado = now()
   where usuario = quien and media_id = c.media_id returning * into fila;
  if found then return fila; end if;
  if (select count(*) from public.cartas where usuario = quien) >= 8000 then raise exception 'kiroku_gacha_tope: límite de 8000 cartas'; end if;
  insert into public.cartas (usuario, media_id, pozo, rareza, media, numero, brillante, despierta)
  values (quien, c.media_id, c.pozo, c.rareza, c.media, coalesce((select max(numero) from public.cartas where usuario = quien and pozo = c.pozo), 0) + 1,
          brilla, case when public.kiroku_visto(quien, c.media_id) then now() end)
  returning * into fila;
  return fila;
end $$;

create or replace function public.kiroku_propone(p_para uuid, p_da integer, p_pide integer)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  yo  uuid := auth.uid();
  a   public.cartas;
  b   public.cartas;
  que uuid;
begin
  if yo is null or not exists (select 1 from public.perfiles where id = yo) then raise exception 'kiroku_gacha_sesion: hace falta un perfil'; end if;
  if p_para = yo or p_da = p_pide or not public.kiroku_puede_ver(p_para) then raise exception 'kiroku_cambio: no se puede proponer'; end if;
  if not public.kiroku_acepta_recos(p_para) then raise exception 'kiroku_cambio_no_acepta: no acepta propuestas tuyas'; end if;
  perform pg_advisory_xact_lock(hashtextextended('kiroku_cambio:' || yo::text, 0));
  select * into a from public.cartas where usuario = yo and media_id = p_da;
  if not found then raise exception 'kiroku_cambio_repetida: esa carta ya no está'; end if;
  select * into b from public.cartas where usuario = p_para and media_id = p_pide;
  if not found then raise exception 'kiroku_cambio_repetida: esa carta ya no está'; end if;
  if (a.veces = 1 and a.eclipse) or (b.veces = 1 and b.eclipse) then raise exception 'kiroku_cambio_eclipse: la Eclipse no se cambia'; end if;
  if a.rareza <> b.rareza then raise exception 'kiroku_cambio_rareza: tienen que ser de la misma rareza'; end if;
  if (select count(*) from public.intercambios where de = yo and hecho is null) >= 10 then raise exception 'kiroku_cambio_tope: límite de 10 propuestas'; end if;
  if public.kiroku_cambios_semana(yo) >= 3 then raise exception 'kiroku_cambio_semana: tres intercambios por semana'; end if;
  insert into public.intercambios (de, para, da, pide, rareza, da_media, pide_media, da_brilla, pide_brilla)
  values (yo, p_para, p_da, p_pide, a.rareza, a.media, b.media, a.veces = 1 and a.brillante, b.veces = 1 and b.brillante) returning id into que;
  return que;
end $$;

create or replace function public.kiroku_intercambia(p_id uuid)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  yo uuid := auth.uid();
  t  public.intercambios;
  a  public.cartas;
  b  public.cartas;
  n  public.cartas;
  m  public.cartas;
begin
  if yo is null then raise exception 'kiroku_gacha_sesion: hace falta un perfil'; end if;
  select * into t from public.intercambios where id = p_id and para = yo and hecho is null;
  if not found then raise exception 'kiroku_cambio_id: esa propuesta ya no está'; end if;
  -- Siempre en el mismo orden: dos aceptando a la vez no se esperan el uno al otro
  perform pg_advisory_xact_lock(hashtextextended('kiroku_gacha:' || least(t.de, t.para)::text, 0));
  perform pg_advisory_xact_lock(hashtextextended('kiroku_gacha:' || greatest(t.de, t.para)::text, 0));
  update public.intercambios set hecho = now() where id = p_id and hecho is null returning * into t;
  if not found then raise exception 'kiroku_cambio_id: esa propuesta ya no está'; end if;
  -- El que se acaba de marcar ya cuenta
  if public.kiroku_cambios_semana(t.de) > 3 or public.kiroku_cambios_semana(t.para) > 3 then raise exception 'kiroku_cambio_semana: tres intercambios por semana'; end if;
  a := public.kiroku_cambia_saca(t.de, t.da, t.da_brilla);
  b := public.kiroku_cambia_saca(t.para, t.pide, t.pide_brilla);
  if a.rareza <> b.rareza then raise exception 'kiroku_cambio_rareza: tienen que ser de la misma rareza'; end if;
  n := public.kiroku_cambia_pon(t.para, a, t.da_brilla);
  m := public.kiroku_cambia_pon(t.de, b, t.pide_brilla);
  -- Las propuestas que ya no se pueden cumplir se quedan: al aceptarlas lo dirán.
  -- Devuelve mis dos cartas como quedan (la que di puede haber salido del álbum)
  return jsonb_build_object('cartas', jsonb_build_array(to_jsonb(n)) || coalesce((select jsonb_agg(to_jsonb(x)) from public.cartas x where x.usuario = yo and x.media_id = t.pide), '[]'::jsonb),
                            'sale', case when exists (select 1 from public.cartas x where x.usuario = yo and x.media_id = t.pide) then null else t.pide end);
end $$;

revoke all on function public.kiroku_techo_tickets(uuid) from public, anon, authenticated;
revoke all on function public.kiroku_avatar() from public, anon, authenticated;
revoke all on function public.kiroku_cambia_saca(uuid, integer, boolean), public.kiroku_cambia_pon(uuid, public.cartas, boolean) from public, anon, authenticated;
revoke all on function public.kiroku_calendario(date) from public, anon;
grant execute on function public.kiroku_calendario(date) to authenticated;
revoke all on function public.kiroku_publico(text) from public;
grant execute on function public.kiroku_publico(text) to anon, authenticated;
update public.perfiles set fondo = null where fondo is not null and fondo <> 'banner';

commit;

-- Tiene que salir «true»
select to_regprocedure('public.kiroku_calendario(date)') is not null
   and exists (select 1 from information_schema.columns where table_name = 'cartas' and column_name = 'eclipse')
   and (select prosrc like '%eclipsa%' from pg_proc where proname = 'kiroku_invoca')
   and (select prosrc like '%kiroku_cambia_saca%' from pg_proc where proname = 'kiroku_intercambia')
   and (select prosrc like '%cal_tickets%' from pg_proc where proname = 'kiroku_techo_tickets')
   and not exists (select 1 from public.perfiles where fondo is not null and fondo <> 'banner') as listo;
