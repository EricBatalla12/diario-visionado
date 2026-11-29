-- ============================================================================
-- KIROKU 記録 — logros permanentes, misiones, cosméticos, listas y enlace público
--
-- Se pega entero en Supabase → SQL Editor → Run. Se puede ejecutar más de una
-- vez. Antes hay que haber ejecutado 2026-11-29-seguridad.sql (si no, avisa y
-- no toca nada). La web funciona antes y después de ejecutarla.
-- ============================================================================
begin;

do $$ begin
  if to_regprocedure('public.kiroku_visibles()') is null or to_regprocedure('public.kiroku_techo_tickets(uuid)') is null then
    raise exception 'Ejecuta antes supabase/migraciones/2026-11-29-seguridad.sql';
  end if;
end $$;

-- ── Los tickets de las misiones también cuentan al invocar ──────────────────
alter table public.gacha add column if not exists misiones integer not null default 0 check (misiones >= 0);

-- Techo de tickets de un operador. La base de datos no puede saber los ganados
-- exactos (los calcula la web, con logros incluidos), pero sí un máximo: el
-- nivel más alto posible con lo que tiene registrado, contando todos los
-- logros de sobra. Impide tirar sin límite llamando a la función a mano.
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
         + coalesce((select canjeados + 3 * cardinality(premios) + misiones from public.gacha where usuario = quien), 0))::integer
    from s;
$$;
revoke all on function public.kiroku_techo_tickets(uuid) from public, anon, authenticated;

-- ── Logros permanentes ──────────────────────────────────────────────────────
-- Se guardan al conseguirlos: ya no se pierden si deja de cumplirse lo que
-- piden. Cuáles se han conseguido lo sigue calculando la web, como el nivel.
create table if not exists public.logros (
  usuario  uuid not null default auth.uid() references public.perfiles (id) on delete cascade,
  logro    text not null check (logro ~ '^[a-z]{2,20}$'),
  creado   timestamptz not null default now(),
  primary key (usuario, logro)
);
alter table public.logros enable row level security;
revoke all on public.logros from anon, authenticated;
grant select, insert (usuario, logro) on public.logros to authenticated;

drop policy if exists "logros: leer si se puede" on public.logros;
create policy "logros: leer si se puede" on public.logros
  for select to authenticated using (usuario in (select public.kiroku_visibles()));
drop policy if exists "logros: apuntar los propios" on public.logros;
create policy "logros: apuntar los propios" on public.logros
  for insert to authenticated with check (usuario = (select auth.uid()));

create or replace function public.kiroku_tope_logros()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.logros where usuario = new.usuario) >= 150 then
    raise exception 'Límite de 150 logros por operador';
  end if;
  return new;
end $$;
revoke all on function public.kiroku_tope_logros() from public, anon, authenticated;
drop trigger if exists logros_tope on public.logros;
create trigger logros_tope before insert on public.logros
  for each row execute function public.kiroku_tope_logros();

-- ── Misiones semanales ──────────────────────────────────────────────────────
-- Tres por semana (cuáles, lo decide la web: son las mismas para todos). Al
-- entrar por primera vez en la semana se guardan las cifras de partida (`base`)
-- y cada misión cuenta lo hecho desde ahí. Cada una da 2 tickets, una vez.
create table if not exists public.misiones (
  usuario   uuid not null default auth.uid() references public.perfiles (id) on delete cascade,
  semana    integer not null check (semana between 0 and 10000),
  base      jsonb not null check (jsonb_typeof(base) = 'object' and pg_column_size(base) <= 2000),
  cobradas  text[] not null default '{}' check (cardinality(cobradas) <= 3),
  creado    timestamptz not null default now(),
  primary key (usuario, semana)
);
alter table public.misiones enable row level security;
revoke all on public.misiones from anon, authenticated;
grant select on public.misiones to authenticated;
drop policy if exists "misiones: ver las propias" on public.misiones;
create policy "misiones: ver las propias" on public.misiones
  for select to authenticated using (usuario = (select auth.uid()));

-- La semana empieza en lunes y se cuenta desde el lunes 1-1-2024, como en la
-- web. El día del navegador puede ir uno por delante o por detrás.
create or replace function public.kiroku_semana_valida(p_semana integer)
returns boolean language sql stable set search_path = public as $$
  select p_semana in (floor((current_date - 1 - date '2024-01-01') / 7.0)::integer,
                      floor((current_date     - date '2024-01-01') / 7.0)::integer,
                      floor((current_date + 1 - date '2024-01-01') / 7.0)::integer);
