-- ============================================================================
-- KIROKU 記録 — 0.9.6: invitaciones con recompensa y ranking de la semana
--
-- Ejecutar ANTES de publicar la web 0.9.6 (la web 0.9.5 sigue funcionando con
-- esto puesto: kiroku_guarda devuelve lo mismo). Se puede ejecutar más de una vez.
--
-- Qué hace:
--  · invitaciones: quién invitó a quién. El invitado lo dice en sus 7 primeros
--    días (con el enlace ?inv=alias o escribiendo el @). Cuando llega a 10
--    títulos que no sean pendientes, 5 tickets para cada uno (gacha.invitaciones).
--    Quien invita cobra como mucho 10 invitaciones; el invitado, siempre.
--  · semana: episodios, capítulos y títulos terminados de cada uno por semana
--    (de lunes a domingo, hora de Madrid). Lo cuenta kiroku_guarda al guardar,
--    no el navegador. No cuenta: importar (más de 10 filas de golpe), las
--    cuentas de menos de 7 días (están rellenando su archivo) ni volver a subir
--    lo que ya se contó (semana_marcas guarda lo más alto contado de cada título).
--  · kiroku_semana(): el ranking de esta semana y de la pasada, de la gente
--    cuyo archivo puedes ver.
-- ============================================================================
begin;

-- ── Invitaciones ────────────────────────────────────────────────────────────
alter table public.gacha add column if not exists invitaciones integer not null default 0 check (invitaciones >= 0);   -- tickets por invitar o ser invitado

create table if not exists public.invitaciones (
  invitado  uuid primary key references public.perfiles (id) on delete cascade,
  invita    uuid references public.perfiles (id) on delete set null,
  creado    timestamptz not null default now(),
  cobrada   timestamptz                                  -- cuando el invitado llegó a 10 títulos
);
create index if not exists invitaciones_invita_idx on public.invitaciones (invita);
alter table public.invitaciones enable row level security;
-- Solo con las funciones de abajo
revoke all on public.invitaciones from anon, authenticated;

-- Títulos que cuentan para la invitación: los que no son pendientes
create or replace function public.kiroku_titulos_inv(quien uuid)
returns integer
language sql stable security definer set search_path = public
as $$ select count(*)::integer from public.entradas where usuario = quien and estado <> 'pendiente' $$;
revoke all on function public.kiroku_titulos_inv(uuid) from public, anon, authenticated;

