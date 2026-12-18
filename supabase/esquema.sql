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
  if (to_jsonb(new) - 'media' - 'editado' - 'oculto') is distinct from (to_jsonb(old) - 'media' - 'editado' - 'oculto') then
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

-- ── Amigos y privacidad por amistad (0.9.4) ────────────────────────────────
-- 'todos' = cualquiera con sesión; 'amigos'; 'nadie' = solo tú. `privado` se
-- queda (la web vieja lo lee y lo escribe) y un trigger lo mantiene a la par.
alter table public.perfiles add column if not exists ve_archivo text not null default 'todos';
alter table public.perfiles add column if not exists ve_comentarios text not null default 'todos';
do $$ begin
  alter table public.perfiles add constraint perfiles_ve_archivo_check check (ve_archivo in ('todos', 'amigos', 'nadie'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.perfiles add constraint perfiles_ve_comentarios_check check (ve_comentarios in ('todos', 'amigos', 'nadie'));
exception when duplicate_object then null; end $$;
-- Cuándo aceptó las normas (aviso de spoilers) y hasta cuándo está baneado
alter table public.perfiles add column if not exists normas timestamptz;
alter table public.perfiles add column if not exists baneado_hasta timestamptz;
grant update (ve_archivo, ve_comentarios, normas) on public.perfiles to authenticated;


-- `privado` y `ve_archivo` dicen lo mismo: si la web vieja cambia `privado`,
-- se traduce; si cambia `ve_archivo`, `privado` lo sigue
create or replace function public.kiroku_sincroniza_privado()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if new.privado and new.ve_archivo = 'todos' then new.ve_archivo := 'amigos'; end if;
  elsif new.ve_archivo is not distinct from old.ve_archivo and new.privado is distinct from old.privado then
    new.ve_archivo := case when new.privado then 'amigos' else 'todos' end;
  end if;
  new.privado := new.ve_archivo <> 'todos';
  return new;
end $$;
revoke all on function public.kiroku_sincroniza_privado() from public, anon, authenticated;
drop trigger if exists perfiles_privado on public.perfiles;
create trigger perfiles_privado before insert or update on public.perfiles
  for each row execute function public.kiroku_sincroniza_privado();

-- ── Amigos ──────────────────────────────────────────────────────────────────
-- Una fila por pareja (en cualquier sentido): `de` la pidió y `para` la acepta.
-- Sin aceptar, solicitud; aceptada, amigos. Se borra para rechazar, cancelar o
-- dejar de ser amigos. Solo se crea y se acepta con las funciones de abajo.
create table if not exists public.amistades (
  de        uuid not null default auth.uid() references public.perfiles (id) on delete cascade,
  para      uuid not null references public.perfiles (id) on delete cascade,
  aceptada  timestamptz,
  creado    timestamptz not null default now(),
  primary key (de, para),
  check (de <> para)
);
create unique index if not exists amistades_pareja_idx on public.amistades (least(de, para), greatest(de, para));
create index if not exists amistades_para_idx on public.amistades (para);
alter table public.amistades enable row level security;
revoke all on public.amistades from anon, authenticated;
grant select, delete on public.amistades to authenticated;
drop policy if exists "amistades: ver las mías" on public.amistades;
create policy "amistades: ver las mías" on public.amistades
  for select to authenticated using (de = (select auth.uid()) or para = (select auth.uid()));
drop policy if exists "amistades: quitar" on public.amistades;
create policy "amistades: quitar" on public.amistades
  for delete to authenticated using (de = (select auth.uid()) or para = (select auth.uid()));

create or replace function public.kiroku_son_amigos(a uuid, b uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.amistades
                  where aceptada is not null and ((de = a and para = b) or (de = b and para = a)));
$$;
revoke all on function public.kiroku_son_amigos(uuid, uuid) from public, anon, authenticated;

create or replace function public.kiroku_baneado(quien uuid)
returns boolean
language sql stable security definer set search_path = public
as $$ select coalesce((select baneado_hasta > now() from public.perfiles where id = quien), false) $$;
revoke all on function public.kiroku_baneado(uuid) from public, anon, authenticated;

-- Pedir amistad. Si el otro ya te la había pedido, quedáis como amigos.
-- Devuelve 'pedida' o 'amigos'.
create or replace function public.kiroku_pide_amistad(p_para uuid)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  yo uuid := auth.uid();
  f public.amistades;
begin
  if yo is null or not exists (select 1 from public.perfiles where id = yo) then
    raise exception 'kiroku_amistad_sesion: hace falta un perfil';
  end if;
  if p_para is null or p_para = yo or not exists (select 1 from public.perfiles where id = p_para) then
    raise exception 'kiroku_amistad_quien: ese operador no existe';
  end if;
  if public.kiroku_baneado(yo) then raise exception 'kiroku_baneado: estás baneado'; end if;
  perform pg_advisory_xact_lock(hashtextextended('kiroku_amistad:' || least(yo, p_para)::text || greatest(yo, p_para)::text, 0));
  select * into f from public.amistades where (de = yo and para = p_para) or (de = p_para and para = yo);
  if found then
    if f.aceptada is not null then return 'amigos'; end if;
    if f.de = yo then return 'pedida'; end if;
    update public.amistades set aceptada = now() where de = p_para and para = yo;
    return 'amigos';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('kiroku_amistad_tope:' || yo::text, 0));
  if (select count(*) from public.amistades where de = yo and aceptada is null) >= 50 then
    raise exception 'kiroku_amistad_tope: 50 solicitudes sin responder';
  end if;
  if (select count(*) from public.amistades where (de = yo or para = yo) and aceptada is not null) >= 500 then
    raise exception 'kiroku_amistad_max: 500 amigos';
  end if;
  insert into public.amistades (de, para) values (yo, p_para);
  return 'pedida';
end $$;
revoke all on function public.kiroku_pide_amistad(uuid) from public, anon;
grant execute on function public.kiroku_pide_amistad(uuid) to authenticated;

create or replace function public.kiroku_acepta_amistad(p_de uuid)
returns text
language plpgsql security definer set search_path = public
as $$
begin
  if (select count(*) from public.amistades where (de = auth.uid() or para = auth.uid()) and aceptada is not null) >= 500 then
    raise exception 'kiroku_amistad_max: 500 amigos';
  end if;
  update public.amistades set aceptada = now() where de = p_de and para = auth.uid() and aceptada is null;
  if not found then raise exception 'kiroku_amistad_id: esa solicitud ya no está'; end if;
  return 'amigos';
end $$;
revoke all on function public.kiroku_acepta_amistad(uuid) from public, anon;
grant execute on function public.kiroku_acepta_amistad(uuid) to authenticated;

-- Las listas de antes (permisos y permisos_reco) valen mientras la solicitud
-- que salió de ellas esté sin responder; al responderla, se borran
create or replace function public.kiroku_amistad_limpia()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  a uuid := coalesce(new.de, old.de);
  b uuid := coalesce(new.para, old.para);
begin
  if tg_op = 'DELETE' or new.aceptada is not null then
    delete from public.permisos where (dueno = a and invitado = b) or (dueno = b and invitado = a);
    delete from public.permisos_reco where (dueno = a and autorizado = b) or (dueno = b and autorizado = a);
  end if;
  return null;
end $$;
revoke all on function public.kiroku_amistad_limpia() from public, anon, authenticated;
drop trigger if exists amistades_limpia on public.amistades;
create trigger amistades_limpia after insert or update or delete on public.amistades
  for each row execute function public.kiroku_amistad_limpia();


-- ¿Me deja `dueno` ver lo que tiene a ese nivel? (incluye el permiso de antes)
create or replace function public.kiroku_puede_ver(objetivo uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select auth.uid() is not null and (objetivo = auth.uid() or coalesce(
    (select case p.ve_archivo
              when 'todos' then true
              when 'amigos' then public.kiroku_son_amigos(objetivo, auth.uid())
                              or exists (select 1 from public.permisos where dueno = objetivo and invitado = auth.uid())
              else false end
       from public.perfiles p where p.id = objetivo), false));
$$;
revoke all on function public.kiroku_puede_ver(uuid) from public, anon;
grant execute on function public.kiroku_puede_ver(uuid) to authenticated;

-- Lo mismo para todos de una vez (lo usan las reglas de lectura)
create or replace function public.kiroku_visibles()
returns setof uuid
language sql stable security definer set search_path = public
as $$
  select p.id from public.perfiles p
   where auth.uid() is not null
     and (p.id = auth.uid() or p.ve_archivo = 'todos'
          or (p.ve_archivo = 'amigos' and (
                exists (select 1 from public.amistades a where a.aceptada is not null
                          and ((a.de = p.id and a.para = auth.uid()) or (a.para = p.id and a.de = auth.uid())))
                or exists (select 1 from public.permisos q where q.dueno = p.id and q.invitado = auth.uid()))));
$$;
revoke all on function public.kiroku_visibles() from public, anon;
grant execute on function public.kiroku_visibles() to authenticated;

-- De quién puedo leer los comentarios: de quien veo el archivo, si su ajuste
-- de comentarios me deja y no está baneado (los tuyos, siempre)
create or replace function public.kiroku_comentarios_visibles()
returns setof uuid
language sql stable security definer set search_path = public
as $$
  select p.id from public.perfiles p
   where p.id in (select public.kiroku_visibles())
     and (p.id = auth.uid() or (
          coalesce(p.baneado_hasta <= now(), true)
          and (p.ve_comentarios = 'todos'
               or (p.ve_comentarios = 'amigos' and (
                     exists (select 1 from public.amistades a where a.aceptada is not null
                               and ((a.de = p.id and a.para = auth.uid()) or (a.para = p.id and a.de = auth.uid())))
                     or exists (select 1 from public.permisos q where q.dueno = p.id and q.invitado = auth.uid()))))));
$$;
revoke all on function public.kiroku_comentarios_visibles() from public, anon;
grant execute on function public.kiroku_comentarios_visibles() to authenticated;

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
-- 'amigos' desde la 0.9.4; 'lista' (la lista de antes) sigue valiendo para la web vieja
alter table public.perfiles drop constraint if exists perfiles_recibe_recos_check;
alter table public.perfiles add constraint perfiles_recibe_recos_check check (recibe_recos in ('nadie', 'lista', 'amigos', 'todos'));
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

-- Recomendaciones: 'amigos' (y 'lista', la de antes, que vale lo mismo más su
-- lista). Quien está baneado no recomienda ni propone intercambios.
create or replace function public.kiroku_acepta_recos(receptor uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select receptor <> auth.uid() and not public.kiroku_baneado(auth.uid()) and coalesce(
    (select case p.recibe_recos
              when 'todos' then true
              when 'amigos' then public.kiroku_son_amigos(receptor, auth.uid())
                              or exists (select 1 from public.permisos_reco r where r.dueno = receptor and r.autorizado = auth.uid())
              when 'lista' then public.kiroku_son_amigos(receptor, auth.uid())
                              or exists (select 1 from public.permisos_reco r where r.dueno = receptor and r.autorizado = auth.uid())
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
  if public.kiroku_baneado(new.de) then
    raise exception 'kiroku_baneado: estás baneado';
  end if;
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
-- Calendario (0.9.2): días recogidos, el último y los tickets que lleva dados
alter table public.gacha add column if not exists calendario integer not null default 0 check (calendario >= 0);
alter table public.gacha add column if not exists cal_dia date;
alter table public.gacha add column if not exists cal_tickets integer not null default 0 check (cal_tickets >= 0);
-- Invitaciones (0.9.6): tickets por invitar o ser invitado
alter table public.gacha add column if not exists invitaciones integer not null default 0 check (invitaciones >= 0);
-- Evento de Navidad (0.9.10, 2026-12-19-navidad.sql): casillas abiertas del adviento y sus tickets
alter table public.gacha add column if not exists adviento date[] not null default '{}';
alter table public.gacha add column if not exists adviento_tickets integer not null default 0;
do $$ begin
  alter table public.gacha add constraint gacha_adviento_check check (cardinality(adviento) <= 40 and adviento_tickets between 0 and 100);
exception when duplicate_object then null; end $$;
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
-- Eclipse (0.9.2): 1 de cada 1000 cartas que salen. No se pule ni se cambia.
alter table public.cartas add column if not exists eclipse boolean not null default false;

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
         + coalesce((select canjeados + 3 * cardinality(premios) + misiones + regalos + cal_tickets + invitaciones + adviento_tickets
                       from public.gacha where usuario = quien), 0))::integer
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

-- ── Calendario (0.9.2) ──────────────────────────────────────────────────────
-- Un día recogido por fecha (la de hoy del navegador, con un día de margen).
-- Del 1 al 6, un ticket; el séptimo, 5 tickets y 10 fragmentos, y vuelve a
-- empezar. No se pierde por saltarse días: cuenta los días recogidos.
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
revoke all on function public.kiroku_calendario(date) from public, anon;
grant execute on function public.kiroku_calendario(date) to authenticated;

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
       'mente', 'isekai', 'invierno', 'leyendas-m', 'manhwa', 'manhua', 'clasicos-m', 'seinen', 'terror-m', 'romance-m', 'deporte-m', 'mente-m', 'risa-m')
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
  -- 0.9.2: también la minifoto como foto de perfil (la misma dirección que el
  -- emblema, que ya comprobó kiroku_emblema). Si cambia la minifoto, la foto se va.
  if new.avatar_url is not null
     and new.avatar_url !~ '^https://(cdn\.discordapp\.com|lh[0-9]+\.googleusercontent\.com)/'
     and new.avatar_url is distinct from new.emblema then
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
  -- 0.9.10: el marco «Nieve» pide el set Invierno completo; los demás, una brillante
  if p_marco = 'nieve' then
    if not exists (select 1 from public.gacha where usuario = yo and 'invierno' = any (premios))
       and not exists (select 1 from public.perfiles where id = yo and marco = 'nieve') then
      raise exception 'kiroku_cosmetico: el marco Nieve pide completar el set Invierno';
    end if;
  elsif p_marco is not null and n < 1 then raise exception 'kiroku_cosmetico: el marco pide 1 carta brillante'; end if;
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
revoke all on function public.kiroku_cosmeticos(text, text, text, text) from public, anon;
update public.perfiles set fondo = null where fondo is not null and fondo <> 'banner';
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
-- 0.9.2: se puede dar la única copia, y si esa es brillante, va brillante (se ve en la propuesta)
alter table public.intercambios add column if not exists da_brilla boolean not null default false;
alter table public.intercambios add column if not exists pide_brilla boolean not null default false;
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

-- Lo que sale de un álbum en un intercambio (0.9.2): una copia si hay más de
-- una (sin brillo, salvo que la que se da sea la brillante), o la única que hay,
-- con su brillo. La Eclipse no sale: si solo queda esa, no se puede dar.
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
-- Lo que entra: una copia más, o la carta nueva (despierta si ya lo has terminado)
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
revoke all on function public.kiroku_cambia_saca(uuid, integer, boolean), public.kiroku_cambia_pon(uuid, public.cartas, boolean) from public, anon, authenticated;

-- Avisos de intercambio (0.9.5): a quien propone le llega si se hizo o se lo rechazaron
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

-- Límite semanal (0.9.5): se mira para los dos y el error dice de quién es y cuándo se libera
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

-- ── Fotos de eventos (0.9.3, punto 29) ──────────────────────────────────────
-- Un álbum por persona, como mucho 3 fotos, cada una con su pie. Los ficheros
-- van en Storage (cajón privado «fotos», carpeta = el id de su dueño); aquí, la
-- fila de cada foto. Quién las ve lo dice perfiles.fotos_ve: 'todos' (cualquiera
-- con sesión), 'archivo' (quien puede ver tu archivo; lo de serie) o 'nadie'
-- (solo tú). Las fotos se reducen y se pasan a WebP o JPEG en el navegador.
alter table public.perfiles add column if not exists fotos_ve text not null default 'amigos';
-- 'amigos' desde la 0.9.4 (y lo de serie); 'archivo' sigue valiendo para la web vieja
alter table public.perfiles alter column fotos_ve set default 'amigos';
alter table public.perfiles drop constraint if exists perfiles_fotos_ve_check;
alter table public.perfiles add constraint perfiles_fotos_ve_check check (fotos_ve in ('todos', 'amigos', 'archivo', 'nadie'));
grant update (fotos_ve) on public.perfiles to authenticated;

create table if not exists public.fotos (
  id      uuid primary key default gen_random_uuid(),
  usuario uuid not null default auth.uid() references public.perfiles (id) on delete cascade,
  ruta    text not null unique check (ruta ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(webp|jpg)$'),
  pie     text not null default '' check (char_length(pie) <= 140),
  ancho   smallint check (ancho between 1 and 4096),
  alto    smallint check (alto between 1 and 4096),
  creado  timestamptz not null default now(),
  constraint fotos_carpeta_check check (split_part(ruta, '/', 1) = usuario::text)
);
create index if not exists fotos_usuario_idx on public.fotos (usuario, creado);
alter table public.fotos enable row level security;
revoke all on public.fotos from anon, authenticated;
grant select, insert, delete on public.fotos to authenticated;
grant update (pie) on public.fotos to authenticated;

-- Fotos: 'amigos' nuevo; 'archivo' (lo de antes) = quien ve el archivo
create or replace function public.kiroku_ve_fotos(dueno uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select auth.uid() is not null and dueno is not null and (dueno = auth.uid() or coalesce(
    (select case p.fotos_ve
              when 'todos' then true
              when 'amigos' then public.kiroku_son_amigos(dueno, auth.uid())
                              or exists (select 1 from public.permisos q where q.dueno = kiroku_ve_fotos.dueno and q.invitado = auth.uid())
              when 'archivo' then public.kiroku_puede_ver(dueno)
              else false end
       from public.perfiles p where p.id = dueno), false));
$$;
revoke all on function public.kiroku_ve_fotos(uuid) from public, anon;
grant execute on function public.kiroku_ve_fotos(uuid) to authenticated;

drop policy if exists "fotos: leer" on public.fotos;
create policy "fotos: leer" on public.fotos for select to authenticated using (public.kiroku_ve_fotos(usuario));
drop policy if exists "fotos: poner" on public.fotos;
create policy "fotos: poner" on public.fotos for insert to authenticated with check (usuario = auth.uid());
drop policy if exists "fotos: cambiar el pie" on public.fotos;
create policy "fotos: cambiar el pie" on public.fotos for update to authenticated using (usuario = auth.uid()) with check (usuario = auth.uid());
drop policy if exists "fotos: quitar" on public.fotos;
create policy "fotos: quitar" on public.fotos for delete to authenticated using (usuario = auth.uid());

-- Como mucho 3 por persona (con cerrojo: dos subidas a la vez no se cuelan)
create or replace function public.kiroku_tope_fotos()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('kiroku_fotos:' || new.usuario::text, 0));
  if (select count(*) from public.fotos where usuario = new.usuario) >= 3 then
    raise exception 'kiroku_fotos_tope: como mucho 3 fotos';
  end if;
  return new;
end $$;
revoke all on function public.kiroku_tope_fotos() from public, anon, authenticated;
drop trigger if exists kiroku_tope_fotos on public.fotos;
create trigger kiroku_tope_fotos before insert on public.fotos for each row execute function public.kiroku_tope_fotos();

-- Los ficheros de una carpeta (para el tope de Storage, que no ve las filas)
create or replace function public.kiroku_fotos_ficheros(dueno uuid)
returns integer
language sql stable security definer set search_path = public
as $$ select count(*)::integer from storage.objects where bucket_id = 'fotos' and name like dueno::text || '/%' $$;
revoke all on function public.kiroku_fotos_ficheros(uuid) from public, anon;
grant execute on function public.kiroku_fotos_ficheros(uuid) to authenticated;

-- El cajón: privado, solo WebP o JPEG y como mucho 600 KB por foto
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 614400, array['image/webp', 'image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Reglas de los ficheros: cada uno sube a su carpeta (<su id>/<id>.webp), como
-- mucho 3, y borra lo suyo; leer (firmar la dirección para verla) sigue la
-- misma regla que la tabla. No se cambian: cada foto nueva es un fichero nuevo.
drop policy if exists "kiroku fotos: leer" on storage.objects;
create policy "kiroku fotos: leer" on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and public.kiroku_ve_fotos(case when (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$' then ((storage.foldername(name))[1])::uuid end));
drop policy if exists "kiroku fotos: subir" on storage.objects;
create policy "kiroku fotos: subir" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(webp|jpg)$'
              and (storage.foldername(name))[1] = auth.uid()::text and public.kiroku_fotos_ficheros(auth.uid()) < 3);
drop policy if exists "kiroku fotos: borrar" on storage.objects;
create policy "kiroku fotos: borrar" on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);

-- ============================================================================
-- 0.9.4 «Amigos»: comentarios (ocultos, baneos, me gusta), admin, reportes y
-- avisos. Ver supabase/migraciones/2026-12-10-amigos.sql.
-- ============================================================================
-- ── Comentarios: ocultos, baneos y me gusta ─────────────────────────────────
-- `oculto` lo pone el admin (kiroku_modera). Si su dueño reescribe el
-- comentario, vuelve a verse; nadie más lo puede cambiar.
alter table public.entradas add column if not exists oculto boolean not null default false;


create or replace function public.kiroku_comentario()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  cambia boolean := tg_op = 'INSERT' or new.comentario is distinct from old.comentario;
begin
  if current_setting('kiroku.modera', true) = 'si' then return new; end if;
  if cambia and btrim(new.comentario) <> '' and public.kiroku_baneado(new.usuario) then
    raise exception 'kiroku_baneado: no puedes escribir comentarios mientras dure el baneo';
  end if;
  new.oculto := case when tg_op = 'INSERT' or cambia then false else old.oculto end;
  return new;
end $$;
revoke all on function public.kiroku_comentario() from public, anon, authenticated;
drop trigger if exists entradas_comentario on public.entradas;
create trigger entradas_comentario before insert or update on public.entradas
  for each row execute function public.kiroku_comentario();

-- Leer las entradas con los comentarios que te dejan ver (los demás, vacíos).
-- La vista es de su dueño (no pasa por las reglas de `entradas`), así que
-- repite aquí la de lectura: solo lo de quien te deja ver su archivo.
create or replace view public.entradas_ver with (security_barrier = true) as
  select e.id, e.usuario, e.media_id, e.media, e.titulo, e.tipo, e.estado, e.nota,
         case when e.usuario = auth.uid() then e.comentario
              when not e.oculto and e.usuario in (select public.kiroku_comentarios_visibles()) then e.comentario
              else '' end as comentario,
         case when e.usuario = auth.uid() then e.oculto else false end as oculto,
         e.progreso, e.anio, e.mes, e.generos, e.recomendado_por, e.creado, e.editado
    from public.entradas e
   where e.usuario in (select public.kiroku_visibles());
revoke all on public.entradas_ver from public, anon, authenticated;
grant select on public.entradas_ver to authenticated;

-- ¿Puedo leer (y dar me gusta, o reportar) el comentario de esta entrada?
create or replace function public.kiroku_ve_comentario(p_entrada uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.entradas e
                  where e.id = p_entrada and btrim(e.comentario) <> '' and not e.oculto and e.usuario <> auth.uid()
                    and e.usuario in (select public.kiroku_comentarios_visibles()));
$$;
revoke all on function public.kiroku_ve_comentario(uuid) from public, anon;
-- La regla de los me gusta la llama como quien da el me gusta
grant execute on function public.kiroku_ve_comentario(uuid) to authenticated;

-- ── La semana (0.9.6) ─────────────────────────────────────────────────────
create table if not exists public.semana (
  usuario     uuid not null references public.perfiles (id) on delete cascade,
  lunes       date not null,
  episodios   integer not null default 0 check (episodios >= 0),
  capitulos   integer not null default 0 check (capitulos >= 0),
  terminados  integer not null default 0 check (terminados >= 0),
  primary key (usuario, lunes)
);
create index if not exists semana_lunes_idx on public.semana (lunes);
alter table public.semana enable row level security;
revoke all on public.semana from anon, authenticated;

-- Lo más alto que se ha contado de cada título (y si ya contó como terminado):
-- bajar el progreso y volver a subirlo, o borrar y volver a añadir, no suma
create table if not exists public.semana_marcas (
  usuario    uuid not null references public.perfiles (id) on delete cascade,
  media_id   integer not null,
  progreso   integer not null default 0,
  terminado  boolean not null default false,
  primary key (usuario, media_id)
);
alter table public.semana_marcas enable row level security;
revoke all on public.semana_marcas from anon, authenticated;
-- 0.9.7: lo que cada título sumó a la semana `lunes` (para quitarlo si luego pasa a Atemporal)
alter table public.semana_marcas add column if not exists lunes date;
alter table public.semana_marcas add column if not exists sumado integer not null default 0;
alter table public.semana_marcas add column if not exists sumo_term boolean not null default false;

-- El lunes de esta semana, en hora de Madrid
create or replace function public.kiroku_lunes()
returns date
language sql stable
as $$ select date_trunc('week', now() at time zone 'Europe/Madrid')::date $$;

-- Lo llama kiroku_guarda antes de guardar (lee cómo estaba cada fila).
-- 0.9.7: lo que se guarda como Visto o Revisto sin año («Atemporal»: visto hace
-- tiempo) no cuenta, y quita lo que ese título hubiera sumado esta semana (la
-- web guarda primero con el año de hoy y luego se cambia a Atemporal). Lo que
-- se está viendo sin año sí cuenta: sus +1 son de ahora.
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

-- Guardar entradas (lo que antes era un upsert directo): el upsert necesita
-- poder leer la columna del comentario, y la siguiente migración lo cierra.
-- Hace lo mismo que el upsert de PostgREST con las reglas de `entradas`: solo
-- lo tuyo (una fila de otro con el mismo id no se toca) y pasa por los mismos
-- triggers y restricciones.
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
  if jsonb_array_length(p_filas) <= 10 then perform public.kiroku_cuenta_semana(auth.uid(), p_filas); end if;
  return query
  with r as (
    select * from jsonb_populate_recordset(null::public.entradas, p_filas)
  ), puestas as (
    insert into public.entradas as e (id, usuario, media_id, media, titulo, tipo, estado, nota, comentario, progreso, anio, mes, generos, recomendado_por, creado)
    select coalesce(r.id, gen_random_uuid()), auth.uid(), r.media_id, r.media, r.titulo, coalesce(r.tipo, 'anime'), coalesce(r.estado, 'pendiente'),
           r.nota, coalesce(r.comentario, ''), coalesce(r.progreso, 0), r.anio, r.mes, coalesce(r.generos, '{}'), r.recomendado_por, coalesce(r.creado, now())
      from r
    on conflict (id) do update set
      media_id = excluded.media_id, media = excluded.media, titulo = excluded.titulo, tipo = excluded.tipo, estado = excluded.estado,
      nota = excluded.nota, comentario = excluded.comentario, progreso = excluded.progreso, anio = excluded.anio, mes = excluded.mes,
      generos = excluded.generos, recomendado_por = excluded.recomendado_por, creado = excluded.creado
      where e.usuario = auth.uid()
    returning e.id, e.editado
  )
  select puestas.id, puestas.editado from puestas;
end $$;
revoke all on function public.kiroku_guarda(jsonb) from public, anon;
grant execute on function public.kiroku_guarda(jsonb) to authenticated;

-- Me gusta: de cualquiera que pueda leer el comentario (el tuyo, no). `dueno`
-- (de quién es el comentario) lo pone la base de datos.
create table if not exists public.megusta (
  entrada  uuid not null references public.entradas (id) on delete cascade,
  usuario  uuid not null default auth.uid() references public.perfiles (id) on delete cascade,
  dueno    uuid not null references public.perfiles (id) on delete cascade,
  creado   timestamptz not null default now(),
  primary key (entrada, usuario)
);
create index if not exists megusta_dueno_idx on public.megusta (dueno);
create index if not exists megusta_usuario_idx on public.megusta (usuario);
alter table public.megusta enable row level security;
revoke all on public.megusta from anon, authenticated;
grant select, delete on public.megusta to authenticated;
grant insert (entrada) on public.megusta to authenticated;

create or replace function public.kiroku_megusta_dueno()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  new.usuario := auth.uid();
  new.dueno := (select usuario from public.entradas where id = new.entrada);
  if new.dueno is null then raise exception 'kiroku_megusta: ese comentario ya no está'; end if;
  if public.kiroku_baneado(new.usuario) then raise exception 'kiroku_baneado: estás baneado'; end if;
  return new;
end $$;
revoke all on function public.kiroku_megusta_dueno() from public, anon, authenticated;
drop trigger if exists megusta_dueno on public.megusta;
create trigger megusta_dueno before insert on public.megusta
  for each row execute function public.kiroku_megusta_dueno();

drop policy if exists "megusta: leer" on public.megusta;
create policy "megusta: leer" on public.megusta for select to authenticated
  using (usuario = (select auth.uid()) or dueno in (select public.kiroku_comentarios_visibles()));
drop policy if exists "megusta: dar" on public.megusta;
create policy "megusta: dar" on public.megusta for insert to authenticated
  with check (usuario = (select auth.uid()) and public.kiroku_ve_comentario(entrada));
drop policy if exists "megusta: quitar" on public.megusta;
create policy "megusta: quitar" on public.megusta for delete to authenticated
  using (usuario = (select auth.uid()));

-- Si el comentario se borra, se van sus me gusta (los de otros: por eso
-- security definer)
create or replace function public.kiroku_megusta_limpia()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if btrim(new.comentario) = '' and btrim(old.comentario) <> '' then
    delete from public.megusta where entrada = new.id;
  end if;
  return null;
end $$;
revoke all on function public.kiroku_megusta_limpia() from public, anon, authenticated;
drop trigger if exists entradas_megusta on public.entradas;
create trigger entradas_megusta after update on public.entradas
  for each row execute function public.kiroku_megusta_limpia();

-- ── Admin, reportes y avisos ────────────────────────────────────────────────
-- Quién es admin: solo se cambia desde el SQL Editor
create table if not exists public.admins (
  usuario uuid primary key references public.perfiles (id) on delete cascade,
  creado  timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;
insert into public.admins (usuario) select id from public.perfiles where alias = 'ratixx_batalla' on conflict do nothing;

create or replace function public.kiroku_soy_admin()
returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.admins where usuario = auth.uid()) $$;
revoke all on function public.kiroku_soy_admin() from public, anon;
grant execute on function public.kiroku_soy_admin() to authenticated;

-- Un reporte por persona y comentario, con una copia del texto (el comentario
-- puede cambiar o borrarse antes de que lo mire el admin)
create table if not exists public.reportes (
  id        uuid primary key default gen_random_uuid(),
  entrada   uuid not null references public.entradas (id) on delete cascade,
  autor     uuid not null references public.perfiles (id) on delete cascade,
  reporta   uuid not null default auth.uid() references public.perfiles (id) on delete cascade,
  motivo    text not null default 'spoiler' check (motivo in ('spoiler')),
  texto     text not null check (char_length(texto) <= 600),
  titulo    text not null default '' check (char_length(titulo) <= 120),
  media_id  integer,
  creado    timestamptz not null default now(),
  unique (entrada, reporta)
);
create index if not exists reportes_reporta_idx on public.reportes (reporta);
alter table public.reportes enable row level security;
revoke all on public.reportes from anon, authenticated;
grant select on public.reportes to authenticated;
drop policy if exists "reportes: ver los míos" on public.reportes;
create policy "reportes: ver los míos" on public.reportes for select to authenticated
  using (reporta = (select auth.uid()));

-- Lo que le llega a alguien del admin: comentario ocultado, aviso o baneo.
-- Lo ve al entrar y, con «Entendido», lo borra.
create table if not exists public.avisos (
  id      uuid primary key default gen_random_uuid(),
  para    uuid not null references public.perfiles (id) on delete cascade,
  tipo    text not null check (tipo in ('oculto', 'aviso', 'baneo')),
  texto   text not null default '' check (char_length(texto) <= 600),
  titulo  text not null default '' check (char_length(titulo) <= 120),
  hasta   timestamptz,
  creado  timestamptz not null default now()
);
create index if not exists avisos_para_idx on public.avisos (para);
alter table public.avisos enable row level security;
revoke all on public.avisos from anon, authenticated;
grant select, delete on public.avisos to authenticated;
drop policy if exists "avisos: ver los míos" on public.avisos;
create policy "avisos: ver los míos" on public.avisos for select to authenticated using (para = (select auth.uid()));
drop policy if exists "avisos: quitar los míos" on public.avisos;
create policy "avisos: quitar los míos" on public.avisos for delete to authenticated using (para = (select auth.uid()));

-- Reportar un comentario como spoiler (como mucho 30 sin resolver por persona)
create or replace function public.kiroku_reporta(p_entrada uuid)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  e public.entradas;
begin
  if auth.uid() is null or not exists (select 1 from public.perfiles where id = auth.uid()) then
    raise exception 'kiroku_reporte_sesion: hace falta un perfil';
  end if;
  if public.kiroku_baneado(auth.uid()) then raise exception 'kiroku_baneado: estás baneado'; end if;
  if not public.kiroku_ve_comentario(p_entrada) then raise exception 'kiroku_reporte_id: ese comentario ya no está'; end if;
  select * into e from public.entradas where id = p_entrada;
  perform pg_advisory_xact_lock(hashtextextended('kiroku_reporte:' || auth.uid()::text, 0));
  if exists (select 1 from public.reportes where entrada = p_entrada and reporta = auth.uid()) then return 'ya'; end if;
  if (select count(*) from public.reportes where reporta = auth.uid()) >= 30 then
    raise exception 'kiroku_reporte_tope: 30 reportes sin resolver';
  end if;
  insert into public.reportes (entrada, autor, reporta, texto, titulo, media_id)
  values (p_entrada, e.usuario, auth.uid(), left(e.comentario, 600), left(e.titulo, 120), e.media_id);
  return 'hecho';
end $$;
revoke all on function public.kiroku_reporta(uuid) from public, anon;
grant execute on function public.kiroku_reporta(uuid) to authenticated;

-- Cuántos comentarios reportados hay sin mirar (0 si no eres admin)
create or replace function public.kiroku_reportes_abiertos()
returns integer
language sql stable security definer set search_path = public
as $$
  select case when public.kiroku_soy_admin() then (select count(distinct entrada)::integer from public.reportes) else 0 end;
$$;
revoke all on function public.kiroku_reportes_abiertos() from public, anon;
grant execute on function public.kiroku_reportes_abiertos() to authenticated;

-- Lo que ve el admin: los comentarios reportados (con el texto de entonces y
-- el de ahora) y quién está baneado
create or replace function public.kiroku_reportes()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.kiroku_soy_admin() then raise exception 'kiroku_admin: solo el admin'; end if;
  return jsonb_build_object(
    'reportes', coalesce((select jsonb_agg(x.j order by x.primero) from (
      select min(r.creado) as primero, jsonb_build_object(
        'entrada', r.entrada, 'titulo', max(r.titulo), 'media_id', max(r.media_id),
        'texto', (array_agg(r.texto order by r.creado desc))[1], 'actual', max(e.comentario), 'oculto', bool_or(e.oculto),
        'n', count(*), 'primero', min(r.creado),
        'autor', jsonb_build_object('id', a.id, 'alias', a.alias, 'nombre', a.nombre, 'avatar_url', a.avatar_url, 'baneado_hasta', a.baneado_hasta),
        'quienes', jsonb_agg(jsonb_build_object('alias', q.alias, 'nombre', q.nombre) order by r.creado)) as j
      from public.reportes r
      join public.perfiles a on a.id = r.autor
      join public.perfiles q on q.id = r.reporta
      left join public.entradas e on e.id = r.entrada
     group by r.entrada, a.id) x), '[]'::jsonb),
    'baneados', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'alias', p.alias, 'nombre', p.nombre, 'avatar_url', p.avatar_url, 'hasta', p.baneado_hasta) order by p.baneado_hasta)
      from public.perfiles p where p.baneado_hasta > now()), '[]'::jsonb));
end $$;
revoke all on function public.kiroku_reportes() from public, anon;
grant execute on function public.kiroku_reportes() to authenticated;

-- Qué hace el admin con un comentario reportado:
--   'descarta' (no era para tanto), 'oculta', 'avisa' (oculta y avisa) o
--   'banea' (oculta y banea p_dias días; 0 o null = para siempre).
-- El dueño recibe un aviso; los reportes de ese comentario se cierran.
create or replace function public.kiroku_modera(p_entrada uuid, p_accion text, p_texto text default null, p_dias integer default null)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  e public.entradas;
  hasta timestamptz;
begin
  if not public.kiroku_soy_admin() then raise exception 'kiroku_admin: solo el admin'; end if;
  if p_accion not in ('descarta', 'oculta', 'avisa', 'banea') then raise exception 'kiroku_modera: acción desconocida'; end if;
  select * into e from public.entradas where id = p_entrada;
  if not found or p_accion = 'descarta' then
    delete from public.reportes where entrada = p_entrada;
    return 'hecho';
  end if;
  if e.usuario = auth.uid() and p_accion = 'banea' then raise exception 'kiroku_modera: no te puedes banear'; end if;
  perform set_config('kiroku.modera', 'si', true);
  update public.entradas set oculto = true where id = p_entrada;
  perform set_config('kiroku.modera', '', true);
  if p_accion = 'banea' then
    hasta := case when coalesce(p_dias, 0) <= 0 then 'infinity'::timestamptz else now() + make_interval(days => least(p_dias, 3650)) end;
    update public.perfiles set baneado_hasta = hasta where id = e.usuario;
  end if;
  insert into public.avisos (para, tipo, texto, titulo, hasta)
  values (e.usuario, case p_accion when 'oculta' then 'oculto' when 'avisa' then 'aviso' else 'baneo' end,
          left(coalesce(p_texto, ''), 600), left(e.titulo, 120), hasta);
  delete from public.reportes where entrada = p_entrada;
  return 'hecho';
end $$;
revoke all on function public.kiroku_modera(uuid, text, text, integer) from public, anon;
grant execute on function public.kiroku_modera(uuid, text, text, integer) to authenticated;

create or replace function public.kiroku_desbanea(p_usuario uuid)
returns text
language plpgsql security definer set search_path = public
as $$
begin
  if not public.kiroku_soy_admin() then raise exception 'kiroku_admin: solo el admin'; end if;
  update public.perfiles set baneado_hasta = null where id = p_usuario;
  return 'hecho';
end $$;
revoke all on function public.kiroku_desbanea(uuid) from public, anon;
grant execute on function public.kiroku_desbanea(uuid) to authenticated;

-- (va aquí porque «Permisos mínimos», más arriba, quita los de perfiles)
grant update (ve_archivo, ve_comentarios, normas) on public.perfiles to authenticated;

-- Lo de antes, a lo nuevo: los ajustes y las listas de antes (privacidad y
-- «pueden recomendarme») pasan a amigos. Solo cambia lo que aún está como antes.
update public.perfiles set ve_archivo = 'amigos' where privado and ve_archivo = 'todos';
update public.perfiles set recibe_recos = 'amigos' where recibe_recos = 'lista';
update public.perfiles set fotos_ve = case ve_archivo when 'todos' then 'todos' when 'amigos' then 'amigos' else 'nadie' end
 where fotos_ve = 'archivo';

-- Cada permiso de antes, una solicitud de su dueño (si los dos se habían dado
-- permiso, amigos directamente)
insert into public.amistades (de, para, creado, aceptada)
select distinct on (least(x.de, x.para), greatest(x.de, x.para)) x.de, x.para, x.creado,
       case when exists (select 1 from public.permisos q where q.dueno = x.para and q.invitado = x.de)
              or exists (select 1 from public.permisos_reco q where q.dueno = x.para and q.autorizado = x.de) then now() end
  from (select dueno as de, invitado as para, creado from public.permisos
        union all select dueno, autorizado, creado from public.permisos_reco) x
 where not exists (select 1 from public.amistades a
                    where (a.de = x.de and a.para = x.para) or (a.de = x.para and a.para = x.de))
 order by least(x.de, x.para), greatest(x.de, x.para), x.creado
on conflict do nothing;

-- ── Comentarios cerrados (2026-12-10-comentarios-cerrados.sql) ─────────────
-- Los comentarios solo se leen con entradas_ver y las entradas solo se escriben
-- con kiroku_guarda. OJO: en una base de datos con usuarios de la web 0.9.3,
-- esto va DESPUÉS de publicar la 0.9.4 (la 0.9.3 guarda con upsert directo).
revoke select on public.entradas from authenticated;
grant select (id, usuario, media_id, media, titulo, tipo, estado, nota, progreso, anio, mes, generos,
              recomendado_por, creado, editado, oculto) on public.entradas to authenticated;
-- Lo que la web 0.9.4 ya no usa: guardar sin pasar por kiroku_guarda
revoke insert, update on public.entradas from authenticated;

-- ── Uso de AniList (0.9.5) ──────────────────────────────────────────────────────────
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

-- ── Invitaciones (0.9.6) ────────────────────────────────────────────────────
create table if not exists public.invitaciones (
  invitado  uuid primary key references public.perfiles (id) on delete cascade,
  invita    uuid references public.perfiles (id) on delete set null,
  creado    timestamptz not null default now(),
  cobrada   timestamptz                                  -- cuando el invitado llegó a 10 títulos
);
create index if not exists invitaciones_invita_idx on public.invitaciones (invita);
alter table public.invitaciones enable row level security;
-- Solo con las funciones de abajo
revoke all on public.invitaciones from anon, authenticated;

-- Títulos que cuentan para la invitación: los que no son pendientes
create or replace function public.kiroku_titulos_inv(quien uuid)
returns integer
language sql stable security definer set search_path = public
as $$ select count(*)::integer from public.entradas where usuario = quien and estado <> 'pendiente' $$;
revoke all on function public.kiroku_titulos_inv(uuid) from public, anon, authenticated;

-- Quién te invitó (una vez, en tus 7 primeros días). Devuelve su perfil corto.
create or replace function public.kiroku_invitado_por(p_alias text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  yo  public.perfiles;
  el  public.perfiles;
begin
  select * into yo from public.perfiles where id = auth.uid();
  if not found then raise exception 'kiroku_inv_sesion: hace falta un perfil'; end if;
  if yo.creado < now() - interval '7 days' then raise exception 'kiroku_inv_plazo: solo en los 7 primeros días'; end if;
  if exists (select 1 from public.invitaciones where invitado = yo.id) then raise exception 'kiroku_inv_ya: ya tienes quien te invitó'; end if;
  select * into el from public.perfiles where alias = lower(btrim(regexp_replace(coalesce(p_alias, ''), '^\s*@', '')));
  if not found then raise exception 'kiroku_inv_alias: no hay nadie con ese alias'; end if;
  if el.id = yo.id then raise exception 'kiroku_inv_tu: no puedes invitarte a ti'; end if;
  if el.creado >= yo.creado then raise exception 'kiroku_inv_nuevo: @% llegó después que tú', el.alias; end if;
  insert into public.invitaciones (invitado, invita) values (yo.id, el.id);
  return jsonb_build_object('id', el.id, 'alias', el.alias, 'nombre', el.nombre, 'avatar_url', el.avatar_url);
end $$;
revoke all on function public.kiroku_invitado_por(text) from public, anon;
grant execute on function public.kiroku_invitado_por(text) to authenticated;

-- Cobra una invitación cumplida: 5 tickets al invitado y 5 a quien invitó (si
-- no ha cobrado ya 10). El update con «cobrada is null» hace que solo la cobre
-- uno aunque los dos entren a la vez.
create or replace function public.kiroku_cobra_inv(p_invitado uuid)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  quien uuid;
begin
  if public.kiroku_titulos_inv(p_invitado) < 10 then return false; end if;
  update public.invitaciones set cobrada = now() where invitado = p_invitado and cobrada is null returning invita into quien;
  if not found then return false; end if;
  insert into public.gacha (usuario) values (p_invitado) on conflict (usuario) do nothing;
  update public.gacha set invitaciones = invitaciones + 5, editado = now() where usuario = p_invitado;
  if quien is not null and (select count(*) from public.invitaciones where invita = quien and cobrada is not null) <= 10 then
    insert into public.gacha (usuario) values (quien) on conflict (usuario) do nothing;
    update public.gacha set invitaciones = invitaciones + 5, editado = now() where usuario = quien;
  end if;
  return true;
end $$;
revoke all on function public.kiroku_cobra_inv(uuid) from public, anon, authenticated;

-- Tu estado: quién te invitó, a quién has invitado y cuánto les falta. De paso
-- cobra lo que ya esté cumplido (lo tuyo y lo de tus invitados).
create or replace function public.kiroku_invitaciones()
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  yo     public.perfiles;
  i      public.invitaciones;
  ahora  jsonb := '[]'::jsonb;
begin
  select * into yo from public.perfiles where id = auth.uid();
  if not found then raise exception 'kiroku_inv_sesion: hace falta un perfil'; end if;
  for i in select * from public.invitaciones where (invitado = yo.id or invita = yo.id) and cobrada is null loop
    if public.kiroku_cobra_inv(i.invitado) then ahora := ahora || to_jsonb(i.invitado); end if;
  end loop;
  return jsonb_build_object(
    'titulos', 10, 'tickets', 5, 'tope', 10,
    'plazo', yo.creado + interval '7 days',
    'invita', (select jsonb_build_object('id', p.id, 'alias', p.alias, 'nombre', p.nombre, 'avatar_url', p.avatar_url)
                 from public.invitaciones x join public.perfiles p on p.id = x.invita where x.invitado = yo.id),
    'mia', (select jsonb_build_object('cobrada', x.cobrada, 'cuenta', public.kiroku_titulos_inv(yo.id)) from public.invitaciones x where x.invitado = yo.id),
    'invitados', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'alias', p.alias, 'nombre', p.nombre, 'avatar_url', p.avatar_url,
                    'creado', x.creado, 'cobrada', x.cobrada, 'cuenta', public.kiroku_titulos_inv(p.id)) order by x.creado)
                 from public.invitaciones x join public.perfiles p on p.id = x.invitado where x.invita = yo.id), '[]'::jsonb),
    'ahora', ahora,
    'gacha', (select to_jsonb(g) from public.gacha g where g.usuario = yo.id));
