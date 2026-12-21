begin;

-- ── Tickets de premios (1.0, AB y AC) ───────────────────────────────────────
-- Los que dan votar el anime de la temporada (1) y el aniversario de la cuenta (5).
-- Van con los del Gacha y en el techo de kiroku_techo_tickets.
alter table public.gacha add column if not exists extra_tickets integer not null default 0;
do $$ begin
  alter table public.gacha add constraint gacha_extra_check check (extra_tickets between 0 and 100000);
exception when duplicate_object then null; end $$;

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
         + coalesce((select canjeados + 3 * cardinality(premios) + misiones + regalos + cal_tickets + invitaciones + adviento_tickets + extra_tickets
                       from public.gacha where usuario = quien), 0))::integer
    from s;
$$;
revoke all on function public.kiroku_techo_tickets(uuid) from public, anon, authenticated;

-- ── Anime de la temporada (1.0, AB) ─────────────────────────────────────────
-- En las dos últimas semanas de cada temporada de AniList (invierno = enero a marzo,
-- primavera = abril a junio, verano = julio a septiembre, otoño = octubre a
-- diciembre; en hora de Madrid) cada uno vota UN título de esa temporada que tenga
-- en Visto, Revisto o Viendo. Se puede cambiar mientras está abierta; el primer voto
-- da un ticket. Al cerrarse, con 3 votos o más (Eric, 20-12), hay ganador y podio.
-- Nadie ve quién votó qué: solo el recuento, y solo cuando ya ha cerrado. Votan las
-- cuentas que ya existían al abrirse (para que no se creen cuentas para votar).
create or replace function public.kiroku_temporada_de(d date)
returns text
language sql immutable
as $$ select (array['WINTER', 'SPRING', 'SUMMER', 'FALL'])[(extract(month from d)::integer - 1) / 3 + 1] || '-' || extract(year from d)::integer $$;
revoke all on function public.kiroku_temporada_de(date) from public, anon, authenticated;

-- Último día de la temporada ('FALL-2026' → 2026-12-31); null si no es una temporada
create or replace function public.kiroku_temporada_fin(t text)
returns date
language sql immutable
as $$
  select case when t ~ '^(WINTER|SPRING|SUMMER|FALL)-[0-9]{4}$' then
    (make_date(split_part(t, '-', 2)::integer, array_position(array['WINTER', 'SPRING', 'SUMMER', 'FALL'], split_part(t, '-', 1)) * 3, 1)
      + interval '1 month' - interval '1 day')::date end
$$;
revoke all on function public.kiroku_temporada_fin(text) from public, anon, authenticated;

create table if not exists public.votos_temporada (
  temporada text not null check (temporada ~ '^(WINTER|SPRING|SUMMER|FALL)-[0-9]{4}$'),
  usuario   uuid not null references public.perfiles (id) on delete cascade,
  media_id  integer not null check (media_id > 0),
  -- Título y portada de AniList al votar (para enseñar el podio sin pedirlos)
  ficha     jsonb not null default '{}' check (jsonb_typeof(ficha) = 'object' and pg_column_size(ficha) <= 2000),
  creado    timestamptz not null default now(),
  editado   timestamptz not null default now(),
  primary key (temporada, usuario)
);
create index if not exists votos_temporada_media on public.votos_temporada (temporada, media_id);
alter table public.votos_temporada enable row level security;
revoke all on public.votos_temporada from public, anon, authenticated;

-- Votar (o cambiar el voto). Devuelve { temporada, media_id, ticket }.
create or replace function public.kiroku_vota(p_temporada text, p_media integer)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  yo    uuid := auth.uid();
  hoy   date := public.kiroku_dia_madrid();
  fin   date := public.kiroku_temporada_fin(p_temporada);
  e     public.entradas;
  nuevo boolean;
