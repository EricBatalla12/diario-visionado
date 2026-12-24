-- ── Historial del Gacha, errores de la web e imagen del enlace público ───────
-- (Eric, 24-12: «haz las ideas»). kiroku_invoca y kiroku_adviento son las de siempre
-- con una línea más: apuntar en el historial. Vale con la web que haya publicada.
-- Ejecutar en el SQL Editor ANTES de publicar la web. Tiene que dar `listo = true`.
begin;

-- ── Historial del Gacha ─────────────────────────────────────────────────────
-- Las últimas 200 cartas que te han salido (invocar, Recuerdo y regalos del
-- adviento). Solo las ves tú; las apuntan kiroku_invoca y kiroku_adviento.
create table if not exists public.gacha_historial (
  id        bigint generated always as identity primary key,
  usuario   uuid not null references public.perfiles (id) on delete cascade,
  media_id  integer not null,
  titulo    text not null default '',
  pozo      text not null,
  rareza    text not null,
  via       text not null check (via in ('tirada', 'recuerdo', 'regalo')),
  nueva     boolean not null default false,
  brilla    boolean not null default false,
  eclipse   boolean not null default false,
  tras      smallint,   -- solo en una SSR: a la cuántas invocaciones salió
  creado    timestamptz not null default now()
);
create index if not exists gacha_historial_idx on public.gacha_historial (usuario, id desc);
alter table public.gacha_historial enable row level security;
revoke all on public.gacha_historial from anon, authenticated;
grant select on public.gacha_historial to authenticated;
drop policy if exists "historial: ver el propio" on public.gacha_historial;
create policy "historial: ver el propio" on public.gacha_historial
  for select to authenticated using (usuario = (select auth.uid()));

create or replace function public.kiroku_apunta_tirada(p_usuario uuid, p_via text, p_cartas jsonb)
returns void
language sql volatile security definer set search_path = public
as $$
  insert into public.gacha_historial (usuario, media_id, titulo, pozo, rareza, via, nueva, brilla, eclipse, tras)
  select p_usuario, (c->>'media_id')::integer, left(coalesce(c->'media'->'title'->>'english', c->'media'->'title'->>'romaji', c->'media'->'title'->>'native', ''), 120),
         c->>'pozo', c->>'rareza', p_via, coalesce((c->>'nueva')::boolean, false), coalesce((c->>'brilla')::boolean, false), coalesce((c->>'eclipsa')::boolean, false), (c->>'tras')::smallint
    from jsonb_array_elements(p_cartas) with ordinality t(c, o) order by o;
  delete from public.gacha_historial where usuario = p_usuario
     and id < (select min(id) from (select id from public.gacha_historial where usuario = p_usuario order by id desc limit 200) x);
$$;
revoke all on function public.kiroku_apunta_tirada(uuid, text, jsonb) from public, anon, authenticated;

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
  eclipsa  boolean;
  piedad   integer;
  tras     integer;   -- a la cuántas ha salido la SSR (para el historial)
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
    tras := case when p_diaria is null and c->>'rareza' = 'ssr' then piedad + 1 end;
    if p_diaria is null then
      piedad := case when c->>'rareza' = 'ssr' then 0 else least(piedad + 1, 1000) end;
    end if;
    -- El brillo (1 de cada 200; 1 de cada 50 en el Recuerdo) lo sortea la base
    -- de datos: lo que diga el navegador no cuenta
    brilla := random() < case when p_diaria is null then 1.0 / 200 else 1.0 / 50 end;
    eclipsa := random() < 1.0 / 1000;
    select * into fila from public.cartas where usuario = yo and media_id = (c->>'media_id')::integer;
    nueva := not found;
    if nueva then
      insert into public.cartas (usuario, media_id, pozo, rareza, media, numero, brillante, despierta, eclipse)
      values (yo, (c->>'media_id')::integer, p_pozo, c->>'rareza', c->'media',
              coalesce((select max(numero) from public.cartas where usuario = yo and pozo = p_pozo), 0) + 1,
              brilla, case when public.kiroku_visto(yo, (c->>'media_id')::integer) then now() end, eclipsa)
      returning * into fila;
    else
      -- Repetida: un fragmento, y se queda la ficha más reciente
      update public.cartas set veces = veces + 1, rareza = c->>'rareza', media = c->'media',
             brillante = brillante or brilla, eclipse = eclipse or eclipsa, editado = now()
       where usuario = yo and media_id = fila.media_id
      returning * into fila;
      est.fragmentos := est.fragmentos + 1;
    end if;
    salida := salida || jsonb_build_array(to_jsonb(fila) || jsonb_build_object('nueva', nueva, 'brilla', brilla, 'eclipsa', eclipsa, 'tras', tras));
  end loop;
  if p_diaria is null then
    if p_pozo = 'anime' then est.piedad_anime := piedad; else est.piedad_manga := piedad; end if;
  end if;

  update public.gacha set gastados = est.gastados, fragmentos = est.fragmentos, piedad_anime = est.piedad_anime,
         piedad_manga = est.piedad_manga, diaria = est.diaria, racha = est.racha, editado = now()
   where usuario = yo returning * into est;
  perform public.kiroku_apunta_tirada(yo, case when p_diaria is null then 'tirada' else 'recuerdo' end, salida);
  return jsonb_build_object('gacha', to_jsonb(est), 'cartas', salida);
