-- ============================================================================
-- KIROKU 記録 — 0.9.8: funciones por usuario y zona +18
--
-- Se ejecuta ANTES de publicar la web que tiene la zona (sin ella, la web la
-- esconde) y se puede ejecutar más de una vez.
--
-- Qué hace: una tabla `funciones` que solo cambia el admin (kiroku_funcion) y
-- tres tablas de la zona +18, aparte de todo lo demás: adulto_entradas (el
-- archivo), adulto_permisos (a quién deja verla cada uno; por defecto, a nadie)
-- y adulto_ajustes (edad confirmada y velo de las portadas). Sin la función
-- «adulto» no se lee ni se escribe nada de la zona: lo impone la base de datos.
-- ============================================================================
begin;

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

commit;

-- Tiene que salir «true»
select (select count(*) from information_schema.tables where table_schema = 'public'
          and table_name in ('funciones', 'adulto_entradas', 'adulto_permisos', 'adulto_ajustes')) = 4
   and exists (select 1 from pg_proc where proname = 'kiroku_funcion')
   and exists (select 1 from pg_proc where proname = 'kiroku_zona_lee') as listo;
