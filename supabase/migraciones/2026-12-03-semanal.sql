-- ============================================================================
-- KIROKU 記録 — tirada de la semana en el Gacha (una carta gratis, con diez
-- veces más suerte de brillante)
--
-- Se pega entero en Supabase → SQL Editor → Run. Se puede ejecutar más de una
-- vez. Antes hay que haber ejecutado 2026-11-30-fase2.sql (si no, avisa y no
-- toca nada). La web funciona antes y después de ejecutarla.
-- ============================================================================
begin;

do $$ begin
  if to_regprocedure('public.kiroku_semana_valida(integer)') is null or to_regprocedure('public.kiroku_techo_tickets(uuid)') is null then
    raise exception 'Ejecuta antes supabase/migraciones/2026-11-30-fase2.sql';
  end if;
end $$;

alter table public.gacha add column if not exists semanal integer;   -- última semana (contada como en las misiones) con la tirada semanal hecha

-- Cambia la de antes (la web que ya está abierta sigue pudiendo llamarla)
drop function if exists public.kiroku_invoca(text, jsonb, date);
create or replace function public.kiroku_invoca(p_pozo text, p_cartas jsonb, p_diaria date default null, p_semanal integer default null)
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
  gratis   boolean := p_diaria is not null or p_semanal is not null;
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
  if p_semanal is not null and (n <> 1 or p_diaria is not null) then raise exception 'kiroku_gacha_semanal: la tirada de la semana es de una carta'; end if;
  if p_semanal is not null and not public.kiroku_semana_valida(p_semanal) then raise exception 'kiroku_gacha_semanal: fecha fuera de plazo'; end if;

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
  elsif p_semanal is not null then
    if est.semanal is not null and est.semanal >= p_semanal then
      raise exception 'kiroku_gacha_semanal: la tirada de esta semana ya está hecha';
    end if;
    est.semanal := p_semanal;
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
    if not gratis then
      piedad := case when c->>'rareza' = 'ssr' then 0 else least(piedad + 1, 1000) end;
    end if;
    -- El brillo (1 de cada 200; 1 de cada 20 en la de la semana) lo sortea la
    -- base de datos: lo que diga el navegador no cuenta
    brilla := random() < case when p_semanal is null then 1.0 / 200 else 1.0 / 20 end;
    select * into fila from public.cartas where usuario = yo and media_id = (c->>'media_id')::integer;
    nueva := not found;
    if nueva then
      insert into public.cartas (usuario, media_id, pozo, rareza, media, numero, brillante)
      values (yo, (c->>'media_id')::integer, p_pozo, c->>'rareza', c->'media',
              coalesce((select max(numero) from public.cartas where usuario = yo and pozo = p_pozo), 0) + 1,
              brilla)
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
  if not gratis then
    if p_pozo = 'anime' then est.piedad_anime := piedad; else est.piedad_manga := piedad; end if;
  end if;

  update public.gacha set gastados = est.gastados, fragmentos = est.fragmentos, piedad_anime = est.piedad_anime,
         piedad_manga = est.piedad_manga, diaria = est.diaria, racha = est.racha, semanal = est.semanal, editado = now()
   where usuario = yo returning * into est;
  return jsonb_build_object('gacha', to_jsonb(est), 'cartas', salida);
end $$;
revoke all on function public.kiroku_invoca(text, jsonb, date, integer) from public, anon;
grant execute on function public.kiroku_invoca(text, jsonb, date, integer) to authenticated;

commit;

-- Para que la API vea el cambio al momento
notify pgrst, 'reload schema';

-- Tiene que salir «true»
select to_regprocedure('public.kiroku_invoca(text, jsonb, date, integer)') is not null as listo;
