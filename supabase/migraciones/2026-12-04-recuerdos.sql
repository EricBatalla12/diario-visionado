-- ============================================================================
-- KIROKU 記録 — Recuerdos: cosméticos con la primera brillante, banners por carta
-- despertada, minifoto, Recuerdo del día, despertar, pulir, regalos e intercambio
--
-- Se pega entero en Supabase → SQL Editor → Run. Se puede ejecutar más de una
-- vez. Antes hay que haber ejecutado 2026-12-01-banner.sql (si no, avisa y no
-- toca nada). Quita la tirada de la semana (2026-12-03-semanal.sql). Nadie
-- pierde cartas ni lo que lleva puesto.
-- ============================================================================
begin;

do $$ begin
  if to_regprocedure('public.kiroku_cosmeticos(text, text, text, text)') is null then
    raise exception 'Ejecuta antes supabase/migraciones/2026-12-01-banner.sql';
  end if;
end $$;

-- La tirada de la semana (2026-12-03) duró un día: la del día es ahora el Recuerdo
alter table public.gacha drop column if exists semanal;
alter table public.gacha add column if not exists regalos integer not null default 0 check (regalos >= 0);   -- tickets porque otro ha terminado una carta que le regalaste
alter table public.gacha add column if not exists busca jsonb not null default '[]';   -- cartas que buscas, para que otros las vean
do $$ begin
  alter table public.gacha add constraint gacha_busca_check check (jsonb_typeof(busca) = 'array' and jsonb_array_length(busca) <= 12 and pg_column_size(busca) <= 4000);
exception when duplicate_object then null; end $$;

-- Despertar: `despierta` es cuándo se despertó (la tienes y la has terminado).
-- `regalo_de`: quién te la regaló, mientras no la despiertes.
create or replace function public.kiroku_visto(quien uuid, m integer)
returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.entradas where usuario = quien and media_id = m and estado in ('visto', 'revisto')) $$;
revoke all on function public.kiroku_visto(uuid, integer) from public, anon, authenticated;
do $$ begin
  -- Solo la primera vez: las que ya tenías y has terminado, despiertas sin sorteo
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'cartas' and column_name = 'despierta') then
    alter table public.cartas add column despierta timestamptz;
    update public.cartas c set despierta = now() where public.kiroku_visto(c.usuario, c.media_id);
  end if;
end $$;
alter table public.cartas add column if not exists regalo_de uuid references public.perfiles (id) on delete set null;

create or replace function public.kiroku_techo_tickets(quien uuid)
returns integer
language sql stable security definer set search_path = public
as $$
  with e as (
    select estado, nota, comentario, tipo, progreso,
           case when jsonb_typeof(media->'episodes') = 'number' then least((media->>'episodes')::numeric, 100000)::integer else 1 end as eps
      from public.entradas where usuario = quien and estado <> 'pendiente'
  ), s as (
    select count(*) filter (where estado in ('visto', 'revisto')) as terminados,
           coalesce(sum(case when tipo = 'manga' then 0
                             when estado in ('visto', 'revisto') then greatest(progreso, eps, 1)
                             else progreso end), 0)::numeric * 10
             + count(*) filter (where estado in ('visto', 'revisto')) * 40
             + count(nota) * 5 + count(*) filter (where comentario <> '') * 5 + 10000 as xp
      from e
  )
  select least(1000000, 2 * floor(sqrt(s.xp / 25)) + s.terminados + 10
         + coalesce((select canjeados + 3 * cardinality(premios) + misiones + regalos from public.gacha where usuario = quien), 0))::integer
    from s;
$$;
revoke all on function public.kiroku_techo_tickets(uuid) from public, anon, authenticated;

drop function if exists public.kiroku_invoca(text, jsonb, date, integer);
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
    select * into fila from public.cartas where usuario = yo and media_id = (c->>'media_id')::integer;
    nueva := not found;
    if nueva then
      insert into public.cartas (usuario, media_id, pozo, rareza, media, numero, brillante, despierta)
      values (yo, (c->>'media_id')::integer, p_pozo, c->>'rareza', c->'media',
              coalesce((select max(numero) from public.cartas where usuario = yo and pozo = p_pozo), 0) + 1,
              brilla, case when public.kiroku_visto(yo, (c->>'media_id')::integer) then now() end)
      returning * into fila;
    else
      -- Repetida: un fragmento, y se queda la ficha más reciente
      update public.cartas set veces = veces + 1, rareza = c->>'rareza', media = c->'media',
             brillante = brillante or brilla, editado = now()
       where usuario = yo and media_id = fila.media_id
      returning * into fila;
      est.fragmentos := est.fragmentos + 1;
    end if;
    salida := salida || jsonb_build_array(to_jsonb(fila) || jsonb_build_object('nueva', nueva, 'brilla', brilla));
  end loop;
  if p_diaria is null then
    if p_pozo = 'anime' then est.piedad_anime := piedad; else est.piedad_manga := piedad; end if;
  end if;

  update public.gacha set gastados = est.gastados, fragmentos = est.fragmentos, piedad_anime = est.piedad_anime,
         piedad_manga = est.piedad_manga, diaria = est.diaria, racha = est.racha, editado = now()
   where usuario = yo returning * into est;
  return jsonb_build_object('gacha', to_jsonb(est), 'cartas', salida);