end $$;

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
  perform public.kiroku_apunta_tirada(yo, 'regalo', jsonb_build_array(to_jsonb(fila) || jsonb_build_object('nueva', nueva, 'brilla', true, 'eclipsa', false)));
  return jsonb_build_object('gacha', to_jsonb(est), 'tickets', 0,
    'carta', to_jsonb(fila) || jsonb_build_object('nueva', nueva, 'brilla', true, 'eclipsa', false));
end $$;

-- ── Errores de la web ───────────────────────────────────────────────────────
-- Cuando a alguien se le rompe algo, su navegador lo apunta aquí para que lo vea el
-- admin (Admin → Errores). Agrupados, y sin decir a quién: ni quién, ni qué título.
create table if not exists public.fallos_web (
  huella     text primary key,
  mensaje    text not null,
  donde      text not null default '',
  vista      text not null default '',
  version    text not null default '',
  navegador  text not null default '',
  veces      integer not null default 1,
  primero    timestamptz not null default now(),
  ultimo     timestamptz not null default now()
);
alter table public.fallos_web enable row level security;
revoke all on public.fallos_web from anon, authenticated;

create or replace function public.kiroku_fallo(p_mensaje text, p_donde text default '', p_vista text default '', p_version text default '', p_navegador text default '')
returns void
language plpgsql volatile security definer set search_path = public
as $$
declare h text := md5(left(coalesce(p_mensaje, ''), 300) || '|' || left(coalesce(p_donde, ''), 120) || '|' || left(coalesce(p_version, ''), 20));
begin
  if auth.uid() is null or not exists (select 1 from public.perfiles where id = auth.uid()) or btrim(coalesce(p_mensaje, '')) = '' then return; end if;
  update public.fallos_web set veces = least(veces + 1, 1000000), ultimo = now(), vista = left(coalesce(p_vista, ''), 40), navegador = left(coalesce(p_navegador, ''), 60) where huella = h;
  if found then return; end if;
  delete from public.fallos_web where ultimo < now() - interval '30 days';
  -- 300 distintos como mucho: si se llena, no entran más hasta que se miren
  if (select count(*) from public.fallos_web) >= 300 then return; end if;
  insert into public.fallos_web (huella, mensaje, donde, vista, version, navegador)
  values (h, left(p_mensaje, 300), left(coalesce(p_donde, ''), 120), left(coalesce(p_vista, ''), 40), left(coalesce(p_version, ''), 20), left(coalesce(p_navegador, ''), 60))
  on conflict (huella) do update set veces = public.fallos_web.veces + 1, ultimo = now();
end $$;
revoke all on function public.kiroku_fallo(text, text, text, text, text) from public, anon;
grant execute on function public.kiroku_fallo(text, text, text, text, text) to authenticated;

create or replace function public.kiroku_fallos()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.kiroku_soy_admin() then raise exception 'kiroku_admin: solo el admin'; end if;
  return coalesce((select jsonb_agg(to_jsonb(f) order by f.ultimo desc) from public.fallos_web f), '[]'::jsonb);
