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

-- Bloqueos (1.0, H; 2026-12-24-reacciones-bloqueos.sql): van aquí porque la
-- regla de lectura de perfiles los mira. Lo demás, al final.
create table if not exists public.bloqueos (
  quien    uuid not null references public.perfiles (id) on delete cascade,
  a_quien  uuid not null references public.perfiles (id) on delete cascade,
  creado   timestamptz not null default now(),
  primary key (quien, a_quien),
  check (quien <> a_quien)
);
create index if not exists bloqueos_a_quien_idx on public.bloqueos (a_quien);
alter table public.bloqueos enable row level security;
revoke all on public.bloqueos from anon, authenticated;

-- ¿Hay un bloqueo entre los dos, en cualquier sentido?
create or replace function public.kiroku_bloqueo(a uuid, b uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.bloqueos where (quien = a and a_quien = b) or (quien = b and a_quien = a));
$$;
revoke all on function public.kiroku_bloqueo(uuid, uuid) from public, anon, authenticated;

-- Con quién tienes un bloqueo tú, en cualquier sentido (lo usa la regla de
-- perfiles, que va con los permisos de quien lee y no puede leer bloqueos)
create or replace function public.kiroku_con_bloqueo()
returns setof uuid
language sql stable security definer set search_path = public
as $$
  select a_quien from public.bloqueos where quien = auth.uid()
  union
  select quien from public.bloqueos where a_quien = auth.uid();
$$;
revoke all on function public.kiroku_con_bloqueo() from public, anon;
grant execute on function public.kiroku_con_bloqueo() to authenticated;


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
  for select to authenticated using (id = (select auth.uid()) or id not in (select public.kiroku_con_bloqueo()));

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
  if p_para is null or p_para = yo or not exists (select 1 from public.perfiles where id = p_para) or public.kiroku_bloqueo(yo, p_para) then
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
  select auth.uid() is not null and (objetivo = auth.uid() or (not public.kiroku_bloqueo(objetivo, auth.uid()) and coalesce(
    (select case p.ve_archivo
              when 'todos' then true
              when 'amigos' then public.kiroku_son_amigos(objetivo, auth.uid())
                              or exists (select 1 from public.permisos where dueno = objetivo and invitado = auth.uid())
              else false end
       from public.perfiles p where p.id = objetivo), false)));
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
     and (p.id = auth.uid() or (
          not exists (select 1 from public.bloqueos b where (b.quien = auth.uid() and b.a_quien = p.id) or (b.quien = p.id and b.a_quien = auth.uid()))
          and (p.ve_archivo = 'todos'
               or (p.ve_archivo = 'amigos' and (
                     exists (select 1 from public.amistades a where a.aceptada is not null
                               and ((a.de = p.id and a.para = auth.uid()) or (a.para = p.id and a.de = auth.uid())))
                     or exists (select 1 from public.permisos q where q.dueno = p.id and q.invitado = auth.uid()))))));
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

-- Columnas que usan las reglas de aquí abajo. Van aquí (y otra vez más abajo,
-- donde nacieron) para que una instalación nueva salga en el mismo orden que una
-- actualizada: recomendado_por (0.8), oculto (0.9.4) y solo_yo (1.0, D).
alter table public.entradas add column if not exists recomendado_por uuid
  references public.perfiles (id) on delete set null;
alter table public.entradas add column if not exists oculto boolean not null default false;
-- 1.0 (D, privacidad por título): «Solo yo». Nadie más lo ve: ni Gente, ni la
-- actividad, ni el enlace público, ni el ranking, ni «quién lo ha visto», ni
-- Comparar, ni el diario, ni las notas, ni las reacciones. Para ti cuenta igual.
alter table public.entradas add column if not exists solo_yo boolean not null default false;
-- 1.0 (H, nota por apartados): Historia, Animación, Música y Personajes, y los
-- propios («x:Nombre», 1-30 letras; 21-12), de 0 a 10, como mucho 10; «disfrute» sigue
-- valiendo (lo de antes). Null = sin apartados. Lo leen los mismos que la nota.
create or replace function public.kiroku_apartados_validos(a jsonb)
returns boolean
language sql immutable set search_path = public
as $$
  select a is null or (jsonb_typeof(a) = 'object'
    and (select count(*) from jsonb_object_keys(a)) <= 10
    and not exists (
    select 1 from jsonb_each(a) x
     where not (x.key in ('historia', 'animacion', 'musica', 'personajes', 'disfrute')
                or (x.key like 'x:%' and char_length(x.key) between 3 and 32
                    and x.key !~ '[[:cntrl:]]' and btrim(substr(x.key, 3)) = substr(x.key, 3)))
        or jsonb_typeof(x.value) <> 'number'
        or (x.value)::text::numeric not between 0 and 10
        or (x.value)::text::numeric * 10 <> round((x.value)::text::numeric * 10)))
$$;
revoke all on function public.kiroku_apartados_validos(jsonb) from public, anon, authenticated;
grant execute on function public.kiroku_apartados_validos(jsonb) to authenticated;
alter table public.entradas add column if not exists apartados jsonb;
do $$ begin
  alter table public.entradas add constraint entradas_apartados_check check (public.kiroku_apartados_validos(apartados));
exception when duplicate_object then null; end $$;