end $$;

revoke all on function public.kiroku_invoca(text, jsonb, date) from public, anon;
grant execute on function public.kiroku_invoca(text, jsonb, date) to authenticated;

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
  if p_fondo <> 'banner' and n < 1 then raise exception 'kiroku_cosmetico: el fondo pide 1 carta brillante'; end if;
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
revoke all on function public.kiroku_cosmeticos(text, text, text, text) from public, anon;
grant execute on function public.kiroku_cosmeticos(text, text, text, text) to authenticated;

-- Minifoto: un personaje de un título del que tienes la carta brillante. La
-- dirección solo puede ser la de un personaje de AniList.
alter table public.perfiles add column if not exists emblema text;
do $$ begin
  alter table public.perfiles add constraint perfiles_emblema_check check (emblema is null or (char_length(emblema) <= 200
    and emblema ~ '^https://s[0-9]+\.anilist\.co/file/anilistcdn/character/(large|medium)/[A-Za-z0-9._-]+$'));
exception when duplicate_object then null; end $$;
create or replace function public.kiroku_emblema(p_url text, p_media integer default null)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare yo uuid := auth.uid();
begin
  if yo is null then raise exception 'kiroku_gacha_sesion: hace falta un perfil'; end if;
  if p_url is not null and not exists (select 1 from public.cartas where usuario = yo and media_id = p_media and brillante) then
    raise exception 'kiroku_cosmetico: la minifoto pide la carta brillante de ese título';
  end if;
  update public.perfiles set emblema = p_url where id = yo;
  if not found then raise exception 'kiroku_gacha_sesion: hace falta un perfil'; end if;
  return jsonb_build_object('emblema', p_url);
end $$;
revoke all on function public.kiroku_emblema(text, integer) from public, anon;
grant execute on function public.kiroku_emblema(text, integer) to authenticated;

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
    'perfil', (select jsonb_build_object('alias', alias, 'nombre', nombre, 'avatar_url', avatar_url, 'marco', marco, 'fondo', fondo, 'banner', banner, 'emblema', emblema, 'titulo', titulo, 'desde', creado::date) from p),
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

-- ── Despertar, pulir, regalos e intercambio ─────────────────────────────────
-- Despertar: terminar un título cuya carta ya tenías. Una vez por carta, y 1 de
-- cada 5 sale brillante. Si te la regalaron, quien lo hizo gana un ticket.
create or replace function public.kiroku_despierta(p_ids integer[])
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  yo     uuid := auth.uid();
  fila   public.cartas;
  brilla boolean;
  salida jsonb := '[]'::jsonb;
begin
  if yo is null then raise exception 'kiroku_gacha_sesion: hace falta un perfil'; end if;
  if coalesce(cardinality(p_ids), 0) > 200 then raise exception 'kiroku_gacha_cartas: demasiadas cartas'; end if;
  perform pg_advisory_xact_lock(hashtextextended('kiroku_gacha:' || yo::text, 0));
  for fila in select * from public.cartas c where usuario = yo and media_id = any (p_ids) and despierta is null and public.kiroku_visto(yo, c.media_id) loop
    brilla := not fila.brillante and random() < 0.2;
    if fila.regalo_de is not null then
      insert into public.gacha (usuario, regalos) values (fila.regalo_de, 1)
      on conflict (usuario) do update set regalos = public.gacha.regalos + 1, editado = now();
    end if;
    update public.cartas set despierta = now(), regalo_de = null, brillante = brillante or brilla, editado = now()
     where usuario = yo and media_id = fila.media_id returning * into fila;
    salida := salida || jsonb_build_array(to_jsonb(fila) || jsonb_build_object('brilla', brilla));
  end loop;
  return salida;
end $$;

-- Pulir: 60 fragmentos hacen brillante una carta despertada
create or replace function public.kiroku_pule(p_media integer)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  yo   uuid := auth.uid();
  fila public.cartas;
  est  public.gacha;
