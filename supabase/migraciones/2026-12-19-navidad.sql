-- ── Evento de Navidad (0.9.10) ───────────────────────────────────────────────
-- Del 20-12-2026 al 6-1-2027, en hora de Madrid. Decidido por Eric el 17-12 y el
-- 18-12 (fechas). Diseño: docs/ideas/evento-navidad.md.
--
-- · Calendario de adviento: una casilla por día. Las normales dan 2 tickets y
--   solo se abren su día. La del 25 y la del 6 dan una carta brillante (de una
--   que no tengas ya brillante; la elige la web, como en kiroku_invoca) y se
--   pueden abrir desde su día hasta el final del evento.
-- · Set «Invierno» (etiqueta Snowscape de AniList) en kiroku_premio.
-- · Marco «Nieve»: pide el premio del set Invierno (y no una brillante).
-- · La insignia «Navidad 2026» (10 casillas abiertas) la calcula la web con
--   `gacha.adviento`: no hace falta guardar nada más.
--
-- Al acabar, el 7-1, todo se apaga solo: kiroku_adviento ya no abre nada y la web
-- deja de enseñarlo. Lo conseguido se queda.
--
-- Ejecutar en el SQL Editor ANTES de publicar la web. Va en una transacción: si
-- falla algo, no cambia nada. Tiene que acabar con `listo = true`.

begin;

-- Días abiertos y tickets que lleva dados el adviento
alter table public.gacha add column if not exists adviento date[] not null default '{}';
alter table public.gacha add column if not exists adviento_tickets integer not null default 0;
do $$ begin
  alter table public.gacha add constraint gacha_adviento_check check (cardinality(adviento) <= 40 and adviento_tickets between 0 and 100);
exception when duplicate_object then null; end $$;

-- El techo de tickets cuenta también los del adviento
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
  -- terminados), 1 por logro (64 como mucho), 1 por cada 10 notas y el calendario
  select least(1000000, 2 * floor(sqrt(s.xp / 25)) + 2 * s.terminados + ceil(1.5 * s.terminados) + 64 + floor(s.notas / 10) + 10
         + coalesce((select canjeados + 3 * cardinality(premios) + misiones + regalos + cal_tickets + invitaciones + adviento_tickets
                       from public.gacha where usuario = quien), 0))::integer
    from s;
$$;
revoke all on function public.kiroku_techo_tickets(uuid) from public, anon, authenticated;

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
  return jsonb_build_object('gacha', to_jsonb(est), 'tickets', 0,
    'carta', to_jsonb(fila) || jsonb_build_object('nueva', nueva, 'brilla', true, 'eclipsa', false));
end $$;
revoke all on function public.kiroku_adviento(date, jsonb) from public, anon;
grant execute on function public.kiroku_adviento(date, jsonb) to authenticated;

-- El set «Invierno» (SETS en web/js/gacha.js)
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
revoke all on function public.kiroku_premio(text) from public, anon;
grant execute on function public.kiroku_premio(text) to authenticated;

-- El marco «Nieve» pide el set Invierno completo; los demás, una brillante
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
grant execute on function public.kiroku_cosmeticos(text, text, text, text) to authenticated;

-- Comprobación: tiene que dar true
select exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'gacha' and column_name = 'adviento_tickets')
   and exists (select 1 from pg_proc where proname = 'kiroku_adviento') and exists (select 1 from pg_proc where proname = 'kiroku_dia_madrid')
   and position('invierno' in pg_get_functiondef('public.kiroku_premio(text)'::regprocedure)) > 0
   and position('nieve' in pg_get_functiondef('public.kiroku_cosmeticos(text, text, text, text)'::regprocedure)) > 0
   and position('adviento_tickets' in pg_get_functiondef('public.kiroku_techo_tickets(uuid)'::regprocedure)) > 0 as listo;

commit;
