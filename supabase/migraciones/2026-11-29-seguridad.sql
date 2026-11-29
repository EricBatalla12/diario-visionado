-- ============================================================================
-- KIROKU 記録 — Seguridad y rendimiento (29-11-2026)
--
-- Se pega en Supabase → SQL Editor → Run. Es idempotente y no borra ni cambia
-- ningún registro. La web publicada funciona igual antes y después.
--
-- · Permisos mínimos para las tablas y funciones; del perfil solo se puede
--   cambiar lo que la web cambia.
-- · Gacha: techo de tickets, el brillo lo sortea la base de datos y solo se
--   premian sets que existen.
-- · Avatares solo de Discord o Google.
-- · Con 5000 entradas ya se puede seguir editando.
-- · Las reglas de lectura se calculan una vez por consulta y no por fila.
-- ============================================================================

-- `editado` lo pone la base de datos, no el navegador (relojes desajustados).
-- Solo cuenta lo que cambia el operador: refrescar la ficha de AniList (`media`)
-- cada pocas horas no es actividad, y ponía todo el archivo como recién editado.
create or replace function public.kiroku_toca_editado()
returns trigger language plpgsql as $$
begin
  if (to_jsonb(new) - 'media' - 'editado') is distinct from (to_jsonb(old) - 'media' - 'editado') then
    new.editado := now();
  else
    new.editado := old.editado;
  end if;
  return new;
end $$;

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

-- De quién se puede leer: lo propio, lo público y lo privado que te dejan ver.
-- Es lo mismo que kiroku_puede_ver pero de una vez: la regla la calcula una
-- sola vez por consulta en lugar de una por fila.
create or replace function public.kiroku_visibles()
returns setof uuid
language sql stable security definer set search_path = public
as $$
  select id from public.perfiles p
   where auth.uid() is not null
     and (p.id = auth.uid() or not p.privado
          or exists (select 1 from public.permisos q where q.dueno = p.id and q.invitado = auth.uid()));
$$;
revoke all on function public.kiroku_visibles() from public, anon;
grant execute on function public.kiroku_visibles() to authenticated;

drop policy if exists "entradas: leer si se puede" on public.entradas;
create policy "entradas: leer si se puede" on public.entradas
  for select to authenticated using (usuario in (select public.kiroku_visibles()));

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
    select count(*) filter (where estado in ('visto', 'revisto')) as terminados,
           coalesce(sum(case when tipo = 'manga' then 0
                             when estado in ('visto', 'revisto') then greatest(progreso, eps, 1)
                             else progreso end), 0)::numeric * 10
             + count(*) filter (where estado in ('visto', 'revisto')) * 40
             + count(nota) * 5 + count(*) filter (where comentario <> '') * 5 + 10000 as xp
      from e
  )
  select least(1000000, 2 * floor(sqrt(s.xp / 25)) + s.terminados + 10
         + coalesce((select canjeados + 3 * cardinality(premios) from public.gacha where usuario = quien), 0))::integer
    from s;
$$;
revoke all on function public.kiroku_techo_tickets(uuid) from public, anon, authenticated;

-- ── Invocar ────────────────────────────────────────────────────────────────
-- `p_cartas`: [{ media_id, rareza, media, brillante }], de 1 a 10, en el orden
-- en que salieron. Con `p_diaria` (la fecha de hoy del navegador) es la tirada
-- del día: una sola carta, gratis, una vez por día, y lleva la racha. Si no,
-- gasta un ticket por carta.
-- La piedad la cuenta la base de datos: cada carta sin SSR suma uno en su
-- pozo; una SSR la pone a cero. La tirada del día no la toca.
-- Devuelve { gacha: fila, cartas: [{ ...fila, nueva }] }.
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
    -- El brillo (1 de cada 200) lo sortea la base de datos: lo que diga el
    -- navegador no cuenta
    brilla := random() < 1.0 / 200;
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
  if p_diaria is null then
    if p_pozo = 'anime' then est.piedad_anime := piedad; else est.piedad_manga := piedad; end if;
  end if;

  update public.gacha set gastados = est.gastados, fragmentos = est.fragmentos, piedad_anime = est.piedad_anime,
         piedad_manga = est.piedad_manga, diaria = est.diaria, racha = est.racha, editado = now()
   where usuario = yo returning * into est;
  return jsonb_build_object('gacha', to_jsonb(est), 'cartas', salida);
end $$;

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
       'mente', 'isekai', 'leyendas-m', 'manhwa', 'manhua', 'clasicos-m', 'seinen', 'terror-m', 'romance-m', 'deporte-m', 'mente-m', 'risa-m')
       or (p_set ~ '^temporada-(winter|spring|summer|fall)-20[0-9]{2}$'
           and right(p_set, 4)::integer between 2026 and extract(year from now())::integer + 1)) then
    raise exception 'kiroku_gacha_set: set no válido';
  end if;
  -- Los sets tienen de 16 a 30 cartas: con menos no puede estar completo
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
  if new.avatar_url is not null
     and new.avatar_url !~ '^https://(cdn\.discordapp\.com|lh[0-9]+\.googleusercontent\.com)/' then
    new.avatar_url := null;
  end if;
  return new;
end $$;
revoke all on function public.kiroku_avatar() from public, anon, authenticated;
drop trigger if exists perfiles_avatar on public.perfiles;
create trigger perfiles_avatar
  before insert or update on public.perfiles
  for each row execute function public.kiroku_avatar();