begin
  if yo is null then raise exception 'kiroku_gacha_sesion: hace falta un perfil'; end if;
  perform pg_advisory_xact_lock(hashtextextended('kiroku_gacha:' || yo::text, 0));
  select * into fila from public.cartas where usuario = yo and media_id = p_media;
  if not found or fila.brillante or fila.despierta is null or not public.kiroku_visto(yo, p_media) then
    raise exception 'kiroku_pule: solo se pule una carta despertada que no sea ya brillante';
  end if;
  update public.gacha set fragmentos = fragmentos - 60, editado = now() where usuario = yo and fragmentos >= 60 returning * into est;
  if not found then raise exception 'kiroku_gacha_canje: no tienes fragmentos suficientes'; end if;
  update public.cartas set brillante = true, editado = now() where usuario = yo and media_id = p_media returning * into fila;
  return jsonb_build_object('gacha', to_jsonb(est), 'cartas', jsonb_build_array(to_jsonb(fila)));
end $$;

-- Una copia de `c` para `quien` (no da fragmento: no sale de una tirada)
create or replace function public.kiroku_pon_carta(quien uuid, c public.cartas, de_regalo uuid)
returns public.cartas
language plpgsql security definer set search_path = public
as $$
declare fila public.cartas;
begin
  update public.cartas set veces = veces + 1, editado = now() where usuario = quien and media_id = c.media_id returning * into fila;
  if found then return fila; end if;
  if (select count(*) from public.cartas where usuario = quien) >= 8000 then raise exception 'kiroku_gacha_tope: límite de 8000 cartas'; end if;
  insert into public.cartas (usuario, media_id, pozo, rareza, media, numero, despierta, regalo_de)
  values (quien, c.media_id, c.pozo, c.rareza, c.media, coalesce((select max(numero) from public.cartas where usuario = quien and pozo = c.pozo), 0) + 1,
          case when public.kiroku_visto(quien, c.media_id) then now() end, case when not public.kiroku_visto(quien, c.media_id) then de_regalo end)
  returning * into fila;
  return fila;
end $$;

-- Saca una copia repetida (siempre queda al menos una)
create or replace function public.kiroku_saca_carta(quien uuid, m integer)
returns public.cartas
language plpgsql security definer set search_path = public
as $$
declare fila public.cartas;
begin
  update public.cartas set veces = veces - 1, editado = now() where usuario = quien and media_id = m and veces >= 2 returning * into fila;
  if not found then raise exception 'kiroku_cambio_repetida: ya no está repetida'; end if;
  return fila;
end $$;
revoke all on function public.kiroku_pon_carta(uuid, public.cartas, uuid), public.kiroku_saca_carta(uuid, integer) from public, anon, authenticated;

-- Regalo: la repetida viaja con la recomendación. Sale de tu álbum al mandarla
-- y vuelve si la descartan o la cancelas; se recibe con kiroku_recibe_regalo.
alter table public.recomendaciones add column if not exists regalo boolean not null default false;
create or replace function public.kiroku_regalo()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.regalo then
      perform pg_advisory_xact_lock(hashtextextended('kiroku_gacha:' || new.de::text, 0));
      perform public.kiroku_saca_carta(new.de, new.media_id);
    end if;
    return new;
  end if;
  if old.regalo then update public.cartas set veces = veces + 1, editado = now() where usuario = old.de and media_id = old.media_id; end if;
  return old;
end $$;
revoke all on function public.kiroku_regalo() from public, anon, authenticated;
-- Después de la del tope (van por orden alfabético): si no se puede mandar, no sale la carta
drop trigger if exists recomendaciones_z_regalo on public.recomendaciones;
create trigger recomendaciones_z_regalo before insert on public.recomendaciones for each row execute function public.kiroku_regalo();
drop trigger if exists recomendaciones_z_devuelve on public.recomendaciones;
create trigger recomendaciones_z_devuelve after delete on public.recomendaciones for each row execute function public.kiroku_regalo();

create or replace function public.kiroku_recibe_regalo(p_reco uuid)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  yo   uuid := auth.uid();
  r    public.recomendaciones;
  c    public.cartas;
  fila public.cartas;
  habia boolean;
begin
  if yo is null then raise exception 'kiroku_gacha_sesion: hace falta un perfil'; end if;
  perform pg_advisory_xact_lock(hashtextextended('kiroku_gacha:' || yo::text, 0));
  update public.recomendaciones set regalo = false where id = p_reco and para = yo and regalo returning * into r;
  if not found then raise exception 'kiroku_regalo: ese regalo ya no está'; end if;
  select * into c from public.cartas where usuario = r.de and media_id = r.media_id;
  if not found then raise exception 'kiroku_regalo: ese regalo ya no está'; end if;
  select true into habia from public.cartas where usuario = yo and media_id = r.media_id;
  fila := public.kiroku_pon_carta(yo, c, r.de);
  return jsonb_build_object('cartas', jsonb_build_array(to_jsonb(fila) || jsonb_build_object('nueva', habia is null)));
end $$;