-- Las entradas se leen solo si el archivo es tuyo, público o te han dado permiso
-- (y, desde la 1.0, si no es «Solo yo»)
drop policy if exists "entradas: leer con sesión" on public.entradas;
drop policy if exists "entradas: leer si se puede" on public.entradas;
create policy "entradas: leer si se puede" on public.entradas
  for select to authenticated using (usuario in (select public.kiroku_visibles()) and (not solo_yo or usuario = (select auth.uid())));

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
  select receptor <> auth.uid() and not public.kiroku_baneado(auth.uid()) and not public.kiroku_bloqueo(receptor, auth.uid()) and coalesce(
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
-- 1.0 (AB y AC): tickets por votar el anime de la temporada y por el aniversario
alter table public.gacha add column if not exists extra_tickets integer not null default 0;
do $$ begin
  alter table public.gacha add constraint gacha_extra_check check (extra_tickets between 0 and 100000);
exception when duplicate_object then null; end $$;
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
  -- terminados), 1 por logro (68 como mucho; 1.0: «Palabra cumplida», y «Diario de a bordo», «Eco» y «Constancia»), 1 por cada 10 notas y el calendario
  select least(1000000, 2 * floor(sqrt(s.xp / 25)) + 2 * s.terminados + ceil(1.5 * s.terminados) + 68 + floor(s.notas / 10) + 10
         + coalesce((select canjeados + 3 * cardinality(premios) + misiones + regalos + cal_tickets + invitaciones + adviento_tickets + extra_tickets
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
  tras     integer;   -- a la cuántas ha salido la SSR (para el historial)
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
    tras := case when p_diaria is null and c->>'rareza' = 'ssr' then piedad + 1 end;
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
    salida := salida || jsonb_build_array(to_jsonb(fila) || jsonb_build_object('nueva', nueva, 'brilla', brilla, 'eclipsa', eclipsa, 'tras', tras));
  end loop;
  if p_diaria is null then
    if p_pozo = 'anime' then est.piedad_anime := piedad; else est.piedad_manga := piedad; end if;
  end if;

  update public.gacha set gastados = est.gastados, fragmentos = est.fragmentos, piedad_anime = est.piedad_anime,
         piedad_manga = est.piedad_manga, diaria = est.diaria, racha = est.racha, editado = now()
   where usuario = yo returning * into est;
  perform public.kiroku_apunta_tirada(yo, case when p_diaria is null then 'tirada' else 'recuerdo' end, salida);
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
  select auth.uid() is not null and dueno is not null and (dueno = auth.uid() or (not public.kiroku_bloqueo(dueno, auth.uid()) and coalesce(
    (select case p.fotos_ve
              when 'todos' then true
              when 'amigos' then public.kiroku_son_amigos(dueno, auth.uid())
                              or exists (select 1 from public.permisos q where q.dueno = kiroku_ve_fotos.dueno and q.invitado = auth.uid())
              when 'archivo' then public.kiroku_puede_ver(dueno)
              else false end
       from public.perfiles p where p.id = dueno), false)));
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
as $$ select count(*)::integer from storage.objects where bucket_id = 'fotos' and name like dueno::text || '/%'
     and dueno = auth.uid()   -- cuántas tiene otro no es cosa tuya $$;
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
         e.progreso, e.anio, e.mes, e.generos, e.recomendado_por, e.creado, e.editado,
         -- 1.0 (D): al final (una vista solo admite columnas nuevas detrás)
         e.solo_yo,
         e.apartados   -- 1.0 (H)
    from public.entradas e
   where e.usuario in (select public.kiroku_visibles()) and (not e.solo_yo or e.usuario = auth.uid());
revoke all on public.entradas_ver from public, anon, authenticated;
grant select on public.entradas_ver to authenticated;

-- ¿Puedo leer (y dar me gusta, o reportar) el comentario de esta entrada?
create or replace function public.kiroku_ve_comentario(p_entrada uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.entradas e
                  where e.id = p_entrada and btrim(e.comentario) <> '' and not e.oculto and not e.solo_yo and e.usuario <> auth.uid()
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
  if jsonb_array_length(p_filas) <= 10 then
    perform public.kiroku_cuenta_semana(auth.uid(), p_filas);
    -- 1.0 (C): el diario, con lo de antes de guardar (importar, más de 10, no)
    perform public.kiroku_apunta_diario(auth.uid(), p_filas);
  end if;
  return query
  with r as (
    select * from jsonb_populate_recordset(null::public.entradas, p_filas)
  ), puestas as (
    insert into public.entradas as e (id, usuario, media_id, media, titulo, tipo, estado, nota, comentario, progreso, anio, mes, generos, recomendado_por, creado, solo_yo, apartados)
    select coalesce(r.id, gen_random_uuid()), auth.uid(), r.media_id, r.media, r.titulo, coalesce(r.tipo, 'anime'), coalesce(r.estado, 'pendiente'),
           r.nota, coalesce(r.comentario, ''), coalesce(r.progreso, 0), r.anio, r.mes, coalesce(r.generos, '{}'), r.recomendado_por, coalesce(r.creado, now()),
           coalesce(r.solo_yo, false), r.apartados
      from r
    on conflict (id) do update set
      media_id = excluded.media_id, media = excluded.media, titulo = excluded.titulo, tipo = excluded.tipo, estado = excluded.estado,
      nota = excluded.nota, comentario = excluded.comentario, progreso = excluded.progreso, anio = excluded.anio, mes = excluded.mes,
      generos = excluded.generos, recomendado_por = excluded.recomendado_por, creado = excluded.creado,
      -- 1.0 (D): una web de antes no manda «solo_yo»: entonces se queda como estaba
      solo_yo = coalesce((select x.solo_yo from r x where x.id = e.id limit 1), e.solo_yo),
      -- 1.0 (H): igual con los apartados, pero aquí null también vale (quitarlos): se mira si viene la clave
      apartados = case when exists (select 1 from jsonb_array_elements(p_filas) f where f->>'id' = e.id::text and f ? 'apartados')
                       then excluded.apartados else e.apartados end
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
  tipo    text not null check (tipo in ('oculto', 'aviso', 'baneo', 'mensaje', 'mensaje_baneo')),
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
              and not public.kiroku_bloqueo(dueno, auth.uid())
              and exists (select 1 from public.adulto_permisos where adulto_permisos.dueno = kiroku_zona_lee.dueno
                                                                  and invitado = auth.uid())))
$$;
revoke all on function public.kiroku_zona_lee(uuid) from public, anon;
grant execute on function public.kiroku_zona_lee(uuid) to authenticated;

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
  perform public.kiroku_apunta_tirada(yo, 'regalo', jsonb_build_array(to_jsonb(fila) || jsonb_build_object('nueva', nueva, 'brilla', true, 'eclipsa', false)));
  return jsonb_build_object('gacha', to_jsonb(est), 'tickets', 0,
    'carta', to_jsonb(fila) || jsonb_build_object('nueva', nueva, 'brilla', true, 'eclipsa', false));
end $$;
revoke all on function public.kiroku_adviento(date, jsonb) from public, anon;
grant execute on function public.kiroku_adviento(date, jsonb) to authenticated;


-- ── El Gacha se sortea aquí (2027-01-04-gacha-servidor.sql) ──────────────────
-- La web no elige la carta: dice el pozo y cuántas. Las cuentas (tickets, piedad,
-- brillo) siguen en kiroku_invoca y kiroku_adviento.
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


-- Lo de 2027-01-06-historial-errores-imagen.sql
-- ── Historial del Gacha ─────────────────────────────────────────────────────
-- Las últimas 200 cartas que te han salido (invocar, Recuerdo y regalos del
-- adviento). Solo las ves tú; las apuntan kiroku_invoca y kiroku_adviento.
create table if not exists public.gacha_historial (
  id        bigint generated always as identity primary key,
  usuario   uuid not null references public.perfiles (id) on delete cascade,
  media_id  integer not null,
  titulo    text not null default '',
  pozo      text not null,
  rareza    text not null,
  via       text not null check (via in ('tirada', 'recuerdo', 'regalo')),
  nueva     boolean not null default false,
  brilla    boolean not null default false,
  eclipse   boolean not null default false,
  tras      smallint,   -- solo en una SSR: a la cuántas invocaciones salió
  creado    timestamptz not null default now()
);
create index if not exists gacha_historial_idx on public.gacha_historial (usuario, id desc);
alter table public.gacha_historial enable row level security;
revoke all on public.gacha_historial from anon, authenticated;
grant select on public.gacha_historial to authenticated;
drop policy if exists "historial: ver el propio" on public.gacha_historial;
create policy "historial: ver el propio" on public.gacha_historial
  for select to authenticated using (usuario = (select auth.uid()));

create or replace function public.kiroku_apunta_tirada(p_usuario uuid, p_via text, p_cartas jsonb)
returns void
language sql volatile security definer set search_path = public
as $$
  insert into public.gacha_historial (usuario, media_id, titulo, pozo, rareza, via, nueva, brilla, eclipse, tras)
  select p_usuario, (c->>'media_id')::integer, left(coalesce(c->'media'->'title'->>'english', c->'media'->'title'->>'romaji', c->'media'->'title'->>'native', ''), 120),
         c->>'pozo', c->>'rareza', p_via, coalesce((c->>'nueva')::boolean, false), coalesce((c->>'brilla')::boolean, false), coalesce((c->>'eclipsa')::boolean, false), (c->>'tras')::smallint
    from jsonb_array_elements(p_cartas) with ordinality t(c, o) order by o;
  delete from public.gacha_historial where usuario = p_usuario
     and id < (select min(id) from (select id from public.gacha_historial where usuario = p_usuario order by id desc limit 200) x);
$$;
revoke all on function public.kiroku_apunta_tirada(uuid, text, jsonb) from public, anon, authenticated;

-- ── Errores de la web ───────────────────────────────────────────────────────
-- Cuando a alguien se le rompe algo, su navegador lo apunta aquí para que lo vea el
-- admin (Admin → Errores). Agrupados, y sin decir a quién: ni quién, ni qué título.
create table if not exists public.fallos_web (
  huella     text primary key,
  mensaje    text not null,
  donde      text not null default '',
  vista      text not null default '',
  version    text not null default '',
  navegador  text not null default '',
  veces      integer not null default 1,
  primero    timestamptz not null default now(),
  ultimo     timestamptz not null default now()
);
alter table public.fallos_web enable row level security;
revoke all on public.fallos_web from anon, authenticated;

create or replace function public.kiroku_fallo(p_mensaje text, p_donde text default '', p_vista text default '', p_version text default '', p_navegador text default '')
returns void
language plpgsql volatile security definer set search_path = public
as $$
declare h text := md5(left(coalesce(p_mensaje, ''), 300) || '|' || left(coalesce(p_donde, ''), 120) || '|' || left(coalesce(p_version, ''), 20));
begin
  if auth.uid() is null or not exists (select 1 from public.perfiles where id = auth.uid()) or btrim(coalesce(p_mensaje, '')) = '' then return; end if;
  update public.fallos_web set veces = least(veces + 1, 1000000), ultimo = now(), vista = left(coalesce(p_vista, ''), 40), navegador = left(coalesce(p_navegador, ''), 60) where huella = h;
  if found then return; end if;
  delete from public.fallos_web where ultimo < now() - interval '30 days';
  -- 300 distintos como mucho: si se llena, no entran más hasta que se miren
  if (select count(*) from public.fallos_web) >= 300 then return; end if;
  insert into public.fallos_web (huella, mensaje, donde, vista, version, navegador)
  values (h, left(p_mensaje, 300), left(coalesce(p_donde, ''), 120), left(coalesce(p_vista, ''), 40), left(coalesce(p_version, ''), 20), left(coalesce(p_navegador, ''), 60))
  on conflict (huella) do update set veces = public.fallos_web.veces + 1, ultimo = now();
end $$;
revoke all on function public.kiroku_fallo(text, text, text, text, text) from public, anon;
grant execute on function public.kiroku_fallo(text, text, text, text, text) to authenticated;

create or replace function public.kiroku_fallos()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.kiroku_soy_admin() then raise exception 'kiroku_admin: solo el admin'; end if;
  return coalesce((select jsonb_agg(to_jsonb(f) order by f.ultimo desc) from public.fallos_web f), '[]'::jsonb);
end $$;
revoke all on function public.kiroku_fallos() from public, anon;
grant execute on function public.kiroku_fallos() to authenticated;

-- Quitar uno (ya arreglado) o, sin huella, todos
create or replace function public.kiroku_fallos_quita(p_huella text default null)
returns void
language plpgsql volatile security definer set search_path = public
as $$
begin
  if not public.kiroku_soy_admin() then raise exception 'kiroku_admin: solo el admin'; end if;
  delete from public.fallos_web where p_huella is null or huella = p_huella;
end $$;
revoke all on function public.kiroku_fallos_quita(text) from public, anon;
grant execute on function public.kiroku_fallos_quita(text) to authenticated;

-- ── Imagen del enlace público ───────────────────────────────────────────────
-- La que sale al pegar tu enlace en Discord o WhatsApp (nota media, cifras y
-- favoritos). La dibuja tu navegador y la sirve el Worker (/p/alias). Solo con el
-- enlace público activado: al apagarlo, se borra.
create table if not exists public.imagenes_publicas (
  usuario  uuid primary key references public.perfiles (id) on delete cascade,
  img      bytea not null check (octet_length(img) between 100 and 250000),
  editado  timestamptz not null default now()
);
alter table public.imagenes_publicas enable row level security;
revoke all on public.imagenes_publicas from anon, authenticated;

create or replace function public.kiroku_imagen_guarda(p_img text)
returns void
language plpgsql volatile security definer set search_path = public
as $$
declare b bytea;
begin
  if not exists (select 1 from public.perfiles where id = auth.uid() and publico) then raise exception 'kiroku_imagen: el enlace público está apagado'; end if;
  if p_img is null or length(p_img) > 340000 then raise exception 'kiroku_imagen: demasiado grande'; end if;
  begin b := decode(p_img, 'base64'); exception when others then raise exception 'kiroku_imagen: no es una imagen'; end;
  -- Solo JPEG
  if octet_length(b) not between 100 and 250000 or substring(b from 1 for 3) <> '\xffd8ff'::bytea then raise exception 'kiroku_imagen: no es una imagen'; end if;
  insert into public.imagenes_publicas (usuario, img) values (auth.uid(), b)
  on conflict (usuario) do update set img = excluded.img, editado = now();
end $$;
revoke all on function public.kiroku_imagen_guarda(text) from public, anon;
grant execute on function public.kiroku_imagen_guarda(text) to authenticated;

-- La lee cualquiera (el Worker, sin cuenta), como kiroku_publico
create or replace function public.kiroku_imagen(p_alias text)
returns text
language sql stable security definer set search_path = public
as $$
  select translate(encode(i.img, 'base64'), E'\n', '') from public.imagenes_publicas i join public.perfiles p on p.id = i.usuario
   where p.alias = lower(p_alias) and p.publico
$$;
revoke all on function public.kiroku_imagen(text) from public;
grant execute on function public.kiroku_imagen(text) to anon, authenticated;

create or replace function public.kiroku_imagen_fuera()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from public.imagenes_publicas where usuario = new.id;
  return new;
end $$;
revoke all on function public.kiroku_imagen_fuera() from public, anon, authenticated;
drop trigger if exists perfiles_imagen_fuera on public.perfiles;
create trigger perfiles_imagen_fuera after update of publico on public.perfiles
  for each row when (old.publico and not new.publico) execute function public.kiroku_imagen_fuera();


-- ── Borrar cuenta, también la de acceso (2026-12-20-borrar-cuenta.sql) ────────
-- Borra la fila de auth.users de quien llama; la cascada hace el resto.
create or replace function public.kiroku_borra_cuenta()
returns text
language plpgsql security definer set search_path = public
as $$
declare
  yo uuid := auth.uid();
begin
  if yo is null then raise exception 'kiroku_gacha_sesion: hace falta una sesión'; end if;
  delete from auth.users where id = yo;
  if not found then raise exception 'kiroku_borra_cuenta: esa cuenta ya no existe'; end if;
  return 'borrada';
end $$;
revoke all on function public.kiroku_borra_cuenta() from public, anon;
grant execute on function public.kiroku_borra_cuenta() to authenticated;

-- ── En pausa (2026-12-21-pausa.sql) ──────────────────────────────────────────
-- Un estado más: lo que dejaste a medias para seguir más adelante. Ni Viendo ni
-- Abandonado. Su progreso cuenta como el de Viendo (enlace público, techo de tickets).
alter table public.entradas drop constraint if exists entradas_estado_check;
alter table public.entradas add constraint entradas_estado_check check (estado in ('visto', 'viendo', 'pausa', 'pendiente', 'revisto', 'abandonado'));
alter table public.adulto_entradas drop constraint if exists adulto_entradas_estado_check;
alter table public.adulto_entradas add constraint adulto_entradas_estado_check check (estado in ('visto', 'viendo', 'pausa', 'pendiente', 'revisto', 'abandonado'));

-- ── Diario con fechas (2026-12-22-diario.sql) ────────────────────────────────
-- Qué día ves cada episodio: lo apunta kiroku_guarda (kiroku_apunta_diario), no
-- la web. Lo lee quien ve tu archivo; la hora, solo tú. Atemporal no se apunta.
create table if not exists public.visionados (
  id        bigint generated always as identity primary key,
  usuario   uuid not null references public.perfiles (id) on delete cascade,
  media_id  integer not null,
  manga     boolean not null default false,
  desde     integer not null default 0 check (desde >= 0),
  hasta     integer not null default 0 check (hasta >= desde),
  termina   boolean not null default false,
  cuando    timestamptz not null default now()
);
create index if not exists visionados_usuario_idx on public.visionados (usuario, cuando desc);
create index if not exists visionados_media_idx on public.visionados (usuario, media_id, cuando desc);
alter table public.visionados enable row level security;
revoke all on public.visionados from anon, authenticated;

-- Lo llama kiroku_guarda antes de guardar (lee cómo estaba cada fila)
create or replace function public.kiroku_apunta_diario(yo uuid, p_filas jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  r       public.entradas;
  viejo   public.entradas;
  habia   boolean;
  manga   boolean;
  total   jsonb;
  tope    integer;
  antes   integer;
  nuevo   integer;
  sube    integer;
  fin     boolean;
  termina boolean;
  puso    boolean := false;
  v_hoy   date := public.kiroku_dia_madrid();
begin
  for r in select * from jsonb_populate_recordset(null::public.entradas, p_filas) loop
    continue when r.media_id is null;
    select * into viejo from public.entradas e where e.id = r.id;
    habia := found;
    continue when habia and viejo.usuario <> yo;
    -- Cambiar a qué título apunta una entrada es una corrección, no haberlo visto
    continue when habia and viejo.media_id is distinct from r.media_id;
    fin := coalesce(r.estado, 'pendiente') in ('visto', 'revisto');
    if fin and r.anio is null then
      -- Atemporal: visto hace tiempo. Lo de esta semana de ese título sobra
      delete from public.visionados v where v.usuario = yo and v.media_id = r.media_id and v.cuando > now() - interval '7 days';
      continue;
    end if;
    manga := coalesce(r.tipo, 'anime') = 'manga';
    total := case when manga then r.media->'chapters' else r.media->'episodes' end;
    tope := case when jsonb_typeof(total) = 'number' then least((total #>> '{}')::numeric, 100000)::integer else 100000 end;
    antes := least(case when habia then coalesce(viejo.progreso, 0) else 0 end, tope);
    nuevo := greatest(least(coalesce(r.progreso, 0), tope), 0);
    if nuevo < antes then
      -- Quitar episodios recorta lo apuntado hoy (y deja de estar terminado)
      delete from public.visionados v where v.usuario = yo and v.media_id = r.media_id
         and (v.cuando at time zone 'Europe/Madrid')::date = v_hoy and v.desde >= nuevo;
      update public.visionados v set hasta = greatest(nuevo, v.desde), termina = v.termina and fin
       where v.usuario = yo and v.media_id = r.media_id and (v.cuando at time zone 'Europe/Madrid')::date = v_hoy and v.hasta > nuevo;
      continue;
    end if;
    if not fin and habia and viejo.estado in ('visto', 'revisto') then
      update public.visionados v set termina = false
       where v.usuario = yo and v.media_id = r.media_id and (v.cuando at time zone 'Europe/Madrid')::date = v_hoy and v.termina;
    end if;
    -- Como mucho 200 de una vez (como el ranking)
    sube := least(nuevo - antes, 200);
    -- Terminar cuenta al llegar a Visto o Revisto; pasar de Visto a Revisto es
    -- haberlo vuelto a ver, y lo demás (Revisto a Visto, Visto con otro año) no
    termina := fin and not (habia and viejo.estado in ('visto', 'revisto')
                            and (viejo.estado = r.estado or r.estado = 'visto'));
    continue when sube <= 0 and not termina;
    insert into public.visionados (usuario, media_id, manga, desde, hasta, termina)
    values (yo, r.media_id, manga, antes, antes + greatest(sube, 0), termina);
    puso := true;
  end loop;
  -- Unas 20 000 filas por persona (años de uso): lo más viejo se va
  if puso then
    delete from public.visionados v where v.usuario = yo and v.id in
      (select w.id from public.visionados w where w.usuario = yo order by w.cuando desc, w.id desc offset 20000);
  end if;
end $$;
revoke all on function public.kiroku_apunta_diario(uuid, jsonb) from public, anon, authenticated;

-- Leer el diario de `p_usuario` desde `p_desde` (como mucho, ~2 años). El día va
-- en hora de Madrid; `cuando` (con la hora) solo en el tuyo.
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

-- ── Notas por episodio (2026-12-23-notas.sql) ────────────────────────────────
-- Una nota pegada a un episodio: la lee quien ve los comentarios del autor y ya ha
-- llegado a ese episodio (lo mira la base de datos con su archivo). Con respuestas.
create table if not exists public.notas_ep (
  id          uuid primary key default gen_random_uuid(),
  autor       uuid not null references public.perfiles (id) on delete cascade,
  media_id    integer not null,
  episodio    integer not null check (episodio between 1 and 100000),
  texto       text not null check (char_length(btrim(texto)) between 1 and 500),
  responde_a  uuid references public.notas_ep (id) on delete cascade,
  creado      timestamptz not null default now()
);
create index if not exists notas_ep_media_idx on public.notas_ep (media_id, episodio);
create index if not exists notas_ep_autor_idx on public.notas_ep (autor, creado desc);
create index if not exists notas_ep_responde_idx on public.notas_ep (responde_a);
alter table public.notas_ep enable row level security;
revoke all on public.notas_ep from anon, authenticated;
-- 2027-01-03: puntuación opcional y editar
alter table public.notas_ep add column if not exists nota numeric(3, 1);
alter table public.notas_ep add column if not exists editado timestamptz;
alter table public.notas_ep drop constraint if exists notas_ep_nota_check;
alter table public.notas_ep add constraint notas_ep_nota_check check (nota is null or (nota between 0 and 10 and nota * 2 = trunc(nota * 2)));
-- Con puntuación, el texto puede ir vacío
alter table public.notas_ep drop constraint if exists notas_ep_texto_check;
alter table public.notas_ep add constraint notas_ep_texto_check check (char_length(texto) <= 500 and (char_length(btrim(texto)) >= 1 or nota is not null));

-- ¿Ha llegado `quien` al episodio `ep` de `media`? (en su archivo normal)
create or replace function public.kiroku_llego(p_quien uuid, p_media integer, p_ep integer)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.entradas e where e.usuario = p_quien and e.media_id = p_media
                   and (e.progreso >= p_ep or e.estado in ('visto', 'revisto')));
$$;
revoke all on function public.kiroku_llego(uuid, integer, integer) from public, anon, authenticated;

-- 1.0 (D): ¿tiene `quien` el título `media` como «Solo yo»? Sus notas de ahí no las ve nadie más
create or replace function public.kiroku_solo_yo(p_quien uuid, p_media integer)
returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.entradas e where e.usuario = p_quien and e.media_id = p_media and e.solo_yo) $$;
revoke all on function public.kiroku_solo_yo(uuid, integer) from public, anon, authenticated;

-- Escribir una nota en el episodio `p_episodio` de `p_media`, o contestar a la
-- nota `p_responde` (entonces el título y el episodio son los de esa nota).
drop function if exists public.kiroku_nota_escribe(integer, integer, text, uuid);
create or replace function public.kiroku_nota_escribe(p_media integer, p_episodio integer, p_texto text, p_responde uuid default null, p_nota numeric default null)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  yo    uuid := auth.uid();
  raiz  public.notas_ep;
  fila  public.notas_ep;
  t     text := btrim(coalesce(p_texto, ''));
begin
  if yo is null or not exists (select 1 from public.perfiles where id = yo) then raise exception 'kiroku_nota_sesion: hace falta un perfil'; end if;
  if public.kiroku_baneado(yo) then raise exception 'kiroku_baneado: estás baneado'; end if;
  if p_responde is not null then p_nota := null; end if;   -- una respuesta no puntúa
  if p_nota is not null and not (p_nota between 0 and 10 and p_nota * 2 = trunc(p_nota * 2)) then raise exception 'kiroku_nota_puntos: de 0 a 10, en medios puntos'; end if;
  if char_length(t) > 500 or (t = '' and p_nota is null) then raise exception 'kiroku_nota_texto: de 1 a 500 caracteres'; end if;
  if p_responde is not null then
    select * into raiz from public.notas_ep n where n.id = p_responde and n.responde_a is null;
    if not found or not (raiz.autor = yo or (raiz.autor in (select public.kiroku_comentarios_visibles())
                                             and public.kiroku_llego(yo, raiz.media_id, raiz.episodio))) then
      raise exception 'kiroku_nota_falta: esa nota ya no está';
    end if;
    p_media := raiz.media_id; p_episodio := raiz.episodio;
  elsif p_media is null or p_episodio is null or p_episodio < 1 or not public.kiroku_llego(yo, p_media, p_episodio) then
    raise exception 'kiroku_nota_llega: solo en un episodio al que ya has llegado';
  end if;
  if (select count(*) from public.notas_ep where autor = yo) >= 2000 then raise exception 'kiroku_nota_tope: como mucho 2000 notas'; end if;
  insert into public.notas_ep (autor, media_id, episodio, texto, responde_a, nota) values (yo, p_media, p_episodio, t, p_responde, p_nota)
  returning * into fila;
  return jsonb_build_object('id', fila.id, 'media_id', fila.media_id, 'episodio', fila.episodio, 'texto', fila.texto,
    'responde_a', fila.responde_a, 'creado', fila.creado, 'nota', fila.nota, 'mia', true);
end $$;
revoke all on function public.kiroku_nota_escribe(integer, integer, text, uuid, numeric) from public, anon;
grant execute on function public.kiroku_nota_escribe(integer, integer, text, uuid, numeric) to authenticated;

-- Cambiar una nota tuya: el texto y la puntuación (null = sin puntuar)
create or replace function public.kiroku_nota_edita(p_id uuid, p_texto text, p_nota numeric default null)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  yo   uuid := auth.uid();
  t    text := btrim(coalesce(p_texto, ''));
  fila public.notas_ep;
begin
  if yo is null then raise exception 'kiroku_nota_sesion: hace falta un perfil'; end if;
  if public.kiroku_baneado(yo) then raise exception 'kiroku_baneado: estás baneado'; end if;
  select * into fila from public.notas_ep n where n.id = p_id and n.autor = yo for update;
  if not found then raise exception 'kiroku_nota_falta: esa nota ya no está'; end if;
  if fila.responde_a is not null then p_nota := null; end if;
  if p_nota is not null and not (p_nota between 0 and 10 and p_nota * 2 = trunc(p_nota * 2)) then raise exception 'kiroku_nota_puntos: de 0 a 10, en medios puntos'; end if;
  if char_length(t) > 500 or (t = '' and p_nota is null) then raise exception 'kiroku_nota_texto: de 1 a 500 caracteres'; end if;
  update public.notas_ep set texto = t, nota = p_nota, editado = now() where id = p_id returning * into fila;
  return jsonb_build_object('id', fila.id, 'texto', fila.texto, 'nota', fila.nota, 'editado', fila.editado);
end $$;
revoke all on function public.kiroku_nota_edita(uuid, text, numeric) from public, anon;
grant execute on function public.kiroku_nota_edita(uuid, text, numeric) to authenticated;

-- Las notas de `p_media` que puedes leer, con su autor y sus respuestas, y
-- cuántas hay más adelante (de quien te deja leerle) por episodio, sin el texto.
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
    select a.id, a.autor, a.episodio, a.texto, a.responde_a, a.creado, a.nota, a.editado from abiertas a
    union all
    select r.id, r.autor, r.episodio, r.texto, r.responde_a, r.creado, r.nota, r.editado
      from public.notas_ep r join abiertas a on r.responde_a = a.id
     where r.autor = auth.uid() or (r.autor in (select id from vis) and not public.kiroku_solo_yo(r.autor, r.media_id))
  )
  select jsonb_build_object(
    'puntua', true,   -- la web enseña la puntuación y «Editar»
    'notas', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'episodio', t.episodio, 'texto', t.texto, 'responde_a', t.responde_a,
        'creado', t.creado, 'nota', t.nota, 'editado', t.editado, 'mia', t.autor = auth.uid(),
        'autor', jsonb_build_object('id', p.id, 'alias', p.alias, 'nombre', p.nombre, 'avatar_url', p.avatar_url))
        order by t.episodio, t.creado)
      from todas t join public.perfiles p on p.id = t.autor), '[]'::jsonb),
    'bloqueadas', coalesce((select jsonb_agg(jsonb_build_object('episodio', b.episodio, 'n', b.n) order by b.episodio)
      from (select episodio, count(*) as n from raices where autor <> auth.uid() and not llego group by episodio) b), '[]'::jsonb))
  where auth.uid() is not null;