begin
  if yo is null or not exists (select 1 from public.perfiles where id = yo) then raise exception 'kiroku_vota: hace falta un perfil' using errcode = '42501'; end if;
  if public.kiroku_baneado(yo) then raise exception 'kiroku_vota_baneado: estás baneado'; end if;
  if fin is null or hoy < fin - 13 or hoy > fin then raise exception 'kiroku_vota_cerrada: esa votación no está abierta'; end if;
  if (select (creado at time zone 'Europe/Madrid')::date from public.perfiles where id = yo) >= fin - 13 then
    raise exception 'kiroku_vota_nueva: tu cuenta es de después de abrirse la votación';
  end if;
  select * into e from public.entradas
   where usuario = yo and media_id = p_media and estado in ('visto', 'revisto', 'viendo') and tipo <> 'manga'
     and media->>'season' = split_part(p_temporada, '-', 1) and media->>'seasonYear' = split_part(p_temporada, '-', 2)
   limit 1;
  if not found then raise exception 'kiroku_vota_titulo: ese título no es de esta temporada o no lo tienes en Visto o Viendo'; end if;
  perform pg_advisory_xact_lock(hashtextextended('kiroku_gacha:' || yo::text, 0));
  nuevo := not exists (select 1 from public.votos_temporada where temporada = p_temporada and usuario = yo);
  insert into public.votos_temporada (temporada, usuario, media_id, ficha)
  values (p_temporada, yo, p_media, jsonb_strip_nulls(jsonb_build_object('title', e.media->'title', 'coverImage', e.media->'coverImage', 'format', e.media->'format')))
  on conflict (temporada, usuario) do update set media_id = excluded.media_id, ficha = excluded.ficha, editado = now();
  if nuevo then
    insert into public.gacha (usuario) values (yo) on conflict (usuario) do nothing;
    update public.gacha set extra_tickets = extra_tickets + 1, editado = now() where usuario = yo;
  end if;
  return jsonb_build_object('temporada', p_temporada, 'media_id', p_media, 'ticket', nuevo);
end;
$$;
revoke all on function public.kiroku_vota(text, integer) from public, anon;
grant execute on function public.kiroku_vota(text, integer) to authenticated;

-- Una votación: { temporada, abre, cierra, estado (proxima | abierta | cerrada),
-- total, minimo, mio (tu voto), puedes (tu cuenta vota), podio }. El podio (los tres
-- primeros, con empates) solo cuando ha cerrado y con `minimo` votos o más. Sin
-- `p_temporada`, la de ahora.
create or replace function public.kiroku_votacion(p_temporada text default null)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  yo    uuid := auth.uid();
  hoy   date := public.kiroku_dia_madrid();
  t     text := coalesce(p_temporada, public.kiroku_temporada_de(public.kiroku_dia_madrid()));
  fin   date := public.kiroku_temporada_fin(t);
  est   text;
  n     integer;
  minimo constant integer := 3;
begin
  if yo is null or not exists (select 1 from public.perfiles where id = yo) then raise exception 'kiroku_votacion: hace falta un perfil' using errcode = '42501'; end if;
  if fin is null then raise exception 'kiroku_votacion: esa temporada no existe'; end if;
  est := case when hoy > fin then 'cerrada' when hoy >= fin - 13 then 'abierta' else 'proxima' end;
  select count(*) into n from public.votos_temporada where temporada = t;
  return jsonb_build_object(
    'temporada', t, 'abre', fin - 13, 'cierra', fin, 'estado', est, 'total', n, 'minimo', minimo,
    'mio', (select media_id from public.votos_temporada where temporada = t and usuario = yo),
    'puedes', not public.kiroku_baneado(yo) and (select (creado at time zone 'Europe/Madrid')::date from public.perfiles where id = yo) < fin - 13,
    'podio', case when est = 'cerrada' and n >= minimo then coalesce((
      select jsonb_agg(jsonb_build_object('media_id', media_id, 'votos', votos, 'puesto', puesto, 'ficha', ficha) order by puesto, media_id)
        from (select media_id, count(*) as votos, rank() over (order by count(*) desc) as puesto,
                     (array_agg(ficha order by editado desc))[1] as ficha
                from public.votos_temporada where temporada = t group by media_id) x
       where puesto <= 3), '[]'::jsonb) end);
end;
$$;
revoke all on function public.kiroku_votacion(text) from public, anon;
grant execute on function public.kiroku_votacion(text) to authenticated;