-- Intercambio: una repetida tuya por una repetida suya, de la misma rareza.
create table if not exists public.intercambios (
  id          uuid primary key default gen_random_uuid(),
  de          uuid not null references public.perfiles (id) on delete cascade,
  para        uuid not null references public.perfiles (id) on delete cascade,
  da          integer not null,
  pide        integer not null,
  rareza      text not null,
  da_media    jsonb not null,
  pide_media  jsonb not null,
  hecho       timestamptz,
  creado      timestamptz not null default now(),
  check (de <> para and da <> pide)
);
create unique index if not exists intercambios_uno_idx on public.intercambios (de, para, da, pide) where hecho is null;
create index if not exists intercambios_para_idx on public.intercambios (para);
alter table public.intercambios enable row level security;
revoke all on public.intercambios from anon, authenticated;
grant select on public.intercambios to authenticated;
drop policy if exists "intercambios: ver los míos" on public.intercambios;
create policy "intercambios: ver los míos" on public.intercambios
  for select to authenticated using (de = (select auth.uid()) or para = (select auth.uid()));

-- Cuántos ha hecho en los últimos 7 días
create or replace function public.kiroku_cambios_semana(quien uuid)
returns integer
language sql stable security definer set search_path = public
as $$ select count(*)::integer from public.intercambios where (de = quien or para = quien) and hecho > now() - interval '7 days' $$;
revoke all on function public.kiroku_cambios_semana(uuid) from public, anon, authenticated;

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
  select * into a from public.cartas where usuario = yo and media_id = p_da and veces >= 2;
  if not found then raise exception 'kiroku_cambio_repetida: ya no está repetida'; end if;
  select * into b from public.cartas where usuario = p_para and media_id = p_pide and veces >= 2;
  if not found then raise exception 'kiroku_cambio_repetida: ya no está repetida'; end if;
  if a.rareza <> b.rareza then raise exception 'kiroku_cambio_rareza: tienen que ser de la misma rareza'; end if;
  if (select count(*) from public.intercambios where de = yo and hecho is null) >= 10 then raise exception 'kiroku_cambio_tope: límite de 10 propuestas'; end if;
  if public.kiroku_cambios_semana(yo) >= 3 then raise exception 'kiroku_cambio_semana: tres intercambios por semana'; end if;
  insert into public.intercambios (de, para, da, pide, rareza, da_media, pide_media) values (yo, p_para, p_da, p_pide, a.rareza, a.media, b.media) returning id into que;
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
  a := public.kiroku_saca_carta(t.de, t.da);
  b := public.kiroku_saca_carta(t.para, t.pide);
  if a.rareza <> b.rareza then raise exception 'kiroku_cambio_rareza: tienen que ser de la misma rareza'; end if;
  n := public.kiroku_pon_carta(t.para, a, null);
  m := public.kiroku_pon_carta(t.de, b, null);
  -- Las propuestas que ya no se pueden cumplir se quedan: al aceptarlas lo dirán
  return jsonb_build_object('cartas', jsonb_build_array(to_jsonb(n), to_jsonb(b)));
end $$;

-- Retirar la mía o rechazar la que me hacen
create or replace function public.kiroku_retira(p_id uuid)
returns void
language sql security definer set search_path = public
as $$ delete from public.intercambios where id = p_id and hecho is null and (de = auth.uid() or para = auth.uid()) $$;

create or replace function public.kiroku_busca(p_items jsonb)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  yo  uuid := auth.uid();
  est public.gacha;
begin
  if yo is null or not exists (select 1 from public.perfiles where id = yo) then raise exception 'kiroku_gacha_sesion: hace falta un perfil'; end if;
  insert into public.gacha (usuario, busca) values (yo, p_items)
  on conflict (usuario) do update set busca = excluded.busca, editado = now() returning * into est;
  return to_jsonb(est);
end $$;
revoke all on function public.kiroku_despierta(integer[]), public.kiroku_pule(integer), public.kiroku_recibe_regalo(uuid),
  public.kiroku_propone(uuid, integer, integer), public.kiroku_intercambia(uuid), public.kiroku_retira(uuid), public.kiroku_busca(jsonb) from public, anon;
grant execute on function public.kiroku_despierta(integer[]), public.kiroku_pule(integer), public.kiroku_recibe_regalo(uuid),
  public.kiroku_propone(uuid, integer, integer), public.kiroku_intercambia(uuid), public.kiroku_retira(uuid), public.kiroku_busca(jsonb) to authenticated;

commit;

-- Para que la API vea el cambio al momento
notify pgrst, 'reload schema';

-- Tiene que salir «true»
select to_regprocedure('public.kiroku_intercambia(uuid)') is not null and to_regprocedure('public.kiroku_invoca(text, jsonb, date, integer)') is null as listo;