$$;
revoke all on function public.kiroku_notas(integer) from public, anon;
grant execute on function public.kiroku_notas(integer) to authenticated;

-- Borrar una nota (y sus respuestas): la tuya, o cualquiera si eres admin
create or replace function public.kiroku_nota_borra(p_id uuid)
returns text
language plpgsql security definer set search_path = public
as $$
declare yo uuid := auth.uid();
begin
  if yo is null then raise exception 'kiroku_nota_sesion: hace falta un perfil'; end if;
  delete from public.notas_ep n where n.id = p_id
     and (n.autor = yo or exists (select 1 from public.admins a where a.usuario = yo));
  if not found then raise exception 'kiroku_nota_falta: esa nota ya no está'; end if;
  return 'borrada';
end $$;
revoke all on function public.kiroku_nota_borra(uuid) from public, anon;
grant execute on function public.kiroku_nota_borra(uuid) to authenticated;

-- ── Reacciones y bloquear (2026-12-24-reacciones-bloqueos.sql) ──────────────
-- La tabla de bloqueos y las reglas que la miran (kiroku_visibles,
-- kiroku_puede_ver, kiroku_acepta_recos, kiroku_ve_fotos, kiroku_zona_lee,
-- kiroku_pide_amistad y la de perfiles) están en su sitio, arriba.
create table if not exists public.reacciones (
  entrada  uuid not null references public.entradas (id) on delete cascade,
  usuario  uuid not null references public.perfiles (id) on delete cascade,
  dueno    uuid not null references public.perfiles (id) on delete cascade,
  emoji    text not null check (emoji in ('fuego', 'llora', 'risa', 'susto', 'amor')),
  creado   timestamptz not null default now(),
  primary key (entrada, usuario),
  check (usuario <> dueno)
);
create index if not exists reacciones_dueno_idx on public.reacciones (dueno, creado desc);
create index if not exists reacciones_usuario_idx on public.reacciones (usuario);
alter table public.reacciones enable row level security;
revoke all on public.reacciones from anon, authenticated;