end $$;
revoke all on function public.kiroku_invitaciones() from public, anon;
grant execute on function public.kiroku_invitaciones() to authenticated;

-- El ranking: esta semana y la pasada, de la gente cuyo archivo ves (y tú)
create or replace function public.kiroku_semana()
returns jsonb
language sql stable security definer set search_path = public
as $$
  with l as (select public.kiroku_lunes() as lunes),
  v as (select public.kiroku_visibles() as id)
  select jsonb_build_object(
    'lunes', (select lunes from l),
    'esta', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'alias', p.alias, 'nombre', p.nombre, 'avatar_url', p.avatar_url,
                'episodios', s.episodios, 'capitulos', s.capitulos, 'terminados', s.terminados))
              from public.semana s join public.perfiles p on p.id = s.usuario
             where s.lunes = (select lunes from l) and s.usuario in (select id from v)
               and p.creado <= now() - interval '30 days'), '[]'::jsonb),
    'pasada', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'alias', p.alias, 'nombre', p.nombre, 'avatar_url', p.avatar_url,
                'episodios', s.episodios, 'capitulos', s.capitulos, 'terminados', s.terminados))
              from public.semana s join public.perfiles p on p.id = s.usuario
             where s.lunes = (select lunes from l) - 7 and s.usuario in (select id from v)
               and p.creado <= now() - interval '30 days'), '[]'::jsonb))
   where auth.uid() is not null;