-- Quién te invitó (una vez, en tus 7 primeros días). Devuelve su perfil corto.
create or replace function public.kiroku_invitado_por(p_alias text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  yo  public.perfiles;
  el  public.perfiles;
begin
  select * into yo from public.perfiles where id = auth.uid();
  if not found then raise exception 'kiroku_inv_sesion: hace falta un perfil'; end if;
  if yo.creado < now() - interval '7 days' then raise exception 'kiroku_inv_plazo: solo en los 7 primeros días'; end if;
  if exists (select 1 from public.invitaciones where invitado = yo.id) then raise exception 'kiroku_inv_ya: ya tienes quien te invitó'; end if;
  select * into el from public.perfiles where alias = lower(btrim(regexp_replace(coalesce(p_alias, ''), '^\s*@', '')));
  if not found then raise exception 'kiroku_inv_alias: no hay nadie con ese alias'; end if;
  if el.id = yo.id then raise exception 'kiroku_inv_tu: no puedes invitarte a ti'; end if;
  if el.creado >= yo.creado then raise exception 'kiroku_inv_nuevo: @% llegó después que tú', el.alias; end if;
  insert into public.invitaciones (invitado, invita) values (yo.id, el.id);
  return jsonb_build_object('id', el.id, 'alias', el.alias, 'nombre', el.nombre, 'avatar_url', el.avatar_url);
end $$;
revoke all on function public.kiroku_invitado_por(text) from public, anon;
grant execute on function public.kiroku_invitado_por(text) to authenticated;

-- Cobra una invitación cumplida: 5 tickets al invitado y 5 a quien invitó (si
-- no ha cobrado ya 10). El update con «cobrada is null» hace que solo la cobre
-- uno aunque los dos entren a la vez.
create or replace function public.kiroku_cobra_inv(p_invitado uuid)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  quien uuid;
begin
  if public.kiroku_titulos_inv(p_invitado) < 10 then return false; end if;
  update public.invitaciones set cobrada = now() where invitado = p_invitado and cobrada is null returning invita into quien;
  if not found then return false; end if;
  insert into public.gacha (usuario) values (p_invitado) on conflict (usuario) do nothing;
  update public.gacha set invitaciones = invitaciones + 5, editado = now() where usuario = p_invitado;
  if quien is not null and (select count(*) from public.invitaciones where invita = quien and cobrada is not null) <= 10 then
    insert into public.gacha (usuario) values (quien) on conflict (usuario) do nothing;
    update public.gacha set invitaciones = invitaciones + 5, editado = now() where usuario = quien;
  end if;
  return true;
end $$;
revoke all on function public.kiroku_cobra_inv(uuid) from public, anon, authenticated;

-- Tu estado: quién te invitó, a quién has invitado y cuánto les falta. De paso
-- cobra lo que ya esté cumplido (lo tuyo y lo de tus invitados).
create or replace function public.kiroku_invitaciones()
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  yo     public.perfiles;
  i      public.invitaciones;
  ahora  jsonb := '[]'::jsonb;
begin
  select * into yo from public.perfiles where id = auth.uid();
  if not found then raise exception 'kiroku_inv_sesion: hace falta un perfil'; end if;
  for i in select * from public.invitaciones where (invitado = yo.id or invita = yo.id) and cobrada is null loop
    if public.kiroku_cobra_inv(i.invitado) then ahora := ahora || to_jsonb(i.invitado); end if;
  end loop;
  return jsonb_build_object(
    'titulos', 10, 'tickets', 5, 'tope', 10,
    'plazo', yo.creado + interval '7 days',
    'invita', (select jsonb_build_object('id', p.id, 'alias', p.alias, 'nombre', p.nombre, 'avatar_url', p.avatar_url)
                 from public.invitaciones x join public.perfiles p on p.id = x.invita where x.invitado = yo.id),
    'mia', (select jsonb_build_object('cobrada', x.cobrada, 'cuenta', public.kiroku_titulos_inv(yo.id)) from public.invitaciones x where x.invitado = yo.id),
    'invitados', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'alias', p.alias, 'nombre', p.nombre, 'avatar_url', p.avatar_url,
                    'creado', x.creado, 'cobrada', x.cobrada, 'cuenta', public.kiroku_titulos_inv(p.id)) order by x.creado)
                 from public.invitaciones x join public.perfiles p on p.id = x.invitado where x.invita = yo.id), '[]'::jsonb),
    'ahora', ahora,
    'gacha', (select to_jsonb(g) from public.gacha g where g.usuario = yo.id));
end $$;
revoke all on function public.kiroku_invitaciones() from public, anon;
grant execute on function public.kiroku_invitaciones() to authenticated;

-- El techo de tickets cuenta también los de las invitaciones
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
         + coalesce((select canjeados + 3 * cardinality(premios) + misiones + regalos + cal_tickets + invitaciones from public.gacha where usuario = quien), 0))::integer
    from s;
$$;
revoke all on function public.kiroku_techo_tickets(uuid) from public, anon, authenticated;

-- ── La semana ───────────────────────────────────────────────────────────────
create table if not exists public.semana (
  usuario     uuid not null references public.perfiles (id) on delete cascade,
  lunes       date not null,
  episodios   integer not null default 0 check (episodios >= 0),
  capitulos   integer not null default 0 check (capitulos >= 0),
  terminados  integer not null default 0 check (terminados >= 0),
  primary key (usuario, lunes)
);
create index if not exists semana_lunes_idx on public.semana (lunes);
alter table public.semana enable row level security;
revoke all on public.semana from anon, authenticated;