-- Si deja de estar terminado (o el título cambia), sus reacciones se van
create or replace function public.kiroku_reacciones_limpia()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if (old.estado in ('visto', 'revisto') and new.estado not in ('visto', 'revisto')) or new.media_id is distinct from old.media_id then
    delete from public.reacciones where entrada = new.id;
  end if;
  return null;
end $$;
revoke all on function public.kiroku_reacciones_limpia() from public, anon, authenticated;
drop trigger if exists entradas_reacciones on public.entradas;
create trigger entradas_reacciones after update on public.entradas
  for each row execute function public.kiroku_reacciones_limpia();

-- Reaccionar (p_emoji null = quitar la tuya). Devuelve 'puesta' o 'quitada'.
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

-- Las de unas entradas (como mucho 200) que puedes ver: cuántas de cada una y la
-- tuya; en las tuyas, además, quién. Sin las de quien tiene un bloqueo contigo.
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

-- Para el aviso: lo tuyo que ha recibido reacciones después de `p_desde`
-- (como mucho 30 días atrás), con cuántas y de quién, lo más reciente primero
create or replace function public.kiroku_reacciones_nuevas(p_desde timestamptz)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select coalesce(jsonb_agg(t order by t->>'ultima' desc), '[]'::jsonb) from (
    select jsonb_build_object('entrada', r.entrada, 'titulo', min(x.titulo), 'n', count(*), 'ultima', max(r.creado),
             'emojis', jsonb_agg(distinct r.emoji),
             'nombres', (array_agg(p.nombre order by r.creado desc))[1:3]) as t
      from public.reacciones r
      join public.entradas x on x.id = r.entrada
      join public.perfiles p on p.id = r.usuario
     where r.dueno = auth.uid() and r.creado > greatest(p_desde, now() - interval '30 days')
       and not public.kiroku_bloqueo(r.usuario, auth.uid())
     group by r.entrada) s;
