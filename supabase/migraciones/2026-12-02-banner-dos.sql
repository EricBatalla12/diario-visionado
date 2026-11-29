-- ============================================================================
-- KIROKU 記録 — el banner de un título como fondo pide 2 brillantes (antes, 3)
--
-- Se pega entero en Supabase → SQL Editor → Run. Se puede ejecutar más de una
-- vez. Antes hay que haber ejecutado 2026-12-01-banner.sql (si no, avisa y no
-- toca nada). Los demás fondos siguen pidiendo 3. No cambia ningún dato.
-- ============================================================================
begin;

do $$ begin
  if to_regprocedure('public.kiroku_cosmeticos(text, text, text, text)') is null then
    raise exception 'Ejecuta antes supabase/migraciones/2026-12-01-banner.sql';
  end if;
end $$;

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
  if p_fondo = 'banner' and n < 2 then raise exception 'kiroku_cosmetico: el banner pide 2 cartas brillantes'; end if;
  if p_fondo <> 'banner' and n < 3 then raise exception 'kiroku_cosmetico: el fondo pide 3 cartas brillantes'; end if;
  if t is not null and n < 5 then raise exception 'kiroku_cosmetico: el título propio pide 5 cartas brillantes'; end if;
  if p_fondo = 'banner' and b is null then raise exception 'kiroku_cosmetico: falta elegir el banner'; end if;
  update public.perfiles set marco = p_marco, fondo = p_fondo, titulo = t, banner = b where id = yo;
  if not found then raise exception 'kiroku_gacha_sesion: hace falta un perfil'; end if;
  return jsonb_build_object('marco', p_marco, 'fondo', p_fondo, 'titulo', t, 'banner', b);
end $$;
revoke all on function public.kiroku_cosmeticos(text, text, text, text) from public, anon;
grant execute on function public.kiroku_cosmeticos(text, text, text, text) to authenticated;

commit;

-- Tiene que salir «true»
select prosrc like '%el banner pide 2%' as listo from pg_proc where proname = 'kiroku_cosmeticos';