-- Las ganadoras de antes (las cerradas con ganador), de la última hacia atrás: 12 como mucho
create or replace function public.kiroku_votaciones()
returns table (temporada text, total integer, media_id integer, votos integer, ficha jsonb)
language sql stable security definer set search_path = public
as $$
  with t as (
    select v.temporada, count(*)::integer as total from public.votos_temporada v
     where public.kiroku_temporada_fin(v.temporada) < public.kiroku_dia_madrid()
     group by v.temporada having count(*) >= 3
  ), g as (
    select v.temporada, v.media_id, count(*)::integer as votos, (array_agg(v.ficha order by v.editado desc))[1] as ficha,
           rank() over (partition by v.temporada order by count(*) desc) as puesto
      from public.votos_temporada v join t using (temporada) group by v.temporada, v.media_id
  )
  select g.temporada, t.total, g.media_id, g.votos, g.ficha from g join t using (temporada)
   where auth.uid() is not null and g.puesto = 1
   order by public.kiroku_temporada_fin(g.temporada) desc, g.media_id
   limit 12;
$$;
revoke all on function public.kiroku_votaciones() from public, anon;
grant execute on function public.kiroku_votaciones() to authenticated;

-- ── Aniversario de la cuenta (1.0, AC) ──────────────────────────────────────
-- El día que tu cuenta cumple 1, 2, 3… años (por perfiles.creado, en hora de
-- Madrid), al entrar: 5 tickets, una vez por año, durante los 30 días siguientes.
-- La insignia de los años la pinta la web con la fecha de alta.
create table if not exists public.aniversarios (
  usuario uuid not null references public.perfiles (id) on delete cascade,
  anios   integer not null check (anios between 1 and 200),
  cuando  timestamptz not null default now(),
  primary key (usuario, anios)
);
alter table public.aniversarios enable row level security;
revoke all on public.aniversarios from public, anon, authenticated;

-- Devuelve { anios, nuevo, tickets }: `nuevo` si acaba de cobrar el de este año
create or replace function public.kiroku_aniversario()
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  yo    uuid := auth.uid();
  hoy   date := public.kiroku_dia_madrid();
  alta  date;
  n     integer;
  t     constant integer := 5;
begin
  select (creado at time zone 'Europe/Madrid')::date into alta from public.perfiles where id = yo;
  if yo is null or alta is null then raise exception 'kiroku_aniversario: hace falta un perfil' using errcode = '42501'; end if;
  n := extract(year from age(hoy, alta))::integer;
  if n < 1 or hoy > (alta + make_interval(years => n))::date + 30 then
    return jsonb_build_object('anios', greatest(n, 0), 'nuevo', false, 'tickets', 0);
  end if;
  perform pg_advisory_xact_lock(hashtextextended('kiroku_gacha:' || yo::text, 0));
  insert into public.aniversarios (usuario, anios) values (yo, n) on conflict do nothing;
  if not found then return jsonb_build_object('anios', n, 'nuevo', false, 'tickets', 0); end if;
  insert into public.gacha (usuario) values (yo) on conflict (usuario) do nothing;
  update public.gacha set extra_tickets = extra_tickets + t, editado = now() where usuario = yo;
  return jsonb_build_object('anios', n, 'nuevo', true, 'tickets', t);
end;
$$;
revoke all on function public.kiroku_aniversario() from public, anon;
grant execute on function public.kiroku_aniversario() to authenticated;

select exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'gacha' and column_name = 'extra_tickets')
   and position('extra_tickets' in pg_get_functiondef('public.kiroku_techo_tickets(uuid)'::regprocedure)) > 0
   and to_regclass('public.votos_temporada') is not null and to_regclass('public.aniversarios') is not null
   and to_regprocedure('public.kiroku_vota(text, integer)') is not null
   and to_regprocedure('public.kiroku_votacion(text)') is not null
   and to_regprocedure('public.kiroku_votaciones()') is not null
   and to_regprocedure('public.kiroku_aniversario()') is not null
   and public.kiroku_temporada_fin('FALL-2026') = date '2026-12-31' and public.kiroku_temporada_de(date '2027-03-20') = 'WINTER-2027' as listo;

commit;
