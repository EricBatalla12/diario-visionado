-- ============================================================================
-- KIROKU 記録 — Lo recaudado en Ko-fi, solo (Apoyar)
--
-- Se ejecuta ANTES de publicar la web que lo usa y se puede ejecutar más de
-- una vez. La web de antes sigue funcionando con ella puesta.
--
-- Qué hace (Eric, 13-12: «publica y automatiza»): hasta ahora, lo recaudado
-- se escribía a mano en config.js. Ahora Ko-fi avisa de cada pago (webhook) a
-- /api/kofi, el Worker de Cloudflare lo pasa a kiroku_kofi y la página Apoyar
-- lee el total con kiroku_apoyo.
--   · Tabla apoyo: un pago por fila (id de Ko-fi, cantidad, moneda, tipo y
--     fecha). Ni nombre, ni correo, ni mensaje: no hacen falta.
--   · Tabla apoyo_ajustes: la huella (sha256) del «Verification Token» del
--     webhook de Ko-fi. Sin ella, kiroku_kofi no apunta nada.
--   · Nadie lee ni escribe las dos tablas directamente.
--
-- DESPUÉS de ejecutarla, una vez: poner el token de Ko-fi (Ko-fi → Settings
-- → More → API → Webhooks → Advanced → Verification Token) cambiando
-- PEGA_AQUI_EL_TOKEN en esta línea y ejecutándola sola:
--
--   insert into public.apoyo_ajustes (token_sha) values (encode(sha256(convert_to('PEGA_AQUI_EL_TOKEN', 'UTF8')), 'hex'))
--   on conflict (id) do update set token_sha = excluded.token_sha;
-- ============================================================================
begin;

create table if not exists public.apoyo (
  id       text primary key check (char_length(id) between 1 and 100),
  cantidad numeric(10, 2) not null check (cantidad > 0 and cantidad < 100000),
  moneda   text not null check (moneda ~ '^[A-Z]{3}$'),
  tipo     text not null default 'Donation' check (char_length(tipo) <= 40),
  creado   timestamptz not null default now()
);
alter table public.apoyo enable row level security;
revoke all on public.apoyo from anon, authenticated;

create table if not exists public.apoyo_ajustes (
  id        boolean primary key default true check (id),
  token_sha text not null check (token_sha ~ '^[0-9a-f]{64}$')
);
alter table public.apoyo_ajustes enable row level security;
revoke all on public.apoyo_ajustes from anon, authenticated;

-- El euro de Zehro (13-12) llegó antes del webhook
insert into public.apoyo (id, cantidad, moneda, tipo, creado)
values ('previo-2026-12-13', 1, 'EUR', 'Donation', '2026-12-13 01:00+01')
on conflict (id) do nothing;

-- La llama el Worker con lo que manda Ko-fi. Solo apunta si el token cuadra;
-- el mismo pago dos veces (Ko-fi reintenta con el mismo) se apunta una.
create or replace function public.kiroku_kofi(p_token text, p_datos jsonb)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v_id text := left(coalesce(nullif(p_datos->>'kofi_transaction_id', ''), p_datos->>'message_id'), 100);
  can numeric;
  cuando timestamptz;
begin
  if not exists (select 1 from public.apoyo_ajustes
                 where token_sha = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')) then
    raise exception 'kiroku_kofi: token';
  end if;
  if v_id is null then raise exception 'kiroku_kofi: sin id'; end if;
  -- El pago de prueba del panel de Ko-fi
  if v_id = '00000000-1111-2222-3333-444444444444' then return 'prueba'; end if;
  begin can := (p_datos->>'amount')::numeric; exception when others then raise exception 'kiroku_kofi: cantidad'; end;
  begin cuando := coalesce((p_datos->>'timestamp')::timestamptz, now()); exception when others then cuando := now(); end;
  insert into public.apoyo (id, cantidad, moneda, tipo, creado)
  values (v_id, can, upper(coalesce(p_datos->>'currency', 'EUR')), left(coalesce(p_datos->>'type', 'Donation'), 40), least(cuando, now()))
  on conflict (id) do nothing;
  return 'ok';
end $$;
revoke all on function public.kiroku_kofi(text, jsonb) from public, anon, authenticated;
grant execute on function public.kiroku_kofi(text, jsonb) to anon;

-- Lo que enseña Apoyar: el total en euros de propinas y cuotas (las ventas de
-- la tienda o encargos, si algún día los hay, no cuentan). Lo puede ver
-- cualquiera, también sin sesión.
create or replace function public.kiroku_apoyo()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'total', coalesce(sum(cantidad) filter (where moneda = 'EUR'), 0),
    'pagos', count(*) filter (where moneda = 'EUR'),
    'ultimo', max(creado))
  from public.apoyo
  where tipo in ('Donation', 'Subscription')
$$;
revoke all on function public.kiroku_apoyo() from public, anon, authenticated;
grant execute on function public.kiroku_apoyo() to anon, authenticated;

commit;

-- Tiene que salir «true»
select exists (select 1 from pg_proc where proname = 'kiroku_kofi')
   and exists (select 1 from pg_proc where proname = 'kiroku_apoyo')
   and (select (kiroku_apoyo()->>'total')::numeric >= 1) as listo;