$$;
revoke all on function public.kiroku_reacciones_nuevas(timestamptz) from public, anon;
grant execute on function public.kiroku_reacciones_nuevas(timestamptz) to authenticated;

-- ── Bloquear y desbloquear ─────────────────────────────────────────────────
create or replace function public.kiroku_bloquea(p_usuario uuid)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  yo uuid := auth.uid();
begin
  if yo is null or not exists (select 1 from public.perfiles where id = yo) then raise exception 'kiroku_bloqueo_sesion: hace falta un perfil'; end if;
  if p_usuario is null or p_usuario = yo or not exists (select 1 from public.perfiles where id = p_usuario) then
    raise exception 'kiroku_bloqueo_quien: ese operador no existe';
  end if;
  if exists (select 1 from public.admins where usuario = p_usuario) then raise exception 'kiroku_bloqueo_admin: al admin no se le puede bloquear'; end if;
  if exists (select 1 from public.bloqueos where quien = yo and a_quien = p_usuario) then return 'bloqueado'; end if;
  perform pg_advisory_xact_lock(hashtextextended('kiroku_bloqueo:' || yo::text, 0));
  if (select count(*) from public.bloqueos where quien = yo) >= 500 then raise exception 'kiroku_bloqueo_tope: como mucho 500'; end if;
  insert into public.bloqueos (quien, a_quien) values (yo, p_usuario) on conflict do nothing;
  -- Lo que había entre los dos
  delete from public.amistades where (de = yo and para = p_usuario) or (de = p_usuario and para = yo);
  delete from public.recomendaciones where (de = yo and para = p_usuario) or (de = p_usuario and para = yo);
  delete from public.intercambios where hecho is null and ((de = yo and para = p_usuario) or (de = p_usuario and para = yo));
  delete from public.permisos where (dueno = yo and invitado = p_usuario) or (dueno = p_usuario and invitado = yo);
  delete from public.permisos_reco where (dueno = yo and autorizado = p_usuario) or (dueno = p_usuario and autorizado = yo);
  delete from public.adulto_permisos where (dueno = yo and invitado = p_usuario) or (dueno = p_usuario and invitado = yo);
  delete from public.megusta where (usuario = yo and dueno = p_usuario) or (usuario = p_usuario and dueno = yo);
  delete from public.reacciones where (usuario = yo and dueno = p_usuario) or (usuario = p_usuario and dueno = yo);
  delete from public.mensajes where (de = yo and para = p_usuario) or (de = p_usuario and para = yo);
  return 'bloqueado';
end $$;
revoke all on function public.kiroku_bloquea(uuid) from public, anon;
grant execute on function public.kiroku_bloquea(uuid) to authenticated;

create or replace function public.kiroku_desbloquea(p_usuario uuid)
returns text
language sql security definer set search_path = public
as $$
  delete from public.bloqueos where quien = auth.uid() and a_quien = p_usuario;
  select 'desbloqueado';
$$;
revoke all on function public.kiroku_desbloquea(uuid) from public, anon;
grant execute on function public.kiroku_desbloquea(uuid) to authenticated;

-- A quién has bloqueado tú (para deshacerlo en Privacidad). Quién te ha
-- bloqueado a ti no se dice.
create or replace function public.kiroku_bloqueados()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'alias', p.alias, 'nombre', p.nombre, 'avatar_url', p.avatar_url, 'creado', b.creado)
           order by b.creado desc), '[]'::jsonb)
    from public.bloqueos b join public.perfiles p on p.id = b.a_quien
   where b.quien = auth.uid();
$$;
revoke all on function public.kiroku_bloqueados() from public, anon;
grant execute on function public.kiroku_bloqueados() to authenticated;


-- ── Preferencias (1.0, H: géneros que no quiero ver) ─────────────────────────
-- Una fila por cuenta con lo que solo afecta a cómo ves KIROKU tú, para que valga
-- en todos tus dispositivos. Hoy: los géneros que no quieres ver en Explorar,
-- «Esta temporada» y la mezcla (no en el Gacha, ni en tu archivo). Solo la lee y
-- la escribe su dueño: nadie más sabe qué has escondido.
create table if not exists public.preferencias (
  usuario        uuid primary key default auth.uid() references public.perfiles (id) on delete cascade,
  generos_fuera  text[] not null default '{}'
                 check (cardinality(generos_fuera) <= 30 and char_length(array_to_string(generos_fuera, ',')) <= 600),
  actualizado    timestamptz not null default now()
);
alter table public.preferencias enable row level security;
revoke all on public.preferencias from anon, authenticated;
grant select, insert, update on public.preferencias to authenticated;
drop policy if exists "preferencias: las mías" on public.preferencias;
create policy "preferencias: las mías" on public.preferencias for all to authenticated
  using (usuario = (select auth.uid()))
  with check (usuario = (select auth.uid()));

-- ── Calendario en el móvil (1.0, E) ─────────────────────────────────────────
-- Un enlace secreto (/api/cal/<token>.ics) para suscribirse desde Google Calendar
-- o el iPhone: los próximos episodios de lo que tienes en Viendo. Se guarda solo la
-- huella del token (como con Ko-fi): el enlace se enseña una vez, al crearlo.
-- Cambiarlo invalida el de antes; quitarlo, también. Lo lee el Worker con la clave
-- pública (kiroku_ics), que solo da id y título de lo que está en Viendo.
create table if not exists public.calendarios (
  usuario   uuid primary key references public.perfiles (id) on delete cascade,
  token_sha text not null unique check (token_sha ~ '^[0-9a-f]{64}$'),
  creado    timestamptz not null default now(),
  usado     timestamptz
);
alter table public.calendarios enable row level security;
revoke all on public.calendarios from public, anon, authenticated;

-- Crear (o cambiar) tu enlace: devuelve el token, que no se guarda
create or replace function public.kiroku_cal_crea()
returns text
language plpgsql security definer set search_path = public
as $$
declare t text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
begin
  if auth.uid() is null or not exists (select 1 from public.perfiles where id = auth.uid()) then
    raise exception 'kiroku_cal: hace falta un perfil' using errcode = '42501';
  end if;
  insert into public.calendarios (usuario, token_sha) values (auth.uid(), encode(sha256(convert_to(t, 'UTF8')), 'hex'))
  on conflict (usuario) do update set token_sha = excluded.token_sha, creado = now(), usado = null;
  return t;
end $$;
revoke all on function public.kiroku_cal_crea() from public, anon;
grant execute on function public.kiroku_cal_crea() to authenticated;

create or replace function public.kiroku_cal_quita()
returns void
language sql security definer set search_path = public
as $$ delete from public.calendarios where usuario = auth.uid() $$;
revoke all on function public.kiroku_cal_quita() from public, anon;
grant execute on function public.kiroku_cal_quita() to authenticated;

-- Si tienes enlace: cuándo lo creaste y cuándo lo pidió tu calendario por última vez
create or replace function public.kiroku_cal_estado()
returns table (creado timestamptz, usado timestamptz)
language sql stable security definer set search_path = public
as $$ select c.creado, c.usado from public.calendarios c where c.usuario = auth.uid() $$;
revoke all on function public.kiroku_cal_estado() from public, anon;
grant execute on function public.kiroku_cal_estado() to authenticated;

-- La del Worker: con el token, lo que tiene en Viendo (anime y pelis, con id de
-- AniList; 100 como mucho). Token malo: error «kiroku_ics: token».
create or replace function public.kiroku_ics(p_token text)
returns table (media_id integer, titulo text)
language plpgsql security definer set search_path = public
as $$
declare v uuid;
begin
  select c.usuario into v from public.calendarios c
   where c.token_sha = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex');
  if v is null then raise exception 'kiroku_ics: token'; end if;
  -- (una escritura por hora como mucho)
  update public.calendarios c set usado = now() where c.usuario = v and (c.usado is null or c.usado < now() - interval '1 hour');
  return query
    select e.media_id, e.titulo from public.entradas e
     where e.usuario = v and e.estado = 'viendo' and e.media_id is not null and e.tipo <> 'manga'
     order by e.editado desc nulls last limit 100;
