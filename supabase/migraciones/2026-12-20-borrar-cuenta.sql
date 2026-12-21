-- ── Borrar cuenta, también la de acceso (1.0, P) ─────────────────────────────
-- Hasta ahora «Borrar cuenta» borraba `perfiles` (y en cascada todo lo de
-- KIROKU), pero no la fila de auth.users: quedaban el identificador de Discord o
-- Google, su nombre, su foto y el correo. Con el RGPD, borrar es borrar.
-- kiroku_borra_cuenta() borra la fila de auth.users de quien la llama (solo la
-- suya); la cascada (perfiles → todo lo demás, y las identidades y sesiones de
-- Supabase Auth) hace el resto. Las fotos de Storage las borra antes la web.
-- La web, sin esta función, sigue como antes (borra el perfil).
--
-- Ejecutar en el SQL Editor ANTES de publicar la web. Tiene que dar `listo = true`.
begin;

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

select exists (select 1 from pg_proc where proname = 'kiroku_borra_cuenta') as listo;

commit;