$$;
revoke all on function public.kiroku_semana() from public, anon;
grant execute on function public.kiroku_semana() to authenticated;

-- ── Funciones por usuario y zona +18 (0.9.8) ────────────────────────────────
-- Funciones que el admin da a cada uno (de momento solo «adulto», la zona +18).
-- Solo las cambia el admin con kiroku_funcion; cada uno lee las suyas y el
-- admin, todas.
create table if not exists public.funciones (
  usuario uuid not null references public.perfiles (id) on delete cascade,
  funcion text not null check (funcion in ('adulto')),
  creado  timestamptz not null default now(),
  por     uuid references public.perfiles (id) on delete set null,
  primary key (usuario, funcion)
);
alter table public.funciones enable row level security;
revoke all on public.funciones from anon, authenticated;
grant select on public.funciones to authenticated;
drop policy if exists "funciones: leer las mías" on public.funciones;
create policy "funciones: leer las mías" on public.funciones for select to authenticated
  using (usuario = (select auth.uid()) or public.kiroku_soy_admin());

create or replace function public.kiroku_funcion(p_usuario uuid, p_funcion text, p_activa boolean)
returns text
language plpgsql security definer set search_path = public
as $$
begin
  if not public.kiroku_soy_admin() then raise exception 'kiroku_admin: solo el admin'; end if;
  if p_funcion not in ('adulto') then raise exception 'kiroku_funcion: función desconocida'; end if;
  if p_activa then
    insert into public.funciones (usuario, funcion, por) values (p_usuario, p_funcion, auth.uid()) on conflict do nothing;
  else
    delete from public.funciones where usuario = p_usuario and funcion = p_funcion;
  end if;
  return 'hecho';
