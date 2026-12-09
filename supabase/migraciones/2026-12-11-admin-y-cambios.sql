-- ============================================================================
-- KIROKU 記録 — 0.9.5: avisos de intercambio, límite semanal claro, uso de
-- AniList y panel del admin
--
-- Ejecutar ANTES de publicar la web 0.9.5 (la web 0.9.4 sigue funcionando
-- con esto puesto). Se puede ejecutar más de una vez.
--
-- Qué hace:
--  · avisos_cambio: a quien propone un intercambio le llega si se hizo o si se
--    lo rechazaron (lo ve al entrar y se borra al verlo).
--  · El límite de 3 intercambios en 7 días se mira también para el otro al
--    proponer, y el error dice de quién es y cuándo se libera el siguiente.
--    kiroku_cupo_cambios() dice cuántos llevas tú y los que tienen propuestas
--    contigo.
--  · uso: cada navegador manda cuántas peticiones ha hecho a AniList cada día
--    (y cuántas fallaron o salieron de la caché). Nadie la lee directamente.
--  · kiroku_admin_datos(): usuarios, actividad y uso de AniList. Solo el admin.
-- ============================================================================
begin;

-- ── Avisos de intercambio ───────────────────────────────────────────────────
create table if not exists public.avisos_cambio (
  id          uuid primary key default gen_random_uuid(),
  para        uuid not null references public.perfiles (id) on delete cascade,   -- quien propuso
  otro        uuid references public.perfiles (id) on delete set null,           -- quien contestó
  tipo        text not null check (tipo in ('hecho', 'rechazado')),
  da          integer not null,
  pide        integer not null,
  rareza      text not null,
  da_media    jsonb not null,
  pide_media  jsonb not null,
  da_brilla   boolean not null default false,
  pide_brilla boolean not null default false,
  creado      timestamptz not null default now()
);
create index if not exists avisos_cambio_para_idx on public.avisos_cambio (para);
alter table public.avisos_cambio enable row level security;
revoke all on public.avisos_cambio from anon, authenticated;
grant select, delete on public.avisos_cambio to authenticated;
drop policy if exists "avisos_cambio: ver los míos" on public.avisos_cambio;
create policy "avisos_cambio: ver los míos" on public.avisos_cambio for select to authenticated using (para = (select auth.uid()));
drop policy if exists "avisos_cambio: quitar los míos" on public.avisos_cambio;
create policy "avisos_cambio: quitar los míos" on public.avisos_cambio for delete to authenticated using (para = (select auth.uid()));