$$;
revoke all on function public.kiroku_semana_valida(integer) from public, anon, authenticated;

create or replace function public.kiroku_misiones(p_semana integer, p_base jsonb)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  yo   uuid := auth.uid();
  fila public.misiones;
begin
  if yo is null or not exists (select 1 from public.perfiles where id = yo) then
    raise exception 'kiroku_gacha_sesion: hace falta un perfil';
  end if;
  if not public.kiroku_semana_valida(p_semana) then raise exception 'kiroku_mision_semana: fecha fuera de plazo'; end if;
  insert into public.misiones (usuario, semana, base) values (yo, p_semana, p_base)
  on conflict (usuario, semana) do nothing;
  delete from public.misiones where usuario = yo and semana < p_semana - 8;
  select * into fila from public.misiones where usuario = yo and semana = p_semana;
  return to_jsonb(fila);
end $$;

-- Al añadir una misión en web/js/misiones.js hay que añadirla también aquí
create or replace function public.kiroku_mision_cobra(p_semana integer, p_mision text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  yo   uuid := auth.uid();
  fila public.misiones;
  est  public.gacha;
begin
  if yo is null then raise exception 'kiroku_gacha_sesion: hace falta un perfil'; end if;
  if not public.kiroku_semana_valida(p_semana) then raise exception 'kiroku_mision_semana: fecha fuera de plazo'; end if;
  if p_mision is null or not (p_mision in ('episodios', 'capitulos', 'terminados', 'peli', 'antiguo', 'reciente', 'notas', 'comentarios',
       'olvidado', 'corto', 'accion', 'comedia', 'drama', 'fantasia', 'misterio', 'cartas')) then
    raise exception 'kiroku_mision_id: misión desconocida';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('kiroku_gacha:' || yo::text, 0));
  update public.misiones set cobradas = cobradas || p_mision
   where usuario = yo and semana = p_semana and not (p_mision = any (cobradas)) and cardinality(cobradas) < 3
  returning * into fila;
  if not found then raise exception 'kiroku_mision_cobrada: ya está cobrada'; end if;
  insert into public.gacha (usuario) values (yo) on conflict (usuario) do nothing;
  update public.gacha set misiones = misiones + 2, editado = now() where usuario = yo returning * into est;
  return jsonb_build_object('gacha', to_jsonb(est), 'misiones', to_jsonb(fila));
end $$;
revoke all on function public.kiroku_misiones(integer, jsonb) from public, anon;
revoke all on function public.kiroku_mision_cobra(integer, text) from public, anon;
grant execute on function public.kiroku_misiones(integer, jsonb) to authenticated;
grant execute on function public.kiroku_mision_cobra(integer, text) to authenticated;

