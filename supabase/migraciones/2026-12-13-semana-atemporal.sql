-- ============================================================================
-- KIROKU 記録 — 0.9.7: lo Atemporal no cuenta para el ranking de la semana
--
-- Se puede ejecutar antes o después de publicar la web 0.9.7 (la web no cambia
-- nada al guardar), y más de una vez.
--
-- Qué hace: lo que se guarda como Visto o Revisto sin año («∞ Atemporal», lo
-- que viste hace tiempo) ya no suma episodios, capítulos ni terminados a la
-- semana, y quita lo que ese título hubiera sumado esta semana (la web guarda
-- primero con el año de hoy y luego se cambia a Atemporal). Lo que se está
-- viendo sin año sí sigue contando. Para poder quitarlo, cada título apunta en
-- semana_marcas lo que sumó y en qué semana (lunes, sumado, sumo_term).
-- ============================================================================
begin;

-- 0.9.7: lo que cada título sumó a la semana `lunes` (para quitarlo si luego pasa a Atemporal)
alter table public.semana_marcas add column if not exists lunes date;
alter table public.semana_marcas add column if not exists sumado integer not null default 0;
alter table public.semana_marcas add column if not exists sumo_term boolean not null default false;

-- Lo llama kiroku_guarda antes de guardar (lee cómo estaba cada fila).
-- 0.9.7: lo que se guarda como Visto o Revisto sin año («Atemporal»: visto hace
-- tiempo) no cuenta, y quita lo que ese título hubiera sumado esta semana (la
-- web guarda primero con el año de hoy y luego se cambia a Atemporal). Lo que
-- se está viendo sin año sí cuenta: sus +1 son de ahora.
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
  -- Las cuentas nuevas están rellenando su archivo con lo que ya vieron
  if coalesce((select creado from public.perfiles where id = yo), now()) > now() - interval '7 days' then return; end if;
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

commit;

-- Tiene que salir «true»
select (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'semana_marcas'
          and column_name in ('lunes', 'sumado', 'sumo_term')) = 3
   and (select prosrc like '%atemporal%' from pg_proc where proname = 'kiroku_cuenta_semana') as listo;