create or replace function public.kiroku_aviso_cambio(t public.intercambios, p_tipo text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.avisos_cambio (para, otro, tipo, da, pide, rareza, da_media, pide_media, da_brilla, pide_brilla)
  values (t.de, t.para, p_tipo, t.da, t.pide, t.rareza, t.da_media, t.pide_media, t.da_brilla, t.pide_brilla);
  -- Como mucho 30 sin ver por persona: se van los más viejos
  delete from public.avisos_cambio where id in (select id from public.avisos_cambio where para = t.de order by creado desc offset 30);
end $$;
revoke all on function public.kiroku_aviso_cambio(public.intercambios, text) from public, anon, authenticated;

-- ── Límite semanal ──────────────────────────────────────────────────────────
-- Cuándo se libera el siguiente (el más viejo de los últimos 7 días + 7 días)
create or replace function public.kiroku_cambios_libre(quien uuid)
returns timestamptz
language sql stable security definer set search_path = public
as $$ select min(hecho) + interval '7 days' from public.intercambios where (de = quien or para = quien) and hecho > now() - interval '7 days' $$;
revoke all on function public.kiroku_cambios_libre(uuid) from public, anon, authenticated;

-- El error lleva de quién es (yo / otro) y cuándo se libera, en UTC
create or replace function public.kiroku_cambio_tope_semana(quien uuid, etiqueta text)
returns void
language plpgsql stable security definer set search_path = public
as $$
begin
  if public.kiroku_cambios_semana(quien) >= 3 then
    raise exception 'kiroku_cambio_semana: tres intercambios por semana (% %)', etiqueta, to_char(public.kiroku_cambios_libre(quien) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
  end if;
end $$;
revoke all on function public.kiroku_cambio_tope_semana(uuid, text) from public, anon, authenticated;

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
  -- 0.9.5: también el otro (antes solo se veía al aceptar, sin decir de quién era)
  perform public.kiroku_cambio_tope_semana(yo, 'yo');
  perform public.kiroku_cambio_tope_semana(p_para, 'otro');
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
  -- Con los dos cerrojos puestos nadie más cambia sus cuentas: se mira antes de marcarlo
  perform public.kiroku_cambio_tope_semana(yo, 'yo');
  perform public.kiroku_cambio_tope_semana(t.de, 'otro');
  update public.intercambios set hecho = now() where id = p_id and hecho is null returning * into t;
  if not found then raise exception 'kiroku_cambio_id: esa propuesta ya no está'; end if;
  a := public.kiroku_cambia_saca(t.de, t.da, t.da_brilla);
  b := public.kiroku_cambia_saca(t.para, t.pide, t.pide_brilla);
  if a.rareza <> b.rareza then raise exception 'kiroku_cambio_rareza: tienen que ser de la misma rareza'; end if;
  n := public.kiroku_cambia_pon(t.para, a, t.da_brilla);
  m := public.kiroku_cambia_pon(t.de, b, t.pide_brilla);
  perform public.kiroku_aviso_cambio(t, 'hecho');
  -- Las propuestas que ya no se pueden cumplir se quedan: al aceptarlas lo dirán.
  -- Devuelve mis dos cartas como quedan (la que di puede haber salido del álbum)
  return jsonb_build_object('cartas', jsonb_build_array(to_jsonb(n)) || coalesce((select jsonb_agg(to_jsonb(x)) from public.cartas x where x.usuario = yo and x.media_id = t.pide), '[]'::jsonb),
                            'sale', case when exists (select 1 from public.cartas x where x.usuario = yo and x.media_id = t.pide) then null else t.pide end);
end $$;

-- Retirar la mía o rechazar la que me hacen (0.9.5: al rechazar, le llega un aviso)
create or replace function public.kiroku_retira(p_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare t public.intercambios;
begin
  delete from public.intercambios where id = p_id and hecho is null and (de = auth.uid() or para = auth.uid()) returning * into t;
  if found and t.para = auth.uid() then perform public.kiroku_aviso_cambio(t, 'rechazado'); end if;
end $$;
revoke all on function public.kiroku_propone(uuid, integer, integer), public.kiroku_intercambia(uuid), public.kiroku_retira(uuid) from public, anon;
grant execute on function public.kiroku_propone(uuid, integer, integer), public.kiroku_intercambia(uuid), public.kiroku_retira(uuid) to authenticated;

-- Cuántos llevas en 7 días y cuándo se libera el siguiente; lo mismo de cada
-- uno con quien tienes una propuesta abierta (para avisar antes de aceptar)
create or replace function public.kiroku_cupo_cambios()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'yo', jsonb_build_object('n', public.kiroku_cambios_semana(auth.uid()), 'libre', public.kiroku_cambios_libre(auth.uid())),
    'otros', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'n', public.kiroku_cambios_semana(o.id), 'libre', public.kiroku_cambios_libre(o.id)))
       from (select distinct case when de = auth.uid() then para else de end as id from public.intercambios
              where hecho is null and (de = auth.uid() or para = auth.uid())) o), '[]'::jsonb))
  where auth.uid() is not null;
$$;
revoke all on function public.kiroku_cupo_cambios() from public, anon;
grant execute on function public.kiroku_cupo_cambios() to authenticated;

-- ── Uso de AniList ──────────────────────────────────────────────────────────
-- Una fila por persona y día. La web va sumando y lo manda cada pocos minutos.
create table if not exists public.uso (
  usuario  uuid not null references public.perfiles (id) on delete cascade,
  dia      date not null,
  anilist  integer not null default 0 check (anilist >= 0),   -- peticiones que salieron
  fallos   integer not null default 0 check (fallos >= 0),    -- 429 y fallos de red
  cache    integer not null default 0 check (cache >= 0),     -- respuestas sacadas de la caché
  version  text not null default '' check (char_length(version) <= 20),
  editado  timestamptz not null default now(),
  primary key (usuario, dia)
);
alter table public.uso enable row level security;
revoke all on public.uso from anon, authenticated;

create or replace function public.kiroku_uso(p_dia date, p_anilist integer, p_fallos integer, p_cache integer, p_version text default '')
returns void
language plpgsql security definer set search_path = public
as $$
declare yo uuid := auth.uid();
begin
  if yo is null or not exists (select 1 from public.perfiles where id = yo) then return; end if;
  -- El día del navegador puede ir uno por delante o por detrás (husos)
  if p_dia is null or p_dia < current_date - 1 or p_dia > current_date + 1 then return; end if;
  insert into public.uso as u (usuario, dia, anilist, fallos, cache, version)
  values (yo, p_dia, least(greatest(coalesce(p_anilist, 0), 0), 5000), least(greatest(coalesce(p_fallos, 0), 0), 5000),
          least(greatest(coalesce(p_cache, 0), 0), 50000), left(coalesce(p_version, ''), 20))
  on conflict (usuario, dia) do update set
    anilist = least(u.anilist + excluded.anilist, 1000000), fallos = least(u.fallos + excluded.fallos, 1000000),
    cache = least(u.cache + excluded.cache, 1000000),
    version = case when excluded.version = '' then u.version else excluded.version end, editado = now();
  delete from public.uso where usuario = yo and dia < current_date - 90;
