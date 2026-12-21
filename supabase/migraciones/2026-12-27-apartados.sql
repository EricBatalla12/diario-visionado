-- ── Nota por apartados (1.0, H) ─────────────────────────────────────────────
-- Columna `entradas.apartados` (jsonb): Historia, Animación, Música, Personajes y
-- Disfrute, de 0 a 10, o null. La lee quien puede leer la nota (va en entradas_ver,
-- al final). kiroku_guarda la guarda; una web de antes no manda la clave y la deja
-- como estaba. Se puede ejecutar dos veces.
begin;

-- 1.0 (H, nota por apartados): Historia, Animación, Música, Personajes y Disfrute,
-- de 0 a 10. Null = sin apartados. Lo leen los mismos que la nota.
create or replace function public.kiroku_apartados_validos(a jsonb)
returns boolean
language sql immutable set search_path = public
as $$
  select a is null or (jsonb_typeof(a) = 'object' and not exists (
    select 1 from jsonb_each(a) x
     where x.key not in ('historia', 'animacion', 'musica', 'personajes', 'disfrute')
        or jsonb_typeof(x.value) <> 'number'
        or (x.value)::text::numeric not between 0 and 10
        or (x.value)::text::numeric * 10 <> round((x.value)::text::numeric * 10)))
$$;
revoke all on function public.kiroku_apartados_validos(jsonb) from public, anon, authenticated;
grant execute on function public.kiroku_apartados_validos(jsonb) to authenticated;
alter table public.entradas add column if not exists apartados jsonb;
do $$ begin
  alter table public.entradas add constraint entradas_apartados_check check (public.kiroku_apartados_validos(apartados));
exception when duplicate_object then null; end $$;

create or replace view public.entradas_ver with (security_barrier = true) as
  select e.id, e.usuario, e.media_id, e.media, e.titulo, e.tipo, e.estado, e.nota,
         case when e.usuario = auth.uid() then e.comentario
              when not e.oculto and e.usuario in (select public.kiroku_comentarios_visibles()) then e.comentario
              else '' end as comentario,
         case when e.usuario = auth.uid() then e.oculto else false end as oculto,
         e.progreso, e.anio, e.mes, e.generos, e.recomendado_por, e.creado, e.editado,
         -- 1.0 (D): al final (una vista solo admite columnas nuevas detrás)
         e.solo_yo,
         e.apartados   -- 1.0 (H)
    from public.entradas e
   where e.usuario in (select public.kiroku_visibles()) and (not e.solo_yo or e.usuario = auth.uid());
revoke all on public.entradas_ver from public, anon, authenticated;
grant select on public.entradas_ver to authenticated;

-- Guardar (con «apartados»)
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
    insert into public.entradas as e (id, usuario, media_id, media, titulo, tipo, estado, nota, comentario, progreso, anio, mes, generos, recomendado_por, creado, solo_yo, apartados)
    select coalesce(r.id, gen_random_uuid()), auth.uid(), r.media_id, r.media, r.titulo, coalesce(r.tipo, 'anime'), coalesce(r.estado, 'pendiente'),
           r.nota, coalesce(r.comentario, ''), coalesce(r.progreso, 0), r.anio, r.mes, coalesce(r.generos, '{}'), r.recomendado_por, coalesce(r.creado, now()),
           coalesce(r.solo_yo, false), r.apartados
      from r
    on conflict (id) do update set
      media_id = excluded.media_id, media = excluded.media, titulo = excluded.titulo, tipo = excluded.tipo, estado = excluded.estado,
      nota = excluded.nota, comentario = excluded.comentario, progreso = excluded.progreso, anio = excluded.anio, mes = excluded.mes,
      generos = excluded.generos, recomendado_por = excluded.recomendado_por, creado = excluded.creado,
      -- 1.0 (D): una web de antes no manda «solo_yo»: entonces se queda como estaba
      solo_yo = coalesce((select x.solo_yo from r x where x.id = e.id limit 1), e.solo_yo),
      -- 1.0 (H): igual con los apartados, pero aquí null también vale (quitarlos): se mira si viene la clave
      apartados = case when exists (select 1 from jsonb_array_elements(p_filas) f where f->>'id' = e.id::text and f ? 'apartados')
                       then excluded.apartados else e.apartados end
      where e.usuario = auth.uid()
    returning e.id, e.editado
  )
  select puestas.id, puestas.editado from puestas;
end $$;
revoke all on function public.kiroku_guarda(jsonb) from public, anon;
grant execute on function public.kiroku_guarda(jsonb) to authenticated;

select exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'entradas' and column_name = 'apartados')
   and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'entradas_ver' and column_name = 'apartados')
   and exists (select 1 from pg_constraint where conname = 'entradas_apartados_check')
   and pg_get_functiondef('public.kiroku_guarda(jsonb)'::regprocedure) like '%apartados%' as listo;

commit;