end $$;
revoke all on function public.kiroku_ics(text) from public;
grant execute on function public.kiroku_ics(text) to anon, authenticated;

-- ── Anime de la temporada (1.0, AB) ─────────────────────────────────────────
-- En las dos últimas semanas de cada temporada de AniList (invierno = enero a marzo,
-- primavera = abril a junio, verano = julio a septiembre, otoño = octubre a
-- diciembre; en hora de Madrid) cada uno vota UN título de esa temporada que tenga
-- en Visto, Revisto o Viendo. Se puede cambiar mientras está abierta; el primer voto
-- da un ticket. Al cerrarse, con 3 votos o más (Eric, 20-12), hay ganador y podio.
-- Nadie ve quién votó qué: solo el recuento, y solo cuando ya ha cerrado. Votan las
-- cuentas que ya existían al abrirse (para que no se creen cuentas para votar).
create or replace function public.kiroku_temporada_de(d date)
returns text
language sql immutable
as $$ select (array['WINTER', 'SPRING', 'SUMMER', 'FALL'])[(extract(month from d)::integer - 1) / 3 + 1] || '-' || extract(year from d)::integer $$;
revoke all on function public.kiroku_temporada_de(date) from public, anon, authenticated;

-- Último día de la temporada ('FALL-2026' → 2026-12-31); null si no es una temporada
create or replace function public.kiroku_temporada_fin(t text)
returns date
language sql immutable
as $$
  select case when t ~ '^(WINTER|SPRING|SUMMER|FALL)-[0-9]{4}$' then
    (make_date(split_part(t, '-', 2)::integer, array_position(array['WINTER', 'SPRING', 'SUMMER', 'FALL'], split_part(t, '-', 1)) * 3, 1)
      + interval '1 month' - interval '1 day')::date end
$$;
revoke all on function public.kiroku_temporada_fin(text) from public, anon, authenticated;

create table if not exists public.votos_temporada (
  temporada text not null check (temporada ~ '^(WINTER|SPRING|SUMMER|FALL)-[0-9]{4}$'),
  usuario   uuid not null references public.perfiles (id) on delete cascade,
  media_id  integer not null check (media_id > 0),
  -- Título y portada de AniList al votar (para enseñar el podio sin pedirlos)
  ficha     jsonb not null default '{}' check (jsonb_typeof(ficha) = 'object' and pg_column_size(ficha) <= 2000),
  creado    timestamptz not null default now(),
  editado   timestamptz not null default now(),
  primary key (temporada, usuario)
);
create index if not exists votos_temporada_media on public.votos_temporada (temporada, media_id);
alter table public.votos_temporada enable row level security;
revoke all on public.votos_temporada from public, anon, authenticated;

-- Votar (o cambiar el voto). Devuelve { temporada, media_id, ticket }.
create or replace function public.kiroku_vota(p_temporada text, p_media integer)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  yo    uuid := auth.uid();
  hoy   date := public.kiroku_dia_madrid();
  fin   date := public.kiroku_temporada_fin(p_temporada);
  e     public.entradas;
  nuevo boolean;
begin
  if yo is null or not exists (select 1 from public.perfiles where id = yo) then raise exception 'kiroku_vota: hace falta un perfil' using errcode = '42501'; end if;
  if public.kiroku_baneado(yo) then raise exception 'kiroku_vota_baneado: estás baneado'; end if;
  if fin is null or hoy < fin - 13 or hoy > fin then raise exception 'kiroku_vota_cerrada: esa votación no está abierta'; end if;
  if (select (creado at time zone 'Europe/Madrid')::date from public.perfiles where id = yo) >= fin - 13 then
    raise exception 'kiroku_vota_nueva: tu cuenta es de después de abrirse la votación';
  end if;
  select * into e from public.entradas
   where usuario = yo and media_id = p_media and estado in ('visto', 'revisto', 'viendo') and tipo <> 'manga'
     and media->>'season' = split_part(p_temporada, '-', 1) and media->>'seasonYear' = split_part(p_temporada, '-', 2)
   limit 1;
  if not found then raise exception 'kiroku_vota_titulo: ese título no es de esta temporada o no lo tienes en Visto o Viendo'; end if;
  perform pg_advisory_xact_lock(hashtextextended('kiroku_gacha:' || yo::text, 0));
  nuevo := not exists (select 1 from public.votos_temporada where temporada = p_temporada and usuario = yo);
  insert into public.votos_temporada (temporada, usuario, media_id, ficha)
  values (p_temporada, yo, p_media, jsonb_strip_nulls(jsonb_build_object('title', e.media->'title', 'coverImage', e.media->'coverImage', 'format', e.media->'format')))
  on conflict (temporada, usuario) do update set media_id = excluded.media_id, ficha = excluded.ficha, editado = now();
  if nuevo then
    insert into public.gacha (usuario) values (yo) on conflict (usuario) do nothing;
    update public.gacha set extra_tickets = extra_tickets + 1, editado = now() where usuario = yo;
  end if;
  return jsonb_build_object('temporada', p_temporada, 'media_id', p_media, 'ticket', nuevo);
end;
$$;
revoke all on function public.kiroku_vota(text, integer) from public, anon;
grant execute on function public.kiroku_vota(text, integer) to authenticated;

-- Una votación: { temporada, abre, cierra, estado (proxima | abierta | cerrada),
-- total, minimo, mio (tu voto), puedes (tu cuenta vota), podio }. El podio (los tres
-- primeros, con empates) solo cuando ha cerrado y con `minimo` votos o más. Sin
-- `p_temporada`, la de ahora.
create or replace function public.kiroku_votacion(p_temporada text default null)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  yo    uuid := auth.uid();
  hoy   date := public.kiroku_dia_madrid();
  t     text := coalesce(p_temporada, public.kiroku_temporada_de(public.kiroku_dia_madrid()));
  fin   date := public.kiroku_temporada_fin(t);
  est   text;
  n     integer;
  minimo constant integer := 3;
begin
  if yo is null or not exists (select 1 from public.perfiles where id = yo) then raise exception 'kiroku_votacion: hace falta un perfil' using errcode = '42501'; end if;
  if fin is null then raise exception 'kiroku_votacion: esa temporada no existe'; end if;
  est := case when hoy > fin then 'cerrada' when hoy >= fin - 13 then 'abierta' else 'proxima' end;
  select count(*) into n from public.votos_temporada where temporada = t;
  return jsonb_build_object(
    'temporada', t, 'abre', fin - 13, 'cierra', fin, 'estado', est, 'total', n, 'minimo', minimo,
    'mio', (select media_id from public.votos_temporada where temporada = t and usuario = yo),
    'puedes', not public.kiroku_baneado(yo) and (select (creado at time zone 'Europe/Madrid')::date from public.perfiles where id = yo) < fin - 13,
    'podio', case when est = 'cerrada' and n >= minimo then coalesce((
      select jsonb_agg(jsonb_build_object('media_id', media_id, 'votos', votos, 'puesto', puesto, 'ficha', ficha) order by puesto, media_id)
        from (select media_id, count(*) as votos, rank() over (order by count(*) desc) as puesto,
                     (array_agg(ficha order by editado desc))[1] as ficha
                from public.votos_temporada where temporada = t group by media_id) x
       where puesto <= 3), '[]'::jsonb) end);
end;
$$;
revoke all on function public.kiroku_votacion(text) from public, anon;
grant execute on function public.kiroku_votacion(text) to authenticated;

-- Las ganadoras de antes (las cerradas con ganador), de la última hacia atrás: 12 como mucho
create or replace function public.kiroku_votaciones()
returns table (temporada text, total integer, media_id integer, votos integer, ficha jsonb)
language sql stable security definer set search_path = public
as $$
  with t as (
    select v.temporada, count(*)::integer as total from public.votos_temporada v
     where public.kiroku_temporada_fin(v.temporada) < public.kiroku_dia_madrid()
     group by v.temporada having count(*) >= 3
  ), g as (
    select v.temporada, v.media_id, count(*)::integer as votos, (array_agg(v.ficha order by v.editado desc))[1] as ficha,
           rank() over (partition by v.temporada order by count(*) desc) as puesto
      from public.votos_temporada v join t using (temporada) group by v.temporada, v.media_id
  )
  select g.temporada, t.total, g.media_id, g.votos, g.ficha from g join t using (temporada)
   where auth.uid() is not null and g.puesto = 1
   order by public.kiroku_temporada_fin(g.temporada) desc, g.media_id
   limit 12;
$$;
revoke all on function public.kiroku_votaciones() from public, anon;
grant execute on function public.kiroku_votaciones() to authenticated;

-- ── Aniversario de la cuenta (1.0, AC) ──────────────────────────────────────
-- El día que tu cuenta cumple 1, 2, 3… años (por perfiles.creado, en hora de
-- Madrid), al entrar: 5 tickets, una vez por año, durante los 30 días siguientes.
-- La insignia de los años la pinta la web con la fecha de alta.
create table if not exists public.aniversarios (
  usuario uuid not null references public.perfiles (id) on delete cascade,
  anios   integer not null check (anios between 1 and 200),
  cuando  timestamptz not null default now(),
  primary key (usuario, anios)
);
alter table public.aniversarios enable row level security;
revoke all on public.aniversarios from public, anon, authenticated;