end $$;
revoke all on function public.kiroku_uso(date, integer, integer, integer, text) from public, anon;
grant execute on function public.kiroku_uso(date, integer, integer, integer, text) to authenticated;

-- ── Datos del admin ─────────────────────────────────────────────────────────
-- Cada usuario con su actividad y su uso de AniList de los últimos p_dias, el
-- total de cada día y unas cifras generales
create or replace function public.kiroku_admin_datos(p_dias integer default 14)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  d integer := least(greatest(coalesce(p_dias, 14), 1), 90);
  desde date := current_date - (least(greatest(coalesce(p_dias, 14), 1), 90) - 1);
begin
  if not public.kiroku_soy_admin() then raise exception 'kiroku_admin: solo el admin'; end if;
  return jsonb_build_object(
    'dias', d,
    'usuarios', coalesce((select jsonb_agg(jsonb_build_object(
        'id', p.id, 'alias', p.alias, 'nombre', p.nombre, 'avatar_url', p.avatar_url, 'creado', p.creado,
        'baneado_hasta', p.baneado_hasta, 'admin', exists (select 1 from public.admins a where a.usuario = p.id),
        've_archivo', p.ve_archivo,
        'entradas', (select count(*) from public.entradas e where e.usuario = p.id),
        'editado', (select max(e.editado) from public.entradas e where e.usuario = p.id),
        'cartas', (select count(*) from public.cartas c where c.usuario = p.id),
        'amigos', (select count(*) from public.amistades a where a.aceptada is not null and (a.de = p.id or a.para = p.id)),
        'cambios', (select count(*) from public.intercambios i where i.hecho is not null and (i.de = p.id or i.para = p.id)),
        'reportado', (select count(*) from public.reportes r where r.autor = p.id),
        'visto', (select max(u.editado) from public.uso u where u.usuario = p.id),
        'dias_activo', (select count(*) from public.uso u where u.usuario = p.id and u.dia >= desde),
        'anilist', (select coalesce(sum(u.anilist), 0) from public.uso u where u.usuario = p.id and u.dia >= desde),
        'fallos', (select coalesce(sum(u.fallos), 0) from public.uso u where u.usuario = p.id and u.dia >= desde),
        'cache', (select coalesce(sum(u.cache), 0) from public.uso u where u.usuario = p.id and u.dia >= desde),
        'hoy', (select coalesce(sum(u.anilist), 0) from public.uso u where u.usuario = p.id and u.dia = current_date),
        'version', (select u.version from public.uso u where u.usuario = p.id and u.version <> '' order by u.dia desc limit 1)
      ) order by p.creado) from public.perfiles p), '[]'::jsonb),
    'por_dia', coalesce((select jsonb_agg(jsonb_build_object('dia', g.dia, 'activos', coalesce(x.activos, 0), 'anilist', coalesce(x.anilist, 0),
        'fallos', coalesce(x.fallos, 0), 'cache', coalesce(x.cache, 0), 'altas', (select count(*) from public.perfiles p where p.creado::date = g.dia)) order by g.dia)
      from generate_series(desde, current_date, interval '1 day') as g(dia)
      left join (select u.dia, count(*) as activos, sum(u.anilist) as anilist, sum(u.fallos) as fallos, sum(u.cache) as cache
                   from public.uso u where u.dia >= desde group by u.dia) x on x.dia = g.dia::date), '[]'::jsonb),
    'totales', jsonb_build_object(
      'usuarios', (select count(*) from public.perfiles),
      'entradas', (select count(*) from public.entradas),
      'cartas', (select count(*) from public.cartas),
      'amistades', (select count(*) from public.amistades where aceptada is not null),
      'cambios', (select count(*) from public.intercambios where hecho is not null),
      'propuestas', (select count(*) from public.intercambios where hecho is null),
      'recomendaciones', (select count(*) from public.recomendaciones),
      'reportes', (select count(distinct entrada) from public.reportes),
      'fotos', (select count(*) from public.fotos),
      'activos_7', (select count(distinct usuario) from public.uso where dia > current_date - 7)));
end $$;
revoke all on function public.kiroku_admin_datos(integer) from public, anon;
grant execute on function public.kiroku_admin_datos(integer) to authenticated;

commit;

-- Tiene que salir «true»
select to_regclass('public.avisos_cambio') is not null and to_regclass('public.uso') is not null
   and to_regprocedure('public.kiroku_cupo_cambios()') is not null
   and to_regprocedure('public.kiroku_admin_datos(integer)') is not null
   and (select prosrc like '%kiroku_aviso_cambio%' from pg_proc where proname = 'kiroku_retira')
   and (select prosrc like '%kiroku_cambio_tope_semana(p_para%' from pg_proc where proname = 'kiroku_propone') as listo;