-- Lo más alto que se ha contado de cada título (y si ya contó como terminado):
-- bajar el progreso y volver a subirlo, o borrar y volver a añadir, no suma
create table if not exists public.semana_marcas (
  usuario    uuid not null references public.perfiles (id) on delete cascade,
  media_id   integer not null,
  progreso   integer not null default 0,
  terminado  boolean not null default false,
  primary key (usuario, media_id)
);
alter table public.semana_marcas enable row level security;
revoke all on public.semana_marcas from anon, authenticated;

-- El lunes de esta semana, en hora de Madrid
create or replace function public.kiroku_lunes()
returns date
language sql stable
as $$ select date_trunc('week', now() at time zone 'Europe/Madrid')::date $$;

-- Lo llama kiroku_guarda antes de guardar (lee cómo estaba cada fila)
create or replace function public.kiroku_cuenta_semana(yo uuid, p_filas jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  r      public.entradas;
  viejo  public.entradas;
  marca  public.semana_marcas;
  habia  boolean;
  base   integer;
  tope   integer;
  sube   integer;
  total  jsonb;
  eps    integer := 0;
  caps   integer := 0;
  term   integer := 0;
  v_lunes date := public.kiroku_lunes();
begin
  -- Las cuentas nuevas están rellenando su archivo con lo que ya vieron
  if coalesce((select creado from public.perfiles where id = yo), now()) > now() - interval '7 days' then return; end if;
  for r in select * from jsonb_populate_recordset(null::public.entradas, p_filas) loop
    continue when r.media_id is null;
    select * into viejo from public.entradas e where e.id = r.id;
    habia := found;
    continue when habia and viejo.usuario <> yo;
    select * into marca from public.semana_marcas m where m.usuario = yo and m.media_id = r.media_id;
    base := greatest(coalesce(marca.progreso, 0), case when habia and viejo.media_id = r.media_id then viejo.progreso else 0 end);
    total := case when coalesce(r.tipo, 'anime') = 'manga' then r.media->'chapters' else r.media->'episodes' end;
    tope := case when jsonb_typeof(total) = 'number' then least((total #>> '{}')::numeric, 100000)::integer else 100000 end;
    -- Como mucho 200 de una vez: lo que pase de ahí no cuenta
    sube := least(greatest(least(coalesce(r.progreso, 0), tope) - base, 0), 200);
    if coalesce(r.tipo, 'anime') = 'manga' then caps := caps + sube; else eps := eps + sube; end if;
    if coalesce(r.estado, 'pendiente') in ('visto', 'revisto') and not coalesce(marca.terminado, false)
       and not (habia and viejo.media_id = r.media_id and viejo.estado in ('visto', 'revisto')) then
      term := term + 1;
    end if;
    insert into public.semana_marcas (usuario, media_id, progreso, terminado)
    values (yo, r.media_id, greatest(base, least(coalesce(r.progreso, 0), tope)),
            coalesce(r.estado, 'pendiente') in ('visto', 'revisto') or (habia and viejo.media_id = r.media_id and viejo.estado in ('visto', 'revisto')))
    on conflict (usuario, media_id) do update
      set progreso = greatest(semana_marcas.progreso, excluded.progreso), terminado = semana_marcas.terminado or excluded.terminado;
  end loop;
  if eps + caps + term > 0 then
    insert into public.semana (usuario, lunes, episodios, capitulos, terminados) values (yo, v_lunes, eps, caps, term)
    on conflict (usuario, lunes) do update
      set episodios = semana.episodios + excluded.episodios, capitulos = semana.capitulos + excluded.capitulos,
          terminados = semana.terminados + excluded.terminados;
    -- Se guardan 8 semanas
    delete from public.semana s where s.usuario = yo and s.lunes < v_lunes - 56;
  end if;
end $$;
revoke all on function public.kiroku_cuenta_semana(uuid, jsonb) from public, anon, authenticated;

-- Guardar entradas: lo mismo que antes, contando antes lo de la semana (si son
-- 10 filas o menos: importar no cuenta)
create or replace function public.kiroku_guarda(p_filas jsonb)
returns table (id uuid, editado timestamptz)
language plpgsql security definer set search_path = public
as $$
#variable_conflict use_column
begin
  if auth.uid() is null or not exists (select 1 from public.perfiles where perfiles.id = auth.uid()) then
    raise exception 'kiroku_guarda: hace falta un perfil' using errcode = '42501';
  end if;
  if jsonb_typeof(p_filas) is distinct from 'array' or jsonb_array_length(p_filas) > 200 then
    raise exception 'kiroku_guarda: de 1 a 200 filas' using errcode = '22023';
  end if;
  if jsonb_array_length(p_filas) <= 10 then perform public.kiroku_cuenta_semana(auth.uid(), p_filas); end if;
  return query
  with r as (
    select * from jsonb_populate_recordset(null::public.entradas, p_filas)
  ), puestas as (
    insert into public.entradas as e (id, usuario, media_id, media, titulo, tipo, estado, nota, comentario, progreso, anio, mes, generos, recomendado_por, creado)
    select coalesce(r.id, gen_random_uuid()), auth.uid(), r.media_id, r.media, r.titulo, coalesce(r.tipo, 'anime'), coalesce(r.estado, 'pendiente'),
           r.nota, coalesce(r.comentario, ''), coalesce(r.progreso, 0), r.anio, r.mes, coalesce(r.generos, '{}'), r.recomendado_por, coalesce(r.creado, now())
      from r
    on conflict (id) do update set
      media_id = excluded.media_id, media = excluded.media, titulo = excluded.titulo, tipo = excluded.tipo, estado = excluded.estado,
      nota = excluded.nota, comentario = excluded.comentario, progreso = excluded.progreso, anio = excluded.anio, mes = excluded.mes,
      generos = excluded.generos, recomendado_por = excluded.recomendado_por, creado = excluded.creado
      where e.usuario = auth.uid()
    returning e.id, e.editado
  )
  select puestas.id, puestas.editado from puestas;
end $$;
revoke all on function public.kiroku_guarda(jsonb) from public, anon;
grant execute on function public.kiroku_guarda(jsonb) to authenticated;

-- El ranking: esta semana y la pasada, de la gente cuyo archivo ves (y tú)
create or replace function public.kiroku_semana()
returns jsonb
language sql stable security definer set search_path = public
as $$
  with l as (select public.kiroku_lunes() as lunes),
  v as (select public.kiroku_visibles() as id)
  select jsonb_build_object(
    'lunes', (select lunes from l),
    'esta', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'alias', p.alias, 'nombre', p.nombre, 'avatar_url', p.avatar_url,
                'episodios', s.episodios, 'capitulos', s.capitulos, 'terminados', s.terminados))
              from public.semana s join public.perfiles p on p.id = s.usuario
             where s.lunes = (select lunes from l) and s.usuario in (select id from v)), '[]'::jsonb),
    'pasada', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'alias', p.alias, 'nombre', p.nombre, 'avatar_url', p.avatar_url,
                'episodios', s.episodios, 'capitulos', s.capitulos, 'terminados', s.terminados))
              from public.semana s join public.perfiles p on p.id = s.usuario
             where s.lunes = (select lunes from l) - 7 and s.usuario in (select id from v)), '[]'::jsonb))
   where auth.uid() is not null;
$$;
revoke all on function public.kiroku_semana() from public, anon;
grant execute on function public.kiroku_semana() to authenticated;

commit;

-- Tiene que salir «true»
select to_regclass('public.invitaciones') is not null and to_regclass('public.semana') is not null
   and to_regclass('public.semana_marcas') is not null
   and to_regprocedure('public.kiroku_invitaciones()') is not null
   and to_regprocedure('public.kiroku_invitado_por(text)') is not null
   and to_regprocedure('public.kiroku_semana()') is not null
   and (select prosrc like '%kiroku_cuenta_semana%' from pg_proc where proname = 'kiroku_guarda')
   and (select prosrc like '%invitaciones%' from pg_proc where proname = 'kiroku_techo_tickets') as listo;
