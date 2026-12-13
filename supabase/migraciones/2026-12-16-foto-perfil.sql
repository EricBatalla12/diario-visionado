-- ============================================================================
-- KIROKU 記録 — La foto de perfil, aparte de la minifoto
--
-- Se ejecuta ANTES de publicar la web que la usa y se puede ejecutar más de
-- una vez. La web de antes sigue funcionando con ella puesta.
--
-- Qué hace (Eric, 13-12: «que la foto no dependa de la minifoto, que vaya
-- aparte porque se bugea bastante; que requiera la brillante»):
--   · Columna perfiles.foto: el personaje que llevas de foto. Como la
--     minifoto, solo de un título del que tienes la carta brillante, y solo
--     la cambia kiroku_foto (nadie la escribe a mano).
--   · Antes la foto de personaje tenía que ser la misma dirección que la
--     minifoto; al cambiar o quitar la minifoto, la base de datos dejaba la
--     foto en blanco sin que la web se enterase (de ahí el fallo). Ahora
--     cambiar la minifoto no toca la foto.
--   · A quien ya llevaba su minifoto de foto se le copia a perfiles.foto, así
--     que no pierde nada.
-- ============================================================================
begin;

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

commit;

-- Tiene que salir «true»
select exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'perfiles' and column_name = 'foto')
   and (select prosrc like '%new.foto%' from pg_proc where proname = 'kiroku_avatar')
   and exists (select 1 from pg_proc where proname = 'kiroku_foto') as listo;