end $$;
revoke all on function public.kiroku_funcion(uuid, text, boolean) from public, anon;
grant execute on function public.kiroku_funcion(uuid, text, boolean) to authenticated;

-- Quién puede ver tu zona: por defecto nadie más que tú
create table if not exists public.adulto_permisos (
  dueno    uuid not null default auth.uid() references public.perfiles (id) on delete cascade,
  invitado uuid not null references public.perfiles (id) on delete cascade,
  creado   timestamptz not null default now(),
  primary key (dueno, invitado),
  check (dueno <> invitado)
);
alter table public.adulto_permisos enable row level security;
revoke all on public.adulto_permisos from anon, authenticated;
grant select, insert, delete on public.adulto_permisos to authenticated;

-- (va después de adulto_permisos, que lee) ¿Puedo leer la zona de `dueno`? Hace falta tener la función; la de otro,
-- además, que él la tenga y te haya elegido. Solo responde por quien llama:
-- no dice si otro tiene la zona.
create or replace function public.kiroku_zona_lee(dueno uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.funciones where usuario = auth.uid() and funcion = 'adulto')
     and (dueno = auth.uid()
          or (exists (select 1 from public.funciones where usuario = dueno and funcion = 'adulto')
              and exists (select 1 from public.adulto_permisos where adulto_permisos.dueno = kiroku_zona_lee.dueno
                                                                  and invitado = auth.uid())))
