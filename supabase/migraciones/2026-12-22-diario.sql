-- ── Diario con fechas (1.0, C) ───────────────────────────────────────────────
-- Qué día ves cada episodio. Hasta ahora solo se sabía el mes en que terminabas
-- algo. Lo apunta la base de datos (kiroku_guarda, como el ranking de la semana),
-- no la web, así que no se puede inventar desde fuera. Empieza vacío: lo de antes
-- no tiene fecha.
--
-- Cada vez que sube el progreso de un título queda una fila (desde, hasta, cuándo);
-- al terminarlo (Visto o Revisto) también, aunque no suba (pasar de Visto a Revisto
-- es haberlo vuelto a ver). Lo que se guarda sin año («∞ Atemporal», visto hace
-- tiempo) no se apunta y borra lo de esa semana de ese título. Quitar episodios el
-- mismo día recorta lo apuntado ese día (deshacer un +1 lo quita del diario).
--
-- Lo lee quien puede ver tu archivo (kiroku_puede_ver), pero la hora solo tú:
-- los demás ven el día. Lo de un título que ya no está en tu archivo no se ve.
--
-- Ejecutar en el SQL Editor ANTES de publicar la web. Tiene que dar `listo = true`.
begin;

create table if not exists public.visionados (
  id        bigint generated always as identity primary key,
  usuario   uuid not null references public.perfiles (id) on delete cascade,
  media_id  integer not null,
  manga     boolean not null default false,
  desde     integer not null default 0 check (desde >= 0),
  hasta     integer not null default 0 check (hasta >= desde),
  termina   boolean not null default false,
  cuando    timestamptz not null default now()
);
create index if not exists visionados_usuario_idx on public.visionados (usuario, cuando desc);
create index if not exists visionados_media_idx on public.visionados (usuario, media_id, cuando desc);
alter table public.visionados enable row level security;
revoke all on public.visionados from anon, authenticated;

-- Lo llama kiroku_guarda antes de guardar (lee cómo estaba cada fila)
create or replace function public.kiroku_apunta_diario(yo uuid, p_filas jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  r       public.entradas;
  viejo   public.entradas;
  habia   boolean;
  manga   boolean;
  total   jsonb;
  tope    integer;
  antes   integer;
  nuevo   integer;
  sube    integer;
  fin     boolean;
  termina boolean;
  puso    boolean := false;
  v_hoy   date := public.kiroku_dia_madrid();
begin
  for r in select * from jsonb_populate_recordset(null::public.entradas, p_filas) loop
    continue when r.media_id is null;
    select * into viejo from public.entradas e where e.id = r.id;
    habia := found;
    continue when habia and viejo.usuario <> yo;
    -- Cambiar a qué título apunta una entrada es una corrección, no haberlo visto
    continue when habia and viejo.media_id is distinct from r.media_id;
    fin := coalesce(r.estado, 'pendiente') in ('visto', 'revisto');
    if fin and r.anio is null then
      -- Atemporal: visto hace tiempo. Lo de esta semana de ese título sobra
      delete from public.visionados v where v.usuario = yo and v.media_id = r.media_id and v.cuando > now() - interval '7 days';
      continue;
    end if;
    manga := coalesce(r.tipo, 'anime') = 'manga';
    total := case when manga then r.media->'chapters' else r.media->'episodes' end;
    tope := case when jsonb_typeof(total) = 'number' then least((total #>> '{}')::numeric, 100000)::integer else 100000 end;
    antes := least(case when habia then coalesce(viejo.progreso, 0) else 0 end, tope);
    nuevo := greatest(least(coalesce(r.progreso, 0), tope), 0);
    if nuevo < antes then
      -- Quitar episodios recorta lo apuntado hoy (y deja de estar terminado)
      delete from public.visionados v where v.usuario = yo and v.media_id = r.media_id
         and (v.cuando at time zone 'Europe/Madrid')::date = v_hoy and v.desde >= nuevo;
      update public.visionados v set hasta = greatest(nuevo, v.desde), termina = v.termina and fin
       where v.usuario = yo and v.media_id = r.media_id and (v.cuando at time zone 'Europe/Madrid')::date = v_hoy and v.hasta > nuevo;
      continue;
    end if;
    if not fin and habia and viejo.estado in ('visto', 'revisto') then
      update public.visionados v set termina = false
       where v.usuario = yo and v.media_id = r.media_id and (v.cuando at time zone 'Europe/Madrid')::date = v_hoy and v.termina;
    end if;
    -- Como mucho 200 de una vez (como el ranking)
    sube := least(nuevo - antes, 200);
    -- Terminar cuenta al llegar a Visto o Revisto; pasar de Visto a Revisto es
    -- haberlo vuelto a ver, y lo demás (Revisto a Visto, Visto con otro año) no
    termina := fin and not (habia and viejo.estado in ('visto', 'revisto')
                            and (viejo.estado = r.estado or r.estado = 'visto'));
    continue when sube <= 0 and not termina;
    insert into public.visionados (usuario, media_id, manga, desde, hasta, termina)
    values (yo, r.media_id, manga, antes, antes + greatest(sube, 0), termina);
    puso := true;
  end loop;
  -- Unas 20 000 filas por persona (años de uso): lo más viejo se va
  if puso then
    delete from public.visionados v where v.usuario = yo and v.id in
      (select w.id from public.visionados w where w.usuario = yo order by w.cuando desc, w.id desc offset 20000);
  end if;
end $$;
revoke all on function public.kiroku_apunta_diario(uuid, jsonb) from public, anon, authenticated;

-- Guardar entradas: lo mismo que antes y, además, el diario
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
  if jsonb_array_length(p_filas) <= 10 then
    perform public.kiroku_cuenta_semana(auth.uid(), p_filas);
    -- 1.0 (C): el diario, con lo de antes de guardar (importar, más de 10, no)
    perform public.kiroku_apunta_diario(auth.uid(), p_filas);
  end if;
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

-- Leer el diario de `p_usuario` desde `p_desde` (como mucho, ~2 años). El día va
-- en hora de Madrid; `cuando` (con la hora) solo en el tuyo.
create or replace function public.kiroku_diario(p_usuario uuid, p_desde date)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'dia', (v.cuando at time zone 'Europe/Madrid')::date, 'media_id', v.media_id, 'manga', v.manga,
           'desde', v.desde, 'hasta', v.hasta, 'termina', v.termina)
         || case when p_usuario = auth.uid() then jsonb_build_object('cuando', v.cuando) else '{}'::jsonb end
         order by v.cuando, v.id), '[]'::jsonb)
    from public.visionados v
   where public.kiroku_puede_ver(p_usuario) and v.usuario = p_usuario
     and v.cuando >= (greatest(coalesce(p_desde, current_date), current_date - 800))::timestamp at time zone 'Europe/Madrid'
     and exists (select 1 from public.entradas e where e.usuario = v.usuario and e.media_id = v.media_id);
$$;
revoke all on function public.kiroku_diario(uuid, date) from public, anon;
grant execute on function public.kiroku_diario(uuid, date) to authenticated;

select to_regclass('public.visionados') is not null
   and position('kiroku_apunta_diario' in pg_get_functiondef('public.kiroku_guarda(jsonb)'::regprocedure)) > 0
   and to_regprocedure('public.kiroku_diario(uuid, date)') is not null as listo;

commit;
