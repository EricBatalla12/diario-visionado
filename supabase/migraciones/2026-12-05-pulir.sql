-- ============================================================================
-- KIROKU 記録 — pulir una carta pide 50 fragmentos (antes, 60)
--
-- Se pega entero en Supabase → SQL Editor → Run. Se puede ejecutar más de una
-- vez. Antes hay que haber ejecutado 2026-12-04-recuerdos.sql (si no, avisa y
-- no toca nada). No cambia ningún dato.
-- ============================================================================
begin;

do $$ begin
  if to_regprocedure('public.kiroku_pule(integer)') is null then
    raise exception 'Ejecuta antes supabase/migraciones/2026-12-04-recuerdos.sql';
  end if;
end $$;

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
revoke all on function public.kiroku_pule(integer) from public, anon;
grant execute on function public.kiroku_pule(integer) to authenticated;

commit;

-- Tiene que salir «true»
select prosrc like '%fragmentos >= 50%' as listo from pg_proc where proname = 'kiroku_pule';
