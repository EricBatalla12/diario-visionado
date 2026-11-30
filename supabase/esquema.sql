-- ============================================================================
-- KIROKU 記録 — esquema de la base de datos (Supabase / Postgres)
--
-- Se pega entero en Supabase → SQL Editor → Run. Es idempotente: se puede
-- volver a ejecutar sin perder datos.
--
-- Reglas (Row Level Security):
--   · Hay que haber iniciado sesión para leer nada; un visitante anónimo no ve
--     ni perfiles ni archivos.
--   · Con sesión, se ven los perfiles de todos y los archivos públicos; un
--     archivo privado solo lo ven su dueño y los operadores que él añada.
--   · Las recomendaciones solo las ven quien las manda y quien las recibe, y
--     solo se mandan a quien las acepta (nadie, su lista o cualquiera).
--   · Las cartas del Gacha se leen como el archivo y solo se escriben con las
--     funciones kiroku_invoca, kiroku_canjea y kiroku_premio.
--   · Cada uno solo crea, cambia o borra lo suyo: la base de datos lo impone,
--     no solo la web.
--   · Sin sesión solo se puede llamar a kiroku_publico, que da un resumen de
--     quien haya activado su enlace público (apagado por defecto).
-- ============================================================================

-- ── Perfiles ────────────────────────────────────────────────────────────────
create table if not exists public.perfiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  alias       text not null unique
              check (alias ~ '^[a-z0-9_]{3,20}$'),
  nombre      text not null default 'Operador'
              check (char_length(nombre) between 1 and 24),
  avatar_url  text
              check (avatar_url is null or (avatar_url ~ '^https://' and char_length(avatar_url) <= 500)),
  creado      timestamptz not null default now()
);

-- ── Entradas del archivo ────────────────────────────────────────────────────
-- `media` es la ficha de AniList cacheada (portada, episodios, géneros…):
-- va con cada entrada para pintar sin preguntar a AniList y la refresca la web.
create table if not exists public.entradas (
  id          uuid primary key default gen_random_uuid(),
  usuario     uuid not null default auth.uid()
              references public.perfiles (id) on delete cascade,
  media_id    integer check (media_id is null or media_id > 0),
  media       jsonb check (media is null or pg_column_size(media) <= 16000),
  titulo      text not null check (char_length(titulo) between 1 and 120),
  tipo        text not null default 'anime'
              check (tipo in ('anime', 'manga', 'peli', 'serie')),
  estado      text not null default 'pendiente'
              check (estado in ('visto', 'viendo', 'pendiente', 'revisto', 'abandonado')),
  nota        numeric(3, 1) check (nota is null or nota between 0 and 10),
  comentario  text not null default '' check (char_length(comentario) <= 600),
  progreso    integer not null default 0 check (progreso between 0 and 100000),
  anio        smallint check (anio is null or anio between 1900 and 2200),
  mes         smallint check (mes is null or mes between 1 and 12),
  generos     text[] not null default '{}' check (cardinality(generos) <= 20),
  creado      timestamptz not null default now(),
  editado     timestamptz not null default now()
);

create index if not exists entradas_usuario_idx on public.entradas (usuario);
create index if not exists entradas_media_idx   on public.entradas (media_id) where media_id is not null;
create index if not exists entradas_editado_idx on public.entradas (editado desc);

-- `editado` lo pone la base de datos, no el navegador (relojes desajustados).
-- Solo cuenta lo que cambia el operador: refrescar la ficha de AniList (`media`)
-- cada pocas horas no es actividad, y ponía todo el archivo como recién editado.
create or replace function public.kiroku_toca_editado()
returns trigger language plpgsql as $$
begin
  if (to_jsonb(new) - 'media' - 'editado') is distinct from (to_jsonb(old) - 'media' - 'editado') then
    new.editado := now();
  else
    new.editado := old.editado;
  end if;
  return new;
end $$;

drop trigger if exists entradas_editado on public.entradas;
create trigger entradas_editado
  before update on public.entradas
  for each row execute function public.kiroku_toca_editado();

-- El registro es abierto: un tope por usuario evita que alguien llene la base
-- de datos (el plan gratuito de Supabase tiene 500 MB).
create or replace function public.kiroku_tope_entradas()
returns trigger language plpgsql set search_path = public as $$
begin
  -- La web guarda con upsert y este trigger corre también cuando la fila ya
  -- existe: sin esto, con 5000 entradas no se podía ni cambiar una nota
  if exists (select 1 from public.entradas where id = new.id) then return new; end if;
  if (select count(*) from public.entradas where usuario = new.usuario) >= 5000 then
    raise exception 'Límite de 5000 entradas por operador';
  end if;
  return new;