-- Devuelve { anios, nuevo, tickets }: `nuevo` si acaba de cobrar el de este año
create or replace function public.kiroku_aniversario()
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  yo    uuid := auth.uid();
  hoy   date := public.kiroku_dia_madrid();
  alta  date;
  n     integer;
  t     constant integer := 5;
begin
  select (creado at time zone 'Europe/Madrid')::date into alta from public.perfiles where id = yo;
  if yo is null or alta is null then raise exception 'kiroku_aniversario: hace falta un perfil' using errcode = '42501'; end if;
  n := extract(year from age(hoy, alta))::integer;
  if n < 1 or hoy > (alta + make_interval(years => n))::date + 30 then
    return jsonb_build_object('anios', greatest(n, 0), 'nuevo', false, 'tickets', 0);
  end if;
  perform pg_advisory_xact_lock(hashtextextended('kiroku_gacha:' || yo::text, 0));
  insert into public.aniversarios (usuario, anios) values (yo, n) on conflict do nothing;
  if not found then return jsonb_build_object('anios', n, 'nuevo', false, 'tickets', 0); end if;
  insert into public.gacha (usuario) values (yo) on conflict (usuario) do nothing;
  update public.gacha set extra_tickets = extra_tickets + t, editado = now() where usuario = yo;
  return jsonb_build_object('anios', n, 'nuevo', true, 'tickets', t);
end;
$$;
revoke all on function public.kiroku_aniversario() from public, anon;
grant execute on function public.kiroku_aniversario() to authenticated;

-- ── Mensajes entre amigos (2026-12-30-mensajes.sql) ────────────────────────

create table if not exists public.mensajes (
  id      uuid primary key default gen_random_uuid(),
  de      uuid not null references public.perfiles (id) on delete cascade,
  para    uuid not null references public.perfiles (id) on delete cascade,
  texto   text not null check (char_length(btrim(texto)) between 1 and 1000),
  creado  timestamptz not null default now(),
  leido   timestamptz,
  check (de <> para)
);
create index if not exists mensajes_pareja_idx on public.mensajes (least(de, para), greatest(de, para), creado desc);
create index if not exists mensajes_de_idx on public.mensajes (de, creado desc);
create index if not exists mensajes_sin_leer_idx on public.mensajes (para) where leido is null;
alter table public.mensajes enable row level security;
revoke all on public.mensajes from anon, authenticated;
-- 2027-01-03: el intercambio al que contesta (copia de las dos cartas)
alter table public.mensajes add column if not exists cambio jsonb;

-- Mensajes reportados (un reporte por persona y mensaje; la copia del texto se
-- queda aunque se borre el mensaje)
create table if not exists public.reportes_msj (
  id       uuid primary key default gen_random_uuid(),
  mensaje  uuid references public.mensajes (id) on delete set null,
  autor    uuid not null references public.perfiles (id) on delete cascade,
  reporta  uuid not null references public.perfiles (id) on delete cascade,
  texto    text not null check (char_length(texto) <= 1000),
  creado   timestamptz not null default now(),
  unique (mensaje, reporta)
);
create index if not exists reportes_msj_reporta_idx on public.reportes_msj (reporta);
alter table public.reportes_msj enable row level security;
revoke all on public.reportes_msj from anon, authenticated;

-- Lo justo de un perfil para pintarlo
create or replace function public.kiroku_perfil_corto(p uuid)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object('id', x.id, 'alias', x.alias, 'nombre', x.nombre, 'avatar_url', x.avatar_url)
    from public.perfiles x where x.id = p;
$$;
revoke all on function public.kiroku_perfil_corto(uuid) from public, anon, authenticated;

-- ¿Puede `a` escribir a `b` ahora mismo? null si sí; si no, el motivo
create or replace function public.kiroku_chat_motivo(a uuid, b uuid)
returns text
language sql stable security definer set search_path = public
as $$
  select case
    when public.kiroku_bloqueo(a, b) then 'bloqueo'
    when not public.kiroku_son_amigos(a, b) then 'amigos'
    when public.kiroku_baneado(a) then 'baneado'
    when public.kiroku_baneado(b) then 'otro_baneado'
  end;
$$;
revoke all on function public.kiroku_chat_motivo(uuid, uuid) from public, anon, authenticated;

-- Escribir a `p_para`
drop function if exists public.kiroku_escribe(uuid, text);
create or replace function public.kiroku_escribe(p_para uuid, p_texto text, p_cambio uuid default null)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  yo  uuid := auth.uid();
  t   text := btrim(coalesce(p_texto, ''));
  m   public.mensajes;
  mot text;
  tr  jsonb;
begin
  if yo is null or not exists (select 1 from public.perfiles where id = yo) then raise exception 'kiroku_chat_sesion: hace falta un perfil'; end if;
  if p_para is null or p_para = yo or not exists (select 1 from public.perfiles where id = p_para) then
    raise exception 'kiroku_chat_quien: ese operador no existe';
  end if;
  mot := public.kiroku_chat_motivo(yo, p_para);
  if mot = 'bloqueo' then raise exception 'kiroku_chat_quien: ese operador no existe'; end if;
  if mot = 'amigos' then raise exception 'kiroku_chat_amigos: solo se escribe a los amigos'; end if;
  if mot = 'baneado' then raise exception 'kiroku_baneado: estás baneado'; end if;
  if mot = 'otro_baneado' then raise exception 'kiroku_chat_baneado: ahora no puede recibir mensajes'; end if;
  if char_length(t) not between 1 and 1000 then raise exception 'kiroku_chat_texto: de 1 a 1000 caracteres'; end if;
  perform pg_advisory_xact_lock(hashtextextended('kiroku_chat:' || yo::text, 0));
  if (select count(*) from public.mensajes where de = yo and creado > now() - interval '1 minute') >= 20 then
    raise exception 'kiroku_chat_prisa: espera un momento antes de seguir';
  end if;
  if (select count(*) from public.mensajes where de = yo and creado > now() - interval '1 day') >= 300 then
    raise exception 'kiroku_chat_tope: 300 mensajes al día como mucho';
  end if;
  -- Contestar a un intercambio: se guarda una copia de lo justo para pintarlo
  if p_cambio is not null then
    select jsonb_build_object('id', i.id, 'de', i.de, 'rareza', i.rareza,
             'da', jsonb_build_object('id', i.da, 'title', i.da_media -> 'title', 'coverImage', i.da_media -> 'coverImage'),
             'pide', jsonb_build_object('id', i.pide, 'title', i.pide_media -> 'title', 'coverImage', i.pide_media -> 'coverImage'))
      into tr from public.intercambios i
     where i.id = p_cambio and ((i.de = yo and i.para = p_para) or (i.de = p_para and i.para = yo));
    if tr is null then raise exception 'kiroku_chat_cambio: ese intercambio ya no está'; end if;
  end if;
  insert into public.mensajes (de, para, texto, cambio) values (yo, p_para, t, tr) returning * into m;
  return jsonb_build_object('id', m.id, 'de_mi', true, 'texto', m.texto, 'creado', m.creado, 'leido', m.leido, 'cambio', m.cambio - 'de', 'cambio_mio', (m.cambio ->> 'de')::uuid = yo);
end $$;
revoke all on function public.kiroku_escribe(uuid, text, uuid) from public, anon;
grant execute on function public.kiroku_escribe(uuid, text, uuid) to authenticated;

-- Tus conversaciones, la más reciente primero (100 como mucho)
create or replace function public.kiroku_conversaciones()
returns jsonb
language sql stable security definer set search_path = public
as $$
  with mias as (
    select case when m.de = auth.uid() then m.para else m.de end as otro, m.*
      from public.mensajes m
     where m.de = auth.uid() or m.para = auth.uid()
  ), por as (
    select distinct on (otro) otro, texto, de = auth.uid() as de_mi, creado
      from mias order by otro, creado desc
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'otro', public.kiroku_perfil_corto(p.otro),
           'ultimo', jsonb_build_object('texto', left(p.texto, 140), 'de_mi', p.de_mi, 'creado', p.creado),
           'sin_leer', (select count(*) from mias s where s.otro = p.otro and s.para = auth.uid() and s.leido is null),
           'puedes', public.kiroku_chat_motivo(auth.uid(), p.otro) is null)
         order by p.creado desc), '[]'::jsonb)
    from (select * from por where not public.kiroku_bloqueo(auth.uid(), otro) order by creado desc limit 100) p;
$$;
revoke all on function public.kiroku_conversaciones() from public, anon;
grant execute on function public.kiroku_conversaciones() to authenticated;

-- Una conversación: los 50 mensajes anteriores a `p_antes` (o los últimos), del
-- más viejo al más nuevo. Marca como leídos los que te ha mandado el otro.
create or replace function public.kiroku_mensajes(p_con uuid, p_antes timestamptz default null)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  yo uuid := auth.uid();
  l  jsonb;
  n  integer;