$$;

revoke all on function public.kiroku_zona_lee(uuid) from public, anon;
grant execute on function public.kiroku_zona_lee(uuid) to authenticated;

drop policy if exists "adulto_permisos: ver" on public.adulto_permisos;
create policy "adulto_permisos: ver" on public.adulto_permisos for select to authenticated
  using (public.kiroku_zona_lee((select auth.uid())) and (dueno = (select auth.uid()) or invitado = (select auth.uid())));
drop policy if exists "adulto_permisos: dar" on public.adulto_permisos;
create policy "adulto_permisos: dar" on public.adulto_permisos for insert to authenticated
  with check (dueno = (select auth.uid()) and public.kiroku_zona_lee(dueno));
drop policy if exists "adulto_permisos: quitar" on public.adulto_permisos;
create policy "adulto_permisos: quitar" on public.adulto_permisos for delete to authenticated
  using (dueno = (select auth.uid()) or invitado = (select auth.uid()));

create or replace function public.kiroku_tope_adulto_permisos()
returns trigger language plpgsql set search_path = public as $$
begin
  if (select count(*) from public.adulto_permisos where dueno = new.dueno) >= 50 then
    raise exception 'kiroku_zona_tope: como mucho 50 personas';
  end if;
  return new;
end $$;
drop trigger if exists adulto_permisos_tope on public.adulto_permisos;
create trigger adulto_permisos_tope before insert on public.adulto_permisos
  for each row execute function public.kiroku_tope_adulto_permisos();