end $$;

drop trigger if exists entradas_tope on public.entradas;
create trigger entradas_tope
  before insert on public.entradas
  for each row execute function public.kiroku_tope_entradas();

-- ── Seguridad por filas ─────────────────────────────────────────────────────
alter table public.perfiles enable row level security;
alter table public.entradas enable row level security;

-- Sin sesión no hay nada que leer ni escribir
revoke all on public.perfiles, public.entradas from anon;
grant select, delete on public.perfiles to authenticated;   -- insert y update, por columnas: ver «Permisos mínimos»
grant select, insert, update, delete on public.entradas to authenticated;

drop policy if exists "perfiles: leer con sesión" on public.perfiles;
create policy "perfiles: leer con sesión" on public.perfiles
  for select to authenticated using (true);

drop policy if exists "perfiles: crear el propio" on public.perfiles;
create policy "perfiles: crear el propio" on public.perfiles
  for insert to authenticated with check (id = (select auth.uid()));

drop policy if exists "perfiles: cambiar el propio" on public.perfiles;
create policy "perfiles: cambiar el propio" on public.perfiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists "perfiles: borrar el propio" on public.perfiles;
create policy "perfiles: borrar el propio" on public.perfiles
  for delete to authenticated using (id = (select auth.uid()));

-- La lectura de entradas depende de la privacidad: ver la sección final
drop policy if exists "entradas: leer con sesión" on public.entradas;

drop policy if exists "entradas: crear las propias" on public.entradas;
create policy "entradas: crear las propias" on public.entradas
  for insert to authenticated with check (usuario = (select auth.uid()));

drop policy if exists "entradas: cambiar las propias" on public.entradas;
create policy "entradas: cambiar las propias" on public.entradas
  for update to authenticated
  using (usuario = (select auth.uid())) with check (usuario = (select auth.uid()));

drop policy if exists "entradas: borrar las propias" on public.entradas;
create policy "entradas: borrar las propias" on public.entradas
  for delete to authenticated using (usuario = (select auth.uid()));

-- ── Privacidad: perfiles privados y operadores permitidos ──────────────────

alter table public.perfiles add column if not exists privado boolean not null default false;

create table if not exists public.permisos (
  dueno     uuid not null default auth.uid() references public.perfiles (id) on delete cascade,
  invitado  uuid not null references public.perfiles (id) on delete cascade,
  creado    timestamptz not null default now(),
  primary key (dueno, invitado),
  check (dueno <> invitado)
);
create index if not exists permisos_invitado_idx on public.permisos (invitado);

