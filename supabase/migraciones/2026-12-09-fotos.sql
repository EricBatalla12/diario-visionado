-- ============================================================================
-- KIROKU 記録 — 0.9.3: fotos de eventos
--
-- Se pega entero en Supabase → SQL Editor → Run. Se puede ejecutar más de una
-- vez. Va después de 2026-12-06-cuentas.sql y 2026-12-08-perfil-gacha.sql.
-- La web de la 0.9.2 sigue funcionando con esto (solo añade cosas). Crea el
-- cajón «fotos» de Storage (privado) y sus reglas.
-- ============================================================================
begin;

-- ── Fotos de eventos (0.9.3, punto 29) ──────────────────────────────────────
-- Un álbum por persona, como mucho 3 fotos, cada una con su pie. Los ficheros
-- van en Storage (cajón privado «fotos», carpeta = el id de su dueño); aquí, la
-- fila de cada foto. Quién las ve lo dice perfiles.fotos_ve: 'todos' (cualquiera
-- con sesión), 'archivo' (quien puede ver tu archivo; lo de serie) o 'nadie'
-- (solo tú). Las fotos se reducen y se pasan a WebP o JPEG en el navegador.
alter table public.perfiles add column if not exists fotos_ve text not null default 'archivo';
do $$ begin
  alter table public.perfiles add constraint perfiles_fotos_ve_check check (fotos_ve in ('todos', 'archivo', 'nadie'));
exception when duplicate_object then null; end $$;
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

create or replace function public.kiroku_ve_fotos(dueno uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select auth.uid() is not null and dueno is not null and (dueno = auth.uid() or coalesce(
    (select case p.fotos_ve when 'todos' then true when 'archivo' then public.kiroku_puede_ver(dueno) else false end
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

commit;

-- Tiene que salir «true»
select to_regclass('public.fotos') is not null
   and exists (select 1 from information_schema.columns where table_name = 'perfiles' and column_name = 'fotos_ve')
   and exists (select 1 from storage.buckets where id = 'fotos' and not public)
   and (select count(*) = 3 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'kiroku fotos:%') as listo;
