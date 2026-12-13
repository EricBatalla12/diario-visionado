-- ============================================================================
-- KIROKU 記録 — 0.9.9: el ranking de la semana pide un mes de cuenta
--
-- Se ejecuta ANTES de publicar la web 0.9.9 y se puede ejecutar más de una vez.
--
-- Qué hace (Eric, 12-12):
--   · Lo que avanzas no cuenta para el ranking hasta que la cuenta tiene un mes
--     (antes, 7 días). Vale también para las cuentas que ya existen.
--   · El ranking (kiroku_semana) no enseña a nadie con menos de un mes.
--   · Tabla ranking_aviso: quién ha leído el aviso de honestidad y su opinión
--     sobre el ranking (opcional). Solo la escribe cada uno; la lee el admin.
-- ============================================================================
begin;

create or replace function public.kiroku_cuenta_semana(yo uuid, p_filas jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  r      public.entradas;
  viejo  public.entradas;
  marca  public.semana_marcas;
  habia  boolean;
  hay_marca boolean;
  base   integer;
  tope   integer;
  sube   integer;
  termina boolean;
  atemporal boolean;
  esta   boolean;
  manga  boolean;
  sumado integer;
  sumo_term boolean;
  total  jsonb;
  eps    integer := 0;
  caps   integer := 0;
  term   integer := 0;
  v_lunes date := public.kiroku_lunes();
begin
  -- Las cuentas nuevas están rellenando su archivo con lo que ya vieron: no
  -- cuentan hasta pasado un mes (0.9.9, Eric 12-12; antes, 7 días)
  if coalesce((select creado from public.perfiles where id = yo), now()) > now() - interval '30 days' then return; end if;
  for r in select * from jsonb_populate_recordset(null::public.entradas, p_filas) loop
    continue when r.media_id is null;
    select * into viejo from public.entradas e where e.id = r.id;
    habia := found;
    continue when habia and viejo.usuario <> yo;
    select * into marca from public.semana_marcas m where m.usuario = yo and m.media_id = r.media_id;
    hay_marca := found;
    base := greatest(coalesce(marca.progreso, 0), case when habia and viejo.media_id = r.media_id then viejo.progreso else 0 end);
    manga := coalesce(r.tipo, 'anime') = 'manga';
    total := case when manga then r.media->'chapters' else r.media->'episodes' end;
    tope := case when jsonb_typeof(total) = 'number' then least((total #>> '{}')::numeric, 100000)::integer else 100000 end;
    -- Como mucho 200 de una vez: lo que pase de ahí no cuenta
    sube := least(greatest(least(coalesce(r.progreso, 0), tope) - base, 0), 200);
    termina := coalesce(r.estado, 'pendiente') in ('visto', 'revisto') and not coalesce(marca.terminado, false)
       and not (habia and viejo.media_id = r.media_id and viejo.estado in ('visto', 'revisto'));
    atemporal := coalesce(r.estado, 'pendiente') in ('visto', 'revisto') and r.anio is null;
    esta := hay_marca and marca.lunes is not distinct from v_lunes;
    if atemporal then
      -- No suma, y se quita lo que este título sumó esta semana
      if esta then
        if manga then caps := caps - marca.sumado; else eps := eps - marca.sumado; end if;
        if marca.sumo_term then term := term - 1; end if;
      end if;
      sumado := 0; sumo_term := false;
    else
      if manga then caps := caps + sube; else eps := eps + sube; end if;
      if termina then term := term + 1; end if;
      sumado := case when esta then marca.sumado else 0 end + sube;
      sumo_term := (esta and marca.sumo_term) or termina;
    end if;
    insert into public.semana_marcas (usuario, media_id, progreso, terminado, lunes, sumado, sumo_term)
    values (yo, r.media_id, greatest(base, least(coalesce(r.progreso, 0), tope)),
            coalesce(r.estado, 'pendiente') in ('visto', 'revisto') or (habia and viejo.media_id = r.media_id and viejo.estado in ('visto', 'revisto')),
            v_lunes, sumado, sumo_term)
    on conflict (usuario, media_id) do update
      set progreso = greatest(semana_marcas.progreso, excluded.progreso), terminado = semana_marcas.terminado or excluded.terminado,
          lunes = excluded.lunes, sumado = excluded.sumado, sumo_term = excluded.sumo_term;
  end loop;
  if eps <> 0 or caps <> 0 or term <> 0 then
    insert into public.semana (usuario, lunes, episodios, capitulos, terminados) values (yo, v_lunes, greatest(eps, 0), greatest(caps, 0), greatest(term, 0))
    on conflict (usuario, lunes) do update
      set episodios = greatest(semana.episodios + eps, 0), capitulos = greatest(semana.capitulos + caps, 0),
          terminados = greatest(semana.terminados + term, 0);
    -- Se guardan 8 semanas
    delete from public.semana s where s.usuario = yo and s.lunes < v_lunes - 56;
  end if;
end $$;
revoke all on function public.kiroku_cuenta_semana(uuid, jsonb) from public, anon, authenticated;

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
             where s.lunes = (select lunes from l) and s.usuario in (select id from v)
               and p.creado <= now() - interval '30 days'), '[]'::jsonb),
    'pasada', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'alias', p.alias, 'nombre', p.nombre, 'avatar_url', p.avatar_url,
                'episodios', s.episodios, 'capitulos', s.capitulos, 'terminados', s.terminados))
              from public.semana s join public.perfiles p on p.id = s.usuario
             where s.lunes = (select lunes from l) - 7 and s.usuario in (select id from v)
               and p.creado <= now() - interval '30 days'), '[]'::jsonb))
   where auth.uid() is not null;
$$;
revoke all on function public.kiroku_semana() from public, anon;
grant execute on function public.kiroku_semana() to authenticated;

-- ── Aviso de honestidad del ranking (0.9.9) ────────────────────────────────
-- Una fila por cuenta: cuándo leyó el aviso («Lo he leído») y, si quiso, su
-- opinión sobre el ranking. Cada uno solo escribe la suya, una vez; la lee él
-- (para no repetir el aviso) y el admin.
create table if not exists public.ranking_aviso (
  usuario uuid primary key default auth.uid() references public.perfiles (id) on delete cascade,
  leido   timestamptz not null default now(),
  opinion text not null default '' check (char_length(opinion) <= 1000)
);
alter table public.ranking_aviso enable row level security;
revoke all on public.ranking_aviso from anon, authenticated;
grant select on public.ranking_aviso to authenticated;
grant insert (usuario, opinion) on public.ranking_aviso to authenticated;
drop policy if exists "ranking_aviso: leer" on public.ranking_aviso;
create policy "ranking_aviso: leer" on public.ranking_aviso for select to authenticated
  using (usuario = (select auth.uid()) or public.kiroku_soy_admin());
drop policy if exists "ranking_aviso: apuntar" on public.ranking_aviso;
create policy "ranking_aviso: apuntar" on public.ranking_aviso for insert to authenticated
  with check (usuario = (select auth.uid()));

commit;

-- Tiene que salir «true»
select (select prosrc like '%30 days%' from pg_proc where proname = 'kiroku_cuenta_semana')
   and (select prosrc like '%30 days%' from pg_proc where proname = 'kiroku_semana')
   and exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'ranking_aviso') as listo;