-- ── Cosméticos, escaparate y enlace público ─────────────────────────────────
-- Marco de avatar con 1 carta brillante, fondo de perfil con 3 y título propio
-- con 5. Las brillantes no se gastan. Se ponen solo con kiroku_cosmeticos, que
-- las cuenta; qué marcos y fondos hay lo sabe la web (uno que no conozca, nada).
alter table public.perfiles add column if not exists marco text;
alter table public.perfiles add column if not exists fondo text;
alter table public.perfiles add column if not exists titulo text;
alter table public.perfiles add column if not exists escaparate jsonb not null default '{}';
alter table public.perfiles add column if not exists publico boolean not null default false;
do $$ begin
  alter table public.perfiles add constraint perfiles_marco_check check (marco is null or marco ~ '^[a-z]{2,16}$');
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.perfiles add constraint perfiles_fondo_check check (fondo is null or fondo ~ '^[a-z]{2,16}$');
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.perfiles add constraint perfiles_titulo_check check (titulo is null or (char_length(titulo) between 1 and 28 and titulo !~ '[[:cntrl:]]'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.perfiles add constraint perfiles_escaparate_check check (jsonb_typeof(escaparate) = 'object' and pg_column_size(escaparate) <= 1000);
exception when duplicate_object then null; end $$;
grant update (escaparate, publico) on public.perfiles to authenticated;

create or replace function public.kiroku_cosmeticos(p_marco text, p_fondo text, p_titulo text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  yo uuid := auth.uid();
  n  integer;
  t  text := nullif(btrim(p_titulo), '');
begin
  if yo is null then raise exception 'kiroku_gacha_sesion: hace falta un perfil'; end if;
  select count(*) into n from public.cartas where usuario = yo and brillante;
  if p_marco is not null and n < 1 then raise exception 'kiroku_cosmetico: el marco pide 1 carta brillante'; end if;
  if p_fondo is not null and n < 3 then raise exception 'kiroku_cosmetico: el fondo pide 3 cartas brillantes'; end if;
  if t is not null and n < 5 then raise exception 'kiroku_cosmetico: el título propio pide 5 cartas brillantes'; end if;
  update public.perfiles set marco = p_marco, fondo = p_fondo, titulo = t where id = yo;
  if not found then raise exception 'kiroku_gacha_sesion: hace falta un perfil'; end if;
  return jsonb_build_object('marco', p_marco, 'fondo', p_fondo, 'titulo', t);
end $$;
revoke all on function public.kiroku_cosmeticos(text, text, text) from public, anon;
grant execute on function public.kiroku_cosmeticos(text, text, text) to authenticated;

-- ── Listas propias ──────────────────────────────────────────────────────────
-- `ve`: quién la ve. 'yo' (privada), 'operadores' (quien pueda ver tu archivo)
-- o 'enlace' (además, sale en el enlace público si lo tienes activado).
-- `items`: [{ id, t, c, y, f, n }], lo justo para pintarla (título, portada…).
create table if not exists public.listas (
  id           uuid primary key default gen_random_uuid(),
  usuario      uuid not null default auth.uid() references public.perfiles (id) on delete cascade,
  nombre       text not null check (char_length(btrim(nombre)) between 1 and 60),
  descripcion  text not null default '' check (char_length(descripcion) <= 280),
  numerada     boolean not null default false,
  ve           text not null default 'operadores' check (ve in ('yo', 'operadores', 'enlace')),
  items        jsonb not null default '[]'
               check (pg_column_size(items) <= 64000 and case when jsonb_typeof(items) = 'array' then jsonb_array_length(items) <= 100 else false end),
  creado       timestamptz not null default now(),
  editado      timestamptz not null default now()
);
create index if not exists listas_usuario_idx on public.listas (usuario);
alter table public.listas enable row level security;
revoke all on public.listas from anon, authenticated;
grant select, delete on public.listas to authenticated;
grant insert (id, usuario, nombre, descripcion, numerada, ve, items) on public.listas to authenticated;
grant update (nombre, descripcion, numerada, ve, items) on public.listas to authenticated;

drop policy if exists "listas: leer si se puede" on public.listas;
create policy "listas: leer si se puede" on public.listas
  for select to authenticated
  using (usuario = (select auth.uid()) or (ve <> 'yo' and usuario in (select public.kiroku_visibles())));
drop policy if exists "listas: crear las propias" on public.listas;
create policy "listas: crear las propias" on public.listas
  for insert to authenticated with check (usuario = (select auth.uid()));
drop policy if exists "listas: cambiar las propias" on public.listas;
create policy "listas: cambiar las propias" on public.listas
  for update to authenticated using (usuario = (select auth.uid())) with check (usuario = (select auth.uid()));
drop policy if exists "listas: borrar las propias" on public.listas;
create policy "listas: borrar las propias" on public.listas
  for delete to authenticated using (usuario = (select auth.uid()));

create or replace function public.kiroku_listas_cuida()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and (select count(*) from public.listas where usuario = new.usuario) >= 40 then
    raise exception 'kiroku_listas_tope: límite de 40 listas';
  end if;
  new.editado := now();
  return new;
end $$;
revoke all on function public.kiroku_listas_cuida() from public, anon, authenticated;
drop trigger if exists listas_cuida on public.listas;
create trigger listas_cuida before insert or update on public.listas
  for each row execute function public.kiroku_listas_cuida();

-- ── Enlace público ──────────────────────────────────────────────────────────
-- Lo único que se puede leer sin sesión. Las tablas siguen cerradas para anon:
-- esta función devuelve un resumen, y solo de quien lo haya activado
-- (perfiles.publico, apagado por defecto). Nada de comentarios ni del archivo
-- título a título: cifras, géneros, los favoritos, las cartas del escaparate y
-- las listas marcadas para el enlace. Si el alias no existe o no lo ha
-- activado devuelve null en los dos casos: no dice cuál.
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
    'perfil', (select jsonb_build_object('alias', alias, 'nombre', nombre, 'avatar_url', avatar_url, 'marco', marco, 'fondo', fondo, 'titulo', titulo, 'desde', creado::date) from p),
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