-- ¿Puede quien ha iniciado sesión ver el archivo de `objetivo`?
-- security definer: consulta perfiles y permisos sin pasar por sus propias
-- reglas (si no, las reglas de entradas y de permisos se llamarían en bucle).
create or replace function public.kiroku_puede_ver(objetivo uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select objetivo = auth.uid()
      or not coalesce((select privado from public.perfiles where id = objetivo), false)
      or exists (select 1 from public.permisos where dueno = objetivo and invitado = auth.uid());
$$;
revoke all on function public.kiroku_puede_ver(uuid) from public, anon;
grant execute on function public.kiroku_puede_ver(uuid) to authenticated;

-- De quién se puede leer: lo propio, lo público y lo privado que te dejan ver.
-- Es lo mismo que kiroku_puede_ver pero de una vez: la regla la calcula una
-- sola vez por consulta en lugar de una por fila.
create or replace function public.kiroku_visibles()
returns setof uuid
language sql stable security definer set search_path = public
as $$
  select id from public.perfiles p
   where auth.uid() is not null
     and (p.id = auth.uid() or not p.privado
          or exists (select 1 from public.permisos q where q.dueno = p.id and q.invitado = auth.uid()));
$$;
revoke all on function public.kiroku_visibles() from public, anon;
grant execute on function public.kiroku_visibles() to authenticated;

-- Las entradas se leen solo si el archivo es tuyo, público o te han dado permiso
drop policy if exists "entradas: leer con sesión" on public.entradas;
drop policy if exists "entradas: leer si se puede" on public.entradas;
create policy "entradas: leer si se puede" on public.entradas
  for select to authenticated using (usuario in (select public.kiroku_visibles()));

-- Permisos: cada uno ve los que da y los que recibe; solo el dueño los crea;
-- los borra el dueño (retirar) o el invitado (salirse)
alter table public.permisos enable row level security;
revoke all on public.permisos from anon;
grant select, insert, delete on public.permisos to authenticated;

drop policy if exists "permisos: ver los míos" on public.permisos;
create policy "permisos: ver los míos" on public.permisos
  for select to authenticated using (dueno = (select auth.uid()) or invitado = (select auth.uid()));

drop policy if exists "permisos: dar los míos" on public.permisos;
create policy "permisos: dar los míos" on public.permisos
  for insert to authenticated with check (dueno = (select auth.uid()));

drop policy if exists "permisos: quitar" on public.permisos;
create policy "permisos: quitar" on public.permisos
  for delete to authenticated using (dueno = (select auth.uid()) or invitado = (select auth.uid()));

-- ── Recomendaciones entre operadores ───────────────────────────────────────
-- Ver supabase/migraciones/2026-11-22-recomendaciones.sql para las reglas.

alter table public.perfiles add column if not exists recibe_recos text not null default 'todos';
alter table public.perfiles add column if not exists recos_max smallint not null default 3;
do $$ begin
  alter table public.perfiles add constraint perfiles_recibe_recos_check check (recibe_recos in ('nadie', 'lista', 'todos'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.perfiles add constraint perfiles_recos_max_check check (recos_max between 1 and 10);
exception when duplicate_object then null; end $$;

-- Quién puede recomendarte cuando eliges "solo mi lista"
create table if not exists public.permisos_reco (
  dueno       uuid not null default auth.uid() references public.perfiles (id) on delete cascade,
  autorizado  uuid not null references public.perfiles (id) on delete cascade,
  creado      timestamptz not null default now(),
  primary key (dueno, autorizado),
  check (dueno <> autorizado)
);
create index if not exists permisos_reco_autorizado_idx on public.permisos_reco (autorizado);

-- `media` es una ficha reducida de AniList (título, portada, formato…) para
-- pintar la carta del buzón; al añadirla al archivo se vuelve a pedir a AniList.
create table if not exists public.recomendaciones (
  id        uuid primary key default gen_random_uuid(),
  de        uuid not null default auth.uid() references public.perfiles (id) on delete cascade,
  para      uuid not null references public.perfiles (id) on delete cascade,
  media_id  integer not null check (media_id > 0),
  media     jsonb not null check (pg_column_size(media) <= 4000),
  mensaje   text not null default '' check (char_length(mensaje) <= 280),
  nota      numeric(3, 1) check (nota is null or nota between 0 and 10),
  creado    timestamptz not null default now(),
  unique (de, para, media_id),
  check (de <> para)
);
create index if not exists recomendaciones_para_idx on public.recomendaciones (para);

alter table public.entradas add column if not exists recomendado_por uuid
  references public.perfiles (id) on delete set null;

-- Si quien lo recomendó borra su cuenta, la base de datos pone null aquí, pero
-- la web puede tener aún su id en memoria y volver a mandarlo al guardar: en
-- vez de fallar (y reintentar sin fin), se guarda null.
create or replace function public.kiroku_limpia_recomendado()
returns trigger language plpgsql as $$
begin
  if new.recomendado_por is not null
     and not exists (select 1 from public.perfiles where id = new.recomendado_por) then
    new.recomendado_por := null;
  end if;
  return new;
end $$;

drop trigger if exists entradas_recomendado on public.entradas;
create trigger entradas_recomendado
  before insert or update on public.entradas
  for each row execute function public.kiroku_limpia_recomendado();

-- ¿Acepta `receptor` recomendaciones de quien ha iniciado sesión?
-- security definer: lee perfiles y permisos_reco sin depender de sus reglas.
create or replace function public.kiroku_acepta_recos(receptor uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select receptor <> auth.uid() and coalesce(
    (select case p.recibe_recos
              when 'todos' then true
              when 'lista' then exists (select 1 from public.permisos_reco r
                                         where r.dueno = receptor and r.autorizado = auth.uid())
              else false end
       from public.perfiles p where p.id = receptor),
    false);
$$;
revoke all on function public.kiroku_acepta_recos(uuid) from public, anon;
grant execute on function public.kiroku_acepta_recos(uuid) to authenticated;

-- Tope de pendientes: el que pone el receptor por remitente, y 200 en total
-- por remitente para que nadie llene la base de datos. El cerrojo evita que
-- dos envíos a la vez se cuelen los dos por encima del tope.
create or replace function public.kiroku_tope_recos()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  maximo smallint;
begin
  -- La regla de inserción ya lo impide; esto solo da un error que se entienda
  -- (el trigger corre antes que la regla)
  if not public.kiroku_acepta_recos(new.para) then
    raise exception 'kiroku_recos_no_acepta: este operador no acepta tus recomendaciones';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('kiroku_reco:' || new.de::text, 0));
  select recos_max into maximo from public.perfiles where id = new.para;
  if (select count(*) from public.recomendaciones where de = new.de and para = new.para) >= coalesce(maximo, 3) then
    raise exception 'kiroku_recos_max: este operador ya tiene % recomendaciones tuyas pendientes', coalesce(maximo, 3);
  end if;
  if (select count(*) from public.recomendaciones where de = new.de) >= 200 then
    raise exception 'kiroku_recos_total: límite de 200 recomendaciones pendientes';
  end if;
  return new;
end $$;

drop trigger if exists recomendaciones_tope on public.recomendaciones;
create trigger recomendaciones_tope
  before insert on public.recomendaciones
  for each row execute function public.kiroku_tope_recos();

-- ── Seguridad por filas ─────────────────────────────────────────────────────
alter table public.permisos_reco enable row level security;
alter table public.recomendaciones enable row level security;
revoke all on public.permisos_reco, public.recomendaciones from anon;
grant select, insert, delete on public.permisos_reco, public.recomendaciones to authenticated;

-- Lista de "pueden recomendarme": como la de privacidad
drop policy if exists "permisos_reco: ver los míos" on public.permisos_reco;
create policy "permisos_reco: ver los míos" on public.permisos_reco
  for select to authenticated using (dueno = (select auth.uid()) or autorizado = (select auth.uid()));

drop policy if exists "permisos_reco: dar los míos" on public.permisos_reco;
create policy "permisos_reco: dar los míos" on public.permisos_reco
  for insert to authenticated with check (dueno = (select auth.uid()));

drop policy if exists "permisos_reco: quitar" on public.permisos_reco;
create policy "permisos_reco: quitar" on public.permisos_reco
  for delete to authenticated using (dueno = (select auth.uid()) or autorizado = (select auth.uid()));

-- Recomendaciones: las ven y las borran remitente y receptor; solo se mandan
-- en tu nombre y a quien las acepta
drop policy if exists "recomendaciones: ver las mías" on public.recomendaciones;
create policy "recomendaciones: ver las mías" on public.recomendaciones
  for select to authenticated using (de = (select auth.uid()) or para = (select auth.uid()));

drop policy if exists "recomendaciones: mandar" on public.recomendaciones;
create policy "recomendaciones: mandar" on public.recomendaciones
  for insert to authenticated with check (de = (select auth.uid()) and public.kiroku_acepta_recos(para));

drop policy if exists "recomendaciones: resolver o cancelar" on public.recomendaciones;
create policy "recomendaciones: resolver o cancelar" on public.recomendaciones
  for delete to authenticated using (de = (select auth.uid()) or para = (select auth.uid()));

-- ── Gacha de cartas ─────────────────────────────────────────────────────────
-- Ver supabase/migraciones/2026-11-28-gacha-cartas.sql para las reglas.

create table if not exists public.cartas (
  usuario    uuid not null default auth.uid() references public.perfiles (id) on delete cascade,
  media_id   integer not null check (media_id > 0),
  pozo       text not null check (pozo in ('anime', 'manga')),
  rareza     text not null check (rareza in ('n', 'r', 'sr', 'ssr')),
  -- Ficha reducida de AniList (título, portada, nota, géneros…) para pintar la carta
  media      jsonb not null check (pg_column_size(media) <= 3000),
  numero     integer not null check (numero > 0),
  veces      integer not null default 1 check (veces between 1 and 100000),
  brillante  boolean not null default false,
  creado     timestamptz not null default now(),
  editado    timestamptz not null default now(),
  primary key (usuario, media_id)
);

create table if not exists public.gacha (
  usuario       uuid primary key default auth.uid() references public.perfiles (id) on delete cascade,
  gastados      integer not null default 0 check (gastados >= 0),
  fragmentos    integer not null default 0 check (fragmentos >= 0),
  canjeados     integer not null default 0 check (canjeados >= 0),
  premios       text[] not null default '{}' check (cardinality(premios) <= 200),
  piedad_anime  smallint not null default 0 check (piedad_anime between 0 and 1000),
  piedad_manga  smallint not null default 0 check (piedad_manga between 0 and 1000),
  diaria        date,
  racha         integer not null default 0 check (racha >= 0),
  misiones      integer not null default 0 check (misiones >= 0),   -- tickets ganados con las misiones semanales
  editado       timestamptz not null default now()
);
alter table public.gacha add column if not exists misiones integer not null default 0 check (misiones >= 0);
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

-- ── Seguridad por filas: se leen como el archivo, no se escriben a mano ────
alter table public.cartas enable row level security;
alter table public.gacha enable row level security;
revoke all on public.cartas, public.gacha from anon, authenticated;
grant select on public.cartas, public.gacha to authenticated;

drop policy if exists "cartas: leer si se puede" on public.cartas;
create policy "cartas: leer si se puede" on public.cartas
  for select to authenticated using (usuario in (select public.kiroku_visibles()));

drop policy if exists "gacha: leer si se puede" on public.gacha;
create policy "gacha: leer si se puede" on public.gacha
  for select to authenticated using (usuario in (select public.kiroku_visibles()));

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
         + coalesce((select canjeados + 3 * cardinality(premios) + misiones + regalos from public.gacha where usuario = quien), 0))::integer
    from s;
$$;
revoke all on function public.kiroku_techo_tickets(uuid) from public, anon, authenticated;

-- ── Invocar ────────────────────────────────────────────────────────────────
-- `p_cartas`: [{ media_id, rareza, media, brillante }], de 1 a 10, en el orden
-- en que salieron. Con `p_diaria` (la fecha de hoy del navegador) es el Recuerdo
-- del día: una sola carta (la web la elige entre lo que has terminado), gratis,
-- una vez por día, con más suerte de brillante (1 de cada 50), y lleva la racha.
-- Si no, gasta un ticket por carta.
-- La piedad la cuenta la base de datos: cada carta sin SSR suma uno en su
-- pozo; una SSR la pone a cero. El Recuerdo no la toca.
-- Devuelve { gacha: fila, cartas: [{ ...fila, nueva }] }.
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

-- ── Canjear fragmentos: 5 por ticket ───────────────────────────────────────
create or replace function public.kiroku_canjea(p_tickets integer default 1)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  yo  uuid := auth.uid();
  est public.gacha;
begin
  if yo is null then raise exception 'kiroku_gacha_sesion: hace falta un perfil'; end if;
  if p_tickets is null or p_tickets < 1 or p_tickets > 1000 then raise exception 'kiroku_gacha_canje: cantidad no válida'; end if;
  perform pg_advisory_xact_lock(hashtextextended('kiroku_gacha:' || yo::text, 0));
  update public.gacha set fragmentos = fragmentos - 5 * p_tickets, canjeados = canjeados + p_tickets, editado = now()
   where usuario = yo and fragmentos >= 5 * p_tickets
  returning * into est;
  if not found then raise exception 'kiroku_gacha_canje: no tienes fragmentos suficientes'; end if;
  return to_jsonb(est);
end $$;

-- ── Premio de un set completo (una vez por set) ────────────────────────────
-- Qué cartas forman cada set lo decide la web (salen de consultas a AniList).
create or replace function public.kiroku_premio(p_set text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  yo  uuid := auth.uid();
  est public.gacha;
begin
  if yo is null or not exists (select 1 from public.perfiles where id = yo) then
    raise exception 'kiroku_gacha_sesion: hace falta un perfil';
  end if;
  -- Solo los sets que existen (SETS en web/js/gacha.js): al añadir uno allí, hay que añadirlo aquí
  if p_set is null or not (p_set in ('leyendas', 'ghibli', 'noventa', 'dosmil', 'pelis', 'mecha', 'deporte', 'terror', 'romance',
       'mente', 'isekai', 'leyendas-m', 'manhwa', 'manhua', 'clasicos-m', 'seinen', 'terror-m', 'romance-m', 'deporte-m', 'mente-m', 'risa-m')
       or (p_set ~ '^temporada-(winter|spring|summer|fall)-20[0-9]{2}$'
           and right(p_set, 4)::integer between 2026 and extract(year from now())::integer + 1)) then
    raise exception 'kiroku_gacha_set: set no válido';
  end if;
  -- Los sets tienen de 16 a 50 cartas: con menos no puede estar completo
  if (select count(*) from public.cartas where usuario = yo) < 16 then
    raise exception 'kiroku_gacha_set: te faltan cartas';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('kiroku_gacha:' || yo::text, 0));
  insert into public.gacha (usuario) values (yo) on conflict (usuario) do nothing;
  update public.gacha set premios = premios || p_set, editado = now()
   where usuario = yo and not (p_set = any (premios))
  returning * into est;
  if not found then select * into est from public.gacha where usuario = yo; end if;
  return to_jsonb(est);
end $$;

revoke all on function public.kiroku_invoca(text, jsonb, date) from public, anon;
revoke all on function public.kiroku_canjea(integer) from public, anon;
revoke all on function public.kiroku_premio(text) from public, anon;
grant execute on function public.kiroku_invoca(text, jsonb, date) to authenticated;
grant execute on function public.kiroku_canjea(integer) to authenticated;
grant execute on function public.kiroku_premio(text) to authenticated;

-- ── Permisos mínimos ────────────────────────────────────────────────────────
-- Supabase da por defecto todos los permisos de las tablas nuevas a anon y
-- authenticated. Las reglas por filas ya lo paran, pero lo que no se usa, fuera.
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
revoke update on public.permisos, public.permisos_reco, public.recomendaciones from authenticated;
-- Del perfil se puede cambiar esto y nada más (ni el id ni la fecha de alta)
revoke insert, update on public.perfiles from authenticated;
grant insert (id, alias, nombre, avatar_url) on public.perfiles to authenticated;
grant update (alias, nombre, avatar_url, privado, recibe_recos, recos_max) on public.perfiles to authenticated;
revoke all on function public.kiroku_toca_editado(), public.kiroku_tope_entradas(),
  public.kiroku_limpia_recomendado(), public.kiroku_tope_recos() from public, anon, authenticated;
-- Lo que se cree en adelante empieza cerrado
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

-- Los avatares, solo de Discord o Google: uno de otro servidor le diría a su
-- dueño quién mira su perfil y desde dónde. Si no lo es, se queda sin foto.
create or replace function public.kiroku_avatar()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.avatar_url is not null
     and new.avatar_url !~ '^https://(cdn\.discordapp\.com|lh[0-9]+\.googleusercontent\.com)/' then
    new.avatar_url := null;
  end if;
  return new;
end $$;
revoke all on function public.kiroku_avatar() from public, anon, authenticated;
drop trigger if exists perfiles_avatar on public.perfiles;
create trigger perfiles_avatar
  before insert or update on public.perfiles
  for each row execute function public.kiroku_avatar();

-- ════════════════════════════════════════════════════════════════════════════
-- Logros permanentes, misiones, cosméticos, listas y enlace público
-- (2026-11-30-fase2.sql)
-- ════════════════════════════════════════════════════════════════════════════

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
-- Marco y fondo con 1 carta brillante y título propio con 5; el banner de un
-- título, con su carta despertada; la minifoto, con su brillante. No se gastan. Se ponen solo con kiroku_cosmeticos, que
-- las cuenta; qué marcos y fondos hay lo sabe la web (uno que no conozca, nada).
alter table public.perfiles add column if not exists marco text;
alter table public.perfiles add column if not exists fondo text;
alter table public.perfiles add column if not exists titulo text;
alter table public.perfiles add column if not exists banner text;
alter table public.perfiles add column if not exists escaparate jsonb not null default '{}';
alter table public.perfiles add column if not exists publico boolean not null default false;
do $$ begin
  alter table public.perfiles add constraint perfiles_marco_check check (marco is null or marco ~ '^[a-z]{2,16}$');
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.perfiles add constraint perfiles_fondo_check check (fondo is null or fondo ~ '^[a-z]{2,16}$');
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.perfiles add constraint perfiles_banner_check check (banner is null or (char_length(banner) <= 200
    and banner ~ '^https://s[0-9]+\.anilist\.co/file/anilistcdn/media/(anime|manga)/banner/[A-Za-z0-9._-]+$'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.perfiles add constraint perfiles_titulo_check check (titulo is null or (char_length(titulo) between 1 and 28 and titulo !~ '[[:cntrl:]]'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.perfiles add constraint perfiles_escaparate_check check (jsonb_typeof(escaparate) = 'object' and pg_column_size(escaparate) <= 1000);
exception when duplicate_object then null; end $$;
grant update (escaparate, publico) on public.perfiles to authenticated;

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

-- Pulir: 50 fragmentos hacen brillante una carta despertada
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
  update public.gacha set fragmentos = fragmentos - 50, editado = now() where usuario = yo and fragmentos >= 50 returning * into est;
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