end $$;
revoke all on function public.kiroku_fallos() from public, anon;
grant execute on function public.kiroku_fallos() to authenticated;

-- Quitar uno (ya arreglado) o, sin huella, todos
create or replace function public.kiroku_fallos_quita(p_huella text default null)
returns void
language plpgsql volatile security definer set search_path = public
as $$
begin
  if not public.kiroku_soy_admin() then raise exception 'kiroku_admin: solo el admin'; end if;
  delete from public.fallos_web where p_huella is null or huella = p_huella;
end $$;
revoke all on function public.kiroku_fallos_quita(text) from public, anon;
grant execute on function public.kiroku_fallos_quita(text) to authenticated;

-- ── Imagen del enlace público ───────────────────────────────────────────────
-- La que sale al pegar tu enlace en Discord o WhatsApp (nota media, cifras y
-- favoritos). La dibuja tu navegador y la sirve el Worker (/p/alias). Solo con el
-- enlace público activado: al apagarlo, se borra.
create table if not exists public.imagenes_publicas (
  usuario  uuid primary key references public.perfiles (id) on delete cascade,
  img      bytea not null check (octet_length(img) between 100 and 250000),
  editado  timestamptz not null default now()
);
alter table public.imagenes_publicas enable row level security;
revoke all on public.imagenes_publicas from anon, authenticated;

create or replace function public.kiroku_imagen_guarda(p_img text)
returns void
language plpgsql volatile security definer set search_path = public
as $$
declare b bytea;
begin
  if not exists (select 1 from public.perfiles where id = auth.uid() and publico) then raise exception 'kiroku_imagen: el enlace público está apagado'; end if;
  if p_img is null or length(p_img) > 340000 then raise exception 'kiroku_imagen: demasiado grande'; end if;
  begin b := decode(p_img, 'base64'); exception when others then raise exception 'kiroku_imagen: no es una imagen'; end;
  -- Solo JPEG
  if octet_length(b) not between 100 and 250000 or substring(b from 1 for 3) <> '\xffd8ff'::bytea then raise exception 'kiroku_imagen: no es una imagen'; end if;
  insert into public.imagenes_publicas (usuario, img) values (auth.uid(), b)
  on conflict (usuario) do update set img = excluded.img, editado = now();
end $$;
revoke all on function public.kiroku_imagen_guarda(text) from public, anon;
grant execute on function public.kiroku_imagen_guarda(text) to authenticated;

-- La lee cualquiera (el Worker, sin cuenta), como kiroku_publico
create or replace function public.kiroku_imagen(p_alias text)
returns text
language sql stable security definer set search_path = public
as $$
  select translate(encode(i.img, 'base64'), E'\n', '') from public.imagenes_publicas i join public.perfiles p on p.id = i.usuario
   where p.alias = lower(p_alias) and p.publico
$$;
revoke all on function public.kiroku_imagen(text) from public;
grant execute on function public.kiroku_imagen(text) to anon, authenticated;

create or replace function public.kiroku_imagen_fuera()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from public.imagenes_publicas where usuario = new.id;
  return new;
end $$;
revoke all on function public.kiroku_imagen_fuera() from public, anon, authenticated;
drop trigger if exists perfiles_imagen_fuera on public.perfiles;
create trigger perfiles_imagen_fuera after update of publico on public.perfiles
  for each row when (old.publico and not new.publico) execute function public.kiroku_imagen_fuera();

select has_table_privilege('authenticated', 'public.gacha_historial', 'select') and not has_table_privilege('authenticated', 'public.gacha_historial', 'insert')
   and position('kiroku_apunta_tirada' in pg_get_functiondef('public.kiroku_invoca(text, jsonb, date)'::regprocedure)) > 0
   and position('kiroku_apunta_tirada' in pg_get_functiondef('public.kiroku_adviento(date, jsonb)'::regprocedure)) > 0
   and has_function_privilege('authenticated', 'public.kiroku_fallo(text, text, text, text, text)', 'execute')
   and has_function_privilege('anon', 'public.kiroku_imagen(text)', 'execute') and not has_function_privilege('anon', 'public.kiroku_imagen_guarda(text)', 'execute')
   and not has_table_privilege('authenticated', 'public.imagenes_publicas', 'select') as listo;

commit;