-- El archivo de la zona: como `entradas`, pero aparte, para que no se cuele en
-- el perfil, Gente, la actividad, el ranking, el enlace público ni el Gacha.
create table if not exists public.adulto_entradas (
  id          uuid primary key default gen_random_uuid(),
  usuario     uuid not null default auth.uid() references public.perfiles (id) on delete cascade,
  media_id    integer check (media_id is null or media_id > 0),
  media       jsonb check (media is null or pg_column_size(media) <= 16000),
  titulo      text not null check (char_length(titulo) between 1 and 120),
  tipo        text not null default 'anime' check (tipo in ('anime', 'manga', 'peli')),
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
create index if not exists adulto_entradas_usuario_idx on public.adulto_entradas (usuario);
alter table public.adulto_entradas enable row level security;
revoke all on public.adulto_entradas from anon, authenticated;
grant select, insert, update, delete on public.adulto_entradas to authenticated;

drop trigger if exists adulto_entradas_editado on public.adulto_entradas;
create trigger adulto_entradas_editado before update on public.adulto_entradas
  for each row execute function public.kiroku_toca_editado();

create or replace function public.kiroku_tope_adulto()
returns trigger language plpgsql set search_path = public as $$
begin
  if exists (select 1 from public.adulto_entradas where id = new.id) then return new; end if;
  if (select count(*) from public.adulto_entradas where usuario = new.usuario) >= 2000 then
    raise exception 'kiroku_zona_tope: límite de 2000 títulos en la zona';
  end if;
  return new;
end $$;
drop trigger if exists adulto_entradas_tope on public.adulto_entradas;
create trigger adulto_entradas_tope before insert on public.adulto_entradas
  for each row execute function public.kiroku_tope_adulto();

drop policy if exists "adulto_entradas: leer" on public.adulto_entradas;
create policy "adulto_entradas: leer" on public.adulto_entradas for select to authenticated
  using (public.kiroku_zona_lee(usuario));
drop policy if exists "adulto_entradas: crear" on public.adulto_entradas;
create policy "adulto_entradas: crear" on public.adulto_entradas for insert to authenticated
  with check (usuario = (select auth.uid()) and public.kiroku_zona_lee(usuario));
drop policy if exists "adulto_entradas: cambiar" on public.adulto_entradas;
create policy "adulto_entradas: cambiar" on public.adulto_entradas for update to authenticated
  using (usuario = (select auth.uid()) and public.kiroku_zona_lee(usuario))
  with check (usuario = (select auth.uid()) and public.kiroku_zona_lee(usuario));
drop policy if exists "adulto_entradas: borrar" on public.adulto_entradas;
create policy "adulto_entradas: borrar" on public.adulto_entradas for delete to authenticated
  using (usuario = (select auth.uid()));

-- Ajustes de cada uno en la zona: cuándo confirmó la edad (una vez por cuenta)
-- y si quiere las portadas con velo
create table if not exists public.adulto_ajustes (
  usuario uuid primary key default auth.uid() references public.perfiles (id) on delete cascade,
  edad    timestamptz,
  velo    boolean not null default true,
  creado  timestamptz not null default now()
);
alter table public.adulto_ajustes enable row level security;
revoke all on public.adulto_ajustes from anon, authenticated;
grant select, insert, update on public.adulto_ajustes to authenticated;
drop policy if exists "adulto_ajustes: los míos" on public.adulto_ajustes;
create policy "adulto_ajustes: los míos" on public.adulto_ajustes for all to authenticated
  using (usuario = (select auth.uid()) and public.kiroku_zona_lee(usuario))
  with check (usuario = (select auth.uid()) and public.kiroku_zona_lee(usuario));

-- ── Aviso de honestidad del ranking (0.9.9) ────────────────────────────────
-- Una fila por cuenta: cuándo leyó el aviso («Lo he leído») y, si quiso, su
-- opinión sobre el ranking. Cada uno solo escribe la suya, una vez; la lee él
-- (para no repetir el aviso) y el admin.
create table if not exists public.ranking_aviso (
  usuario uuid primary key default auth.uid() references public.perfiles (id) on delete cascade,
  leido   timestamptz not null default now(),
  opinion text not null default '' check (char_length(opinion) <= 1000)
);
alter table public.ranking_aviso enable row level security;
revoke all on public.ranking_aviso from anon, authenticated;
grant select on public.ranking_aviso to authenticated;
grant insert (usuario, opinion) on public.ranking_aviso to authenticated;
drop policy if exists "ranking_aviso: leer" on public.ranking_aviso;
create policy "ranking_aviso: leer" on public.ranking_aviso for select to authenticated
  using (usuario = (select auth.uid()) or public.kiroku_soy_admin());
drop policy if exists "ranking_aviso: apuntar" on public.ranking_aviso;
create policy "ranking_aviso: apuntar" on public.ranking_aviso for insert to authenticated
  with check (usuario = (select auth.uid()));

-- ════════════════════════════════════════════════════════════════════════════
-- La foto de perfil, aparte de la minifoto (2026-12-16-foto-perfil.sql)
-- ════════════════════════════════════════════════════════════════════════════

alter table public.perfiles add column if not exists foto text;
do $$ begin
  alter table public.perfiles add constraint perfiles_foto_check check (foto is null or (char_length(foto) <= 200
    and foto ~ '^https://s[0-9]+\.anilist\.co/file/anilistcdn/character/(large|medium)/[A-Za-z0-9._-]+$'));
exception when duplicate_object then null; end $$;

-- Quien llevaba la minifoto de foto, la conserva como foto propia
update public.perfiles set foto = emblema
 where foto is null and emblema is not null and avatar_url = emblema;

-- La foto vale si es de Discord o Google, la elegida con kiroku_foto o (para
-- la web de antes) la misma que la minifoto
create or replace function public.kiroku_avatar()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.avatar_url is not null
     and new.avatar_url !~ '^https://(cdn\.discordapp\.com|lh[0-9]+\.googleusercontent\.com)/'
     and new.avatar_url is distinct from new.foto
     and new.avatar_url is distinct from new.emblema then
    new.avatar_url := null;
  end if;
  return new;
end $$;
revoke all on function public.kiroku_avatar() from public, anon, authenticated;

-- Poner de foto un personaje (con la brillante de su título) o volver a la de
-- tu cuenta (p_url null y p_cuenta = la de Discord o Google; si no lo es, el
-- trigger la deja sin foto)
create or replace function public.kiroku_foto(p_url text, p_media integer default null, p_cuenta text default null)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare yo uuid := auth.uid(); r public.perfiles;
begin
  if yo is null then raise exception 'kiroku_gacha_sesion: hace falta un perfil'; end if;
  if p_url is not null and not exists (select 1 from public.cartas where usuario = yo and media_id = p_media and brillante) then
    raise exception 'kiroku_cosmetico: la foto de personaje pide la carta brillante de ese título';
  end if;
  update public.perfiles set foto = p_url, avatar_url = coalesce(p_url, p_cuenta) where id = yo returning * into r;
  if not found then raise exception 'kiroku_gacha_sesion: hace falta un perfil'; end if;
  return jsonb_build_object('foto', r.foto, 'avatar_url', r.avatar_url);
end $$;
revoke all on function public.kiroku_foto(text, integer, text) from public, anon;
grant execute on function public.kiroku_foto(text, integer, text) to authenticated;

-- La minifoto devuelve también la foto como queda, para que la web no se
-- quede con una que la base de datos ya no tiene
create or replace function public.kiroku_emblema(p_url text, p_media integer default null)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare yo uuid := auth.uid(); r public.perfiles;
begin
  if yo is null then raise exception 'kiroku_gacha_sesion: hace falta un perfil'; end if;
  if p_url is not null and not exists (select 1 from public.cartas where usuario = yo and media_id = p_media and brillante) then
    raise exception 'kiroku_cosmetico: la minifoto pide la carta brillante de ese título';
  end if;
  update public.perfiles set emblema = p_url where id = yo returning * into r;
  if not found then raise exception 'kiroku_gacha_sesion: hace falta un perfil'; end if;
  return jsonb_build_object('emblema', r.emblema, 'avatar_url', r.avatar_url);
end $$;
revoke all on function public.kiroku_emblema(text, integer) from public, anon;
grant execute on function public.kiroku_emblema(text, integer) to authenticated;


-- ════════════════════════════════════════════════════════════════════════════
-- Lo recaudado en Ko-fi, solo (2026-12-17-apoyo.sql). El token se pone aparte:
-- ver la cabecera de la migración.
-- ════════════════════════════════════════════════════════════════════════════

create table if not exists public.apoyo (
  id       text primary key check (char_length(id) between 1 and 100),
  cantidad numeric(10, 2) not null check (cantidad > 0 and cantidad < 100000),
  moneda   text not null check (moneda ~ '^[A-Z]{3}$'),
  tipo     text not null default 'Donation' check (char_length(tipo) <= 40),
  creado   timestamptz not null default now()
);
alter table public.apoyo enable row level security;
revoke all on public.apoyo from anon, authenticated;

create table if not exists public.apoyo_ajustes (
  id        boolean primary key default true check (id),
  token_sha text not null check (token_sha ~ '^[0-9a-f]{64}$')
);
alter table public.apoyo_ajustes enable row level security;
revoke all on public.apoyo_ajustes from anon, authenticated;

-- El euro de Zehro (13-12) llegó antes del webhook
insert into public.apoyo (id, cantidad, moneda, tipo, creado)
values ('previo-2026-12-13', 1, 'EUR', 'Donation', '2026-12-13 01:00+01')
on conflict (id) do nothing;

-- La llama el Worker con lo que manda Ko-fi. Solo apunta si el token cuadra;
-- el mismo pago dos veces (Ko-fi reintenta con el mismo) se apunta una.
-- 2026-12-17b: el pago de prueba de Ko-fi se apunta aparte, sin sumar
create or replace function public.kiroku_kofi(p_token text, p_datos jsonb)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v_id text := left(coalesce(nullif(p_datos->>'kofi_transaction_id', ''), p_datos->>'message_id'), 100);
  can numeric;
  cuando timestamptz;
  prueba boolean;
begin
  if not exists (select 1 from public.apoyo_ajustes
                 where token_sha = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')) then
    raise exception 'kiroku_kofi: token';
  end if;
  if v_id is null then raise exception 'kiroku_kofi: sin id'; end if;
  -- El pago de prueba del panel de Ko-fi: se apunta como «Prueba», que no
  -- suma, con su message_id (cada prueba trae uno)
  prueba := v_id = '00000000-1111-2222-3333-444444444444';
  if prueba then v_id := left('prueba-' || coalesce(nullif(p_datos->>'message_id', ''), md5(random()::text)), 100); end if;
  begin can := (p_datos->>'amount')::numeric; exception when others then raise exception 'kiroku_kofi: cantidad'; end;
  begin cuando := coalesce((p_datos->>'timestamp')::timestamptz, now()); exception when others then cuando := now(); end;
  insert into public.apoyo (id, cantidad, moneda, tipo, creado)
  values (v_id, can, upper(coalesce(p_datos->>'currency', 'EUR')),
          case when prueba then 'Prueba' else left(coalesce(p_datos->>'type', 'Donation'), 40) end, least(cuando, now()))
  on conflict (id) do nothing;
  return case when prueba then 'prueba' else 'ok' end;
end $$;
revoke all on function public.kiroku_kofi(text, jsonb) from public, anon, authenticated;
grant execute on function public.kiroku_kofi(text, jsonb) to anon;

create or replace function public.kiroku_apoyo()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'total', coalesce(sum(cantidad) filter (where moneda = 'EUR' and tipo in ('Donation', 'Subscription')), 0),
    'pagos', count(*) filter (where moneda = 'EUR' and tipo in ('Donation', 'Subscription')),
    'ultimo', max(creado) filter (where tipo in ('Donation', 'Subscription')),
    'pruebas', count(*) filter (where tipo = 'Prueba'),
    'ultimo_aviso', max(creado) filter (where id <> 'previo-2026-12-13'))
  from public.apoyo
$$;
revoke all on function public.kiroku_apoyo() from public, anon, authenticated;
grant execute on function public.kiroku_apoyo() to anon, authenticated;


-- ── El edit de la Eclipse (2026-12-18-edit-eclipse.sql) ──────────────────────
create table if not exists public.edits (
  usuario uuid primary key references public.perfiles (id) on delete cascade,
  red     text not null check (red in ('tt', 'yt')),
  video   text not null check ((red = 'tt' and video ~ '^[0-9]{8,25}$') or (red = 'yt' and video ~ '^[A-Za-z0-9_-]{11}$')),
  puesto  timestamptz not null default now(),
  por     uuid references public.perfiles (id) on delete set null
);
alter table public.edits enable row level security;
revoke all on public.edits from anon, authenticated;
grant select on public.edits to authenticated;
drop policy if exists "edits: leer" on public.edits;
create policy "edits: leer" on public.edits for select to authenticated using (true);

-- Poner (p_red 'tt' o 'yt' y el id del vídeo) o quitar (p_red null) el edit
-- de alguien. Solo el admin.
create or replace function public.kiroku_edit(p_usuario uuid, p_red text, p_video text)
returns text
language plpgsql security definer set search_path = public
as $$
begin
  if not public.kiroku_soy_admin() then raise exception 'kiroku_admin: solo el admin'; end if;
  if p_red is null then
    delete from public.edits where usuario = p_usuario;
    return 'quitado';
  end if;
  if not ((p_red = 'tt' and p_video ~ '^[0-9]{8,25}$') or (p_red = 'yt' and p_video ~ '^[A-Za-z0-9_-]{11}$')) then
    raise exception 'kiroku_edit: el vídeo no es válido';
  end if;
  if not exists (select 1 from public.perfiles where id = p_usuario) then raise exception 'kiroku_edit: esa cuenta no existe'; end if;
  insert into public.edits (usuario, red, video, por) values (p_usuario, p_red, p_video, auth.uid())
  on conflict (usuario) do update set red = excluded.red, video = excluded.video, puesto = now(), por = excluded.por;
  return 'hecho';
end $$;
revoke all on function public.kiroku_edit(uuid, text, text) from public, anon;
grant execute on function public.kiroku_edit(uuid, text, text) to authenticated;

-- Quién tiene la Eclipse (y de qué título). El admin no puede leer las cartas
-- de los archivos cerrados; esto solo dice quién la tiene.
create or replace function public.kiroku_eclipses()
returns table (usuario uuid, media_id integer)
language sql stable security definer set search_path = public
as $$
  select c.usuario, c.media_id from public.cartas c where c.eclipse and public.kiroku_soy_admin()
$$;
revoke all on function public.kiroku_eclipses() from public, anon;
grant execute on function public.kiroku_eclipses() to authenticated;


-- ── Evento de Navidad (2026-12-19-navidad.sql) ───────────────────────────────
-- Del 20-12-2026 al 6-1-2027, hora de Madrid. Las columnas `adviento` y
-- `adviento_tickets` van con las del Gacha; el set «Invierno» en kiroku_premio y
-- el marco «Nieve» en kiroku_cosmeticos.
-- El día en Madrid dentro de `margen` (las pruebas la sustituyen para fingir la fecha)
create or replace function public.kiroku_dia_madrid(margen interval default interval '0')
returns date
language sql stable
as $$ select ((now() + margen) at time zone 'Europe/Madrid')::date $$;
revoke all on function public.kiroku_dia_madrid(interval) from public, anon, authenticated;

-- Abrir la casilla `p_dia`. En la del 25 y la del 6, `p_carta` es la carta que
-- sale ({ media_id, pozo, rareza, media }), que se guarda brillante.
-- Devuelve { gacha, tickets, carta }.
create or replace function public.kiroku_adviento(p_dia date, p_carta jsonb default null)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  yo      uuid := auth.uid();
  inicio  constant date := date '2026-12-20';
  fin     constant date := date '2027-01-06';
  -- El día de Madrid, con un margen de 15 minutos por si el reloj del
  -- dispositivo va un poco adelantado o atrasado a medianoche
  antes   date := public.kiroku_dia_madrid(interval '-15 minutes');
  despues date := public.kiroku_dia_madrid(interval '15 minutes');
  especial boolean := p_dia in (date '2026-12-25', date '2027-01-06');
  est     public.gacha;
  fila    public.cartas;
  v_pozo  text;
  nueva   boolean;
  t       integer := 0;
begin
  if yo is null or not exists (select 1 from public.perfiles where id = yo) then raise exception 'kiroku_gacha_sesion: hace falta un perfil'; end if;
  if p_dia is null or p_dia < inicio or p_dia > fin then raise exception 'kiroku_adviento_fecha: esa casilla no existe'; end if;
  if despues < inicio or antes > fin then raise exception 'kiroku_adviento_fecha: el evento no está abierto'; end if;
  -- Las normales, solo su día; las especiales, desde su día hasta el final
  if especial then
    if despues < p_dia then raise exception 'kiroku_adviento_fecha: aún no se puede abrir'; end if;
  elsif p_dia not in (antes, despues) then
    raise exception 'kiroku_adviento_fecha: esa casilla no es la de hoy';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('kiroku_gacha:' || yo::text, 0));
  insert into public.gacha (usuario) values (yo) on conflict (usuario) do nothing;
  select * into est from public.gacha where usuario = yo;
  if p_dia = any (est.adviento) then raise exception 'kiroku_adviento_abierta: esa casilla ya está abierta'; end if;

  if not especial then
    t := 2;
    update public.gacha set adviento = adviento || p_dia, adviento_tickets = adviento_tickets + t, editado = now()
     where usuario = yo returning * into est;
    return jsonb_build_object('gacha', to_jsonb(est), 'tickets', t, 'carta', null);
  end if;

  -- La carta brillante
  if p_carta is null or jsonb_typeof(p_carta) <> 'object' or jsonb_typeof(p_carta->'media') <> 'object'
     or coalesce(p_carta->>'media_id', '') !~ '^[0-9]{1,9}$' or (p_carta->>'media_id')::integer < 1
     or (p_carta->>'pozo') not in ('anime', 'manga') or (p_carta->>'rareza') not in ('n', 'r', 'sr', 'ssr') then
    raise exception 'kiroku_adviento_carta: falta la carta';
  end if;
  v_pozo := p_carta->>'pozo';
  select * into fila from public.cartas where usuario = yo and media_id = (p_carta->>'media_id')::integer;
  nueva := not found;
  if not nueva and fila.brillante then raise exception 'kiroku_adviento_carta: esa ya la tienes brillante'; end if;
  if nueva then
    if (select count(*) from public.cartas where usuario = yo) >= 8000 then raise exception 'kiroku_gacha_tope: límite de 8000 cartas'; end if;
    insert into public.cartas (usuario, media_id, pozo, rareza, media, numero, brillante, despierta)
    values (yo, (p_carta->>'media_id')::integer, v_pozo, p_carta->>'rareza', p_carta->'media',
            coalesce((select max(numero) from public.cartas where usuario = yo and pozo = v_pozo), 0) + 1,
            true, case when public.kiroku_visto(yo, (p_carta->>'media_id')::integer) then now() end)
    returning * into fila;
  else
    -- La tenías sin brillo: ahora brilla, y cuenta como repetida (un fragmento)
    update public.cartas set veces = veces + 1, rareza = p_carta->>'rareza', media = p_carta->'media', brillante = true, editado = now()
     where usuario = yo and media_id = fila.media_id
    returning * into fila;
  end if;
  update public.gacha set adviento = adviento || p_dia, fragmentos = fragmentos + case when nueva then 0 else 1 end, editado = now()
   where usuario = yo returning * into est;
  return jsonb_build_object('gacha', to_jsonb(est), 'tickets', 0,
    'carta', to_jsonb(fila) || jsonb_build_object('nueva', nueva, 'brilla', true, 'eclipsa', false));
end $$;
revoke all on function public.kiroku_adviento(date, jsonb) from public, anon;
grant execute on function public.kiroku_adviento(date, jsonb) to authenticated;
