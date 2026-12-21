begin;

-- ── 1.0 (Z): los logros de lo nuevo ─────────────────────────────────────────
-- «Diario de a bordo» (primera nota por episodio), «Eco» (primera reacción) y
-- «Constancia» (4 semanas seguidas en el diario): los calcula la web y se guardan
-- en `logros` como los demás. Aquí solo sube el techo de tickets de 65 a 68
-- logros (1 ticket por logro), o la web contaría 3 tickets que la base no deja usar.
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
  -- terminados), 1 por logro (68 como mucho; 1.0: «Palabra cumplida», y «Diario de a bordo», «Eco» y «Constancia»), 1 por cada 10 notas y el calendario
  select least(1000000, 2 * floor(sqrt(s.xp / 25)) + 2 * s.terminados + ceil(1.5 * s.terminados) + 68 + floor(s.notas / 10) + 10
         + coalesce((select canjeados + 3 * cardinality(premios) + misiones + regalos + cal_tickets + invitaciones + adviento_tickets + extra_tickets
                       from public.gacha where usuario = quien), 0))::integer
    from s;
$$;
revoke all on function public.kiroku_techo_tickets(uuid) from public, anon, authenticated;

select position('+ 68 +' in pg_get_functiondef('public.kiroku_techo_tickets(uuid)'::regprocedure)) > 0 as listo;

commit;
