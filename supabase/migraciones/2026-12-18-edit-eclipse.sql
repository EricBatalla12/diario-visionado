-- ============================================================================
-- KIROKU 記録 — El edit de la Eclipse
--
-- Se ejecuta ANTES de publicar la web que la usa y se puede ejecutar más de
-- una vez. La web de antes sigue funcionando con ella puesta.
--
-- Qué hace (Eric, 13-12: «que la Eclipse tenga una vitrina apartada y con un
-- botón de play se inicie un TikTok; yo tendría que tener un sitio donde
-- fácilmente pueda asignarlos a usuarios»):
--   · Tabla `edits`: el vídeo de cada uno (TikTok o YouTube; solo la red y el
--     id del vídeo, nunca un archivo ni una dirección entera). La leen todos
--     los que tienen sesión: sale en el perfil, como el escaparate.
--   · Solo la cambia el admin, con kiroku_edit (security definer, como
--     kiroku_funcion). Nadie la escribe a mano.
--   · kiroku_eclipses(): quién tiene una carta Eclipse, para la pestaña
--     Usuarios del admin (a los demás no les devuelve nada).
-- ============================================================================
begin;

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

commit;

-- Tiene que dar listo = true
select to_regclass('public.edits') is not null
   and to_regprocedure('public.kiroku_edit(uuid, text, text)') is not null
   and to_regprocedure('public.kiroku_eclipses()') is not null as listo;
