begin;

-- ── 1.0: el regalo de la beta y «Fundador» (M y Z) ─────────────────────────
-- Ver el bloque «Regalos» de esquema.sql. Además, el techo de tickets pasa de
-- 64 a 65 logros (el del reto del año, «Palabra cumplida»).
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
  -- terminados), 1 por logro (65 como mucho; 1.0: «Palabra cumplida»), 1 por cada 10 notas y el calendario
  select least(1000000, 2 * floor(sqrt(s.xp / 25)) + 2 * s.terminados + ceil(1.5 * s.terminados) + 65 + floor(s.notas / 10) + 10
         + coalesce((select canjeados + 3 * cardinality(premios) + misiones + regalos + cal_tickets + invitaciones + adviento_tickets + extra_tickets
                       from public.gacha where usuario = quien), 0))::integer
    from s;
$$;

-- ── Regalos: el de la beta y los que vengan (2026-12-31-obsequios.sql) ──────
-- Una fila por regalo y persona; `cobrado` vacío = por cobrar. El de la beta
-- (10 tickets) es para las cuentas creadas hasta el 21-12-2026, el día que
-- salió la 1.0 (hora de Madrid): lo apunta kiroku_obsequios al llamarla, así
-- que la migración no mete filas. Los tickets van a gacha.extra_tickets (con
-- los de votar y el aniversario, ya en el techo). La insignia «Fundador» sale
-- de la misma fecha de alta (perfiles.creado, que nadie puede cambiar).
create table if not exists public.obsequios (
  usuario uuid not null references public.perfiles (id) on delete cascade,
  motivo  text not null check (motivo ~ '^[a-z0-9-]{2,30}$'),
  tickets integer not null check (tickets between 0 and 100),
  creado  timestamptz not null default now(),
  cobrado timestamptz,
  primary key (usuario, motivo)
);
alter table public.obsequios enable row level security;
revoke all on public.obsequios from public, anon, authenticated;

create or replace function public.kiroku_obsequios()
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  yo     uuid := auth.uid();
  alta   timestamptz;
  corte  constant timestamptz := timestamptz '2026-12-22 00:00:00 Europe/Madrid';
  l      jsonb;
  total  integer;
begin
  select creado into alta from public.perfiles where id = yo;
  if yo is null or alta is null then raise exception 'kiroku_obsequios: hace falta un perfil' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('kiroku_gacha:' || yo::text, 0));
  if alta < corte then
    insert into public.obsequios (usuario, motivo, tickets) values (yo, 'beta', 10) on conflict do nothing;
  end if;
  with c as (
    update public.obsequios set cobrado = now() where usuario = yo and cobrado is null returning motivo, tickets
  )
  select coalesce(jsonb_agg(jsonb_build_object('motivo', motivo, 'tickets', tickets) order by motivo), '[]'::jsonb), coalesce(sum(tickets), 0)::integer
    into l, total from c;
  if total > 0 then
    insert into public.gacha (usuario) values (yo) on conflict (usuario) do nothing;
    update public.gacha set extra_tickets = least(100000, extra_tickets + total), editado = now() where usuario = yo;
  end if;
  return jsonb_build_object('nuevos', l, 'tickets', total, 'fundador', alta < corte);
end;
$$;
revoke all on function public.kiroku_obsequios() from public, anon;
grant execute on function public.kiroku_obsequios() to authenticated;

select position('+ 65 +' in pg_get_functiondef('public.kiroku_techo_tickets(uuid)'::regprocedure)) > 0
   and to_regclass('public.obsequios') is not null
   and to_regprocedure('public.kiroku_obsequios()') is not null as listo;

commit;