begin
  if yo is null or not exists (select 1 from public.perfiles where id = yo) then raise exception 'kiroku_chat_sesion: hace falta un perfil'; end if;
  if p_con is null or p_con = yo or not exists (select 1 from public.perfiles where id = p_con) or public.kiroku_bloqueo(yo, p_con) then
    raise exception 'kiroku_chat_quien: ese operador no existe';
  end if;
  if p_antes is null then
    update public.mensajes set leido = now() where de = p_con and para = yo and leido is null;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'de_mi', x.de = yo, 'texto', x.texto, 'creado', x.creado, 'leido', x.leido,
           'cambio', x.cambio - 'de', 'cambio_mio', (x.cambio ->> 'de')::uuid = yo) order by x.creado), '[]'::jsonb),
         count(*)
    into l, n
    from (select * from public.mensajes m
           where ((m.de = yo and m.para = p_con) or (m.de = p_con and m.para = yo))
             and (p_antes is null or m.creado < p_antes)
           order by m.creado desc limit 50) x;
  return jsonb_build_object('otro', public.kiroku_perfil_corto(p_con),
                            'puedes', public.kiroku_chat_motivo(yo, p_con) is null,
                            'motivo', public.kiroku_chat_motivo(yo, p_con),
                            'mensajes', l, 'mas', n = 50);
end $$;
revoke all on function public.kiroku_mensajes(uuid, timestamptz) from public, anon;
grant execute on function public.kiroku_mensajes(uuid, timestamptz) to authenticated;

-- Cuántos mensajes tienes sin leer (para el número del buzón)
create or replace function public.kiroku_sin_leer()
returns integer
language sql stable security definer set search_path = public
as $$
  select count(*)::integer from public.mensajes m
   where m.para = auth.uid() and m.leido is null and not public.kiroku_bloqueo(auth.uid(), m.de);
$$;
revoke all on function public.kiroku_sin_leer() from public, anon;
grant execute on function public.kiroku_sin_leer() to authenticated;

-- Borrar un mensaje tuyo (desaparece para los dos)
create or replace function public.kiroku_mensaje_borra(p_id uuid)
returns text
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'kiroku_chat_sesion: hace falta un perfil'; end if;
  delete from public.mensajes where id = p_id and de = auth.uid();
  if not found then raise exception 'kiroku_chat_falta: ese mensaje ya no está'; end if;
  return 'borrado';
end $$;
revoke all on function public.kiroku_mensaje_borra(uuid) from public, anon;
grant execute on function public.kiroku_mensaje_borra(uuid) to authenticated;

-- Reportar al admin un mensaje que te han mandado (30 sin resolver como mucho)
create or replace function public.kiroku_reporta_mensaje(p_id uuid)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  yo uuid := auth.uid();
  m  public.mensajes;
begin
  if yo is null or not exists (select 1 from public.perfiles where id = yo) then raise exception 'kiroku_reporte_sesion: hace falta un perfil'; end if;
  select * into m from public.mensajes where id = p_id and para = yo;
  if not found then raise exception 'kiroku_chat_falta: ese mensaje ya no está'; end if;
  perform pg_advisory_xact_lock(hashtextextended('kiroku_reporte:' || yo::text, 0));
  if exists (select 1 from public.reportes_msj where mensaje = p_id and reporta = yo) then return 'ya'; end if;
  if (select count(*) from public.reportes_msj where reporta = yo) >= 30 then
    raise exception 'kiroku_reporte_tope: 30 reportes sin resolver';
  end if;
  insert into public.reportes_msj (mensaje, autor, reporta, texto) values (p_id, m.de, yo, m.texto);
  return 'hecho';
end $$;
revoke all on function public.kiroku_reporta_mensaje(uuid) from public, anon;
grant execute on function public.kiroku_reporta_mensaje(uuid) to authenticated;

-- Lo que ve el admin: los mensajes reportados (nada más del chat)
create or replace function public.kiroku_reportes_mensajes()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.kiroku_soy_admin() then raise exception 'kiroku_admin: solo el admin'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', r.id, 'texto', r.texto, 'existe', r.mensaje is not null, 'creado', r.creado,
      'autor', public.kiroku_perfil_corto(r.autor) || jsonb_build_object('baneado_hasta', a.baneado_hasta),
      'reporta', public.kiroku_perfil_corto(r.reporta)) order by r.creado)
    from public.reportes_msj r join public.perfiles a on a.id = r.autor), '[]'::jsonb);
end $$;
revoke all on function public.kiroku_reportes_mensajes() from public, anon;
grant execute on function public.kiroku_reportes_mensajes() to authenticated;

-- Qué hace el admin con un mensaje reportado: 'descarta', 'borra' (lo borra sin
-- avisar), 'avisa' (lo borra y avisa) o 'banea' (lo borra y banea p_dias días; 0
-- o null = para siempre). Se cierran los reportes de ese mensaje.
create or replace function public.kiroku_modera_mensaje(p_reporte uuid, p_accion text, p_texto text default null, p_dias integer default null)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  r     public.reportes_msj;
  hasta timestamptz;
begin
  if not public.kiroku_soy_admin() then raise exception 'kiroku_admin: solo el admin'; end if;
  if p_accion not in ('descarta', 'borra', 'avisa', 'banea') then raise exception 'kiroku_modera: acción desconocida'; end if;
  select * into r from public.reportes_msj where id = p_reporte;
  if not found then return 'hecho'; end if;
  if p_accion = 'descarta' then
    delete from public.reportes_msj where id = p_reporte or (r.mensaje is not null and mensaje = r.mensaje);
    return 'hecho';
  end if;
  if r.autor = auth.uid() and p_accion = 'banea' then raise exception 'kiroku_modera: no te puedes banear'; end if;
  if r.mensaje is not null then delete from public.mensajes where id = r.mensaje; end if;
  if p_accion = 'banea' then
    hasta := case when coalesce(p_dias, 0) <= 0 then 'infinity'::timestamptz else now() + make_interval(days => least(p_dias, 3650)) end;
    update public.perfiles set baneado_hasta = hasta where id = r.autor;
  end if;
  if p_accion in ('avisa', 'banea') then
    insert into public.avisos (para, tipo, texto, titulo, hasta)
    values (r.autor, case p_accion when 'avisa' then 'mensaje' else 'mensaje_baneo' end, left(coalesce(p_texto, ''), 600), '', hasta);
  end if;
  -- El reporte y los demás de ese mensaje (ya borrado: mensaje es null)
  delete from public.reportes_msj where id = p_reporte or (mensaje is null and autor = r.autor and texto = r.texto);
  return 'hecho';
end $$;
revoke all on function public.kiroku_modera_mensaje(uuid, text, text, integer) from public, anon;
grant execute on function public.kiroku_modera_mensaje(uuid, text, text, integer) to authenticated;

-- El número de Reportes del admin cuenta también los mensajes (va aquí, después
-- de la tabla: una función sql se comprueba al crearla)
create or replace function public.kiroku_reportes_abiertos()
returns integer
language sql stable security definer set search_path = public
as $$
  select case when public.kiroku_soy_admin()
    then (select count(distinct entrada)::integer from public.reportes) + (select count(*)::integer from public.reportes_msj)
    else 0 end;
$$;
revoke all on function public.kiroku_reportes_abiertos() from public, anon;
grant execute on function public.kiroku_reportes_abiertos() to authenticated;

-- ── Regalos: el de la beta y los que vengan (2026-12-31-obsequios.sql) ──────
-- Una fila por regalo y persona; `cobrado` vacío = por cobrar. El de la beta
-- (10 tickets) es para las cuentas creadas hasta el 21-12-2026, el día que
-- salió la 1.0 (hora de Madrid): lo apunta kiroku_obsequios al llamarla, así
-- que la migración no mete filas. Los tickets van a gacha.extra_tickets (con
-- los de votar y el aniversario, ya en el techo). La insignia «Fundador» sale
-- de la misma fecha de alta (perfiles.creado, que nadie puede cambiar).
create table if not exists public.obsequios (
  usuario uuid not null references public.perfiles (id) on delete cascade,
  motivo  text not null check (motivo ~ '^[a-z0-9-]{2,30}$'),
  tickets integer not null check (tickets between 0 and 100),
  creado  timestamptz not null default now(),
  cobrado timestamptz,
  primary key (usuario, motivo)
);
alter table public.obsequios enable row level security;
revoke all on public.obsequios from public, anon, authenticated;

create or replace function public.kiroku_obsequios()
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  yo     uuid := auth.uid();
  alta   timestamptz;
  corte  constant timestamptz := timestamptz '2026-12-22 00:00:00 Europe/Madrid';
  l      jsonb;
  total  integer;
begin
  select creado into alta from public.perfiles where id = yo;
  if yo is null or alta is null then raise exception 'kiroku_obsequios: hace falta un perfil' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('kiroku_gacha:' || yo::text, 0));
  if alta < corte then
    insert into public.obsequios (usuario, motivo, tickets) values (yo, 'beta', 10) on conflict do nothing;
  end if;
  with c as (
    update public.obsequios set cobrado = now() where usuario = yo and cobrado is null returning motivo, tickets
  )
  select coalesce(jsonb_agg(jsonb_build_object('motivo', motivo, 'tickets', tickets) order by motivo), '[]'::jsonb), coalesce(sum(tickets), 0)::integer
    into l, total from c;
  if total > 0 then
    insert into public.gacha (usuario) values (yo) on conflict (usuario) do nothing;
    update public.gacha set extra_tickets = least(100000, extra_tickets + total), editado = now() where usuario = yo;
  end if;
  return jsonb_build_object('nuevos', l, 'tickets', total, 'fundador', alta < corte);
end;
$$;
revoke all on function public.kiroku_obsequios() from public, anon;
grant execute on function public.kiroku_obsequios() to authenticated;
