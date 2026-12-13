-- ============================================================================
-- KIROKU 記録 — Ko-fi: el pago de prueba se apunta aparte (sin sumar)
--
-- Se puede ejecutar más de una vez. Va después de 2026-12-17-apoyo.sql.
--
-- Antes, el pago de prueba del panel de Ko-fi se descartaba sin dejar rastro,
-- y no había forma de saber si el webhook llegaba y el token cuadraba. Ahora
-- se apunta con tipo «Prueba» (no cuenta en el total) y kiroku_apoyo dice
-- cuántas pruebas han llegado y cuándo llegó el último aviso.
-- ============================================================================
begin;

create or replace function public.kiroku_kofi(p_token text, p_datos jsonb)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v_id text := left(coalesce(nullif(p_datos->>'kofi_transaction_id', ''), p_datos->>'message_id'), 100);
  can numeric;
  cuando timestamptz;
  prueba boolean;
begin
  if not exists (select 1 from public.apoyo_ajustes
                 where token_sha = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')) then
    raise exception 'kiroku_kofi: token';
  end if;
  if v_id is null then raise exception 'kiroku_kofi: sin id'; end if;
  -- El pago de prueba del panel de Ko-fi: se apunta como «Prueba», que no
  -- suma, con su message_id (cada prueba trae uno)
  prueba := v_id = '00000000-1111-2222-3333-444444444444';
  if prueba then v_id := left('prueba-' || coalesce(nullif(p_datos->>'message_id', ''), md5(random()::text)), 100); end if;
  begin can := (p_datos->>'amount')::numeric; exception when others then raise exception 'kiroku_kofi: cantidad'; end;
  begin cuando := coalesce((p_datos->>'timestamp')::timestamptz, now()); exception when others then cuando := now(); end;
  insert into public.apoyo (id, cantidad, moneda, tipo, creado)
  values (v_id, can, upper(coalesce(p_datos->>'currency', 'EUR')),
          case when prueba then 'Prueba' else left(coalesce(p_datos->>'type', 'Donation'), 40) end, least(cuando, now()))
  on conflict (id) do nothing;
  return case when prueba then 'prueba' else 'ok' end;
end $$;
revoke all on function public.kiroku_kofi(text, jsonb) from public, anon, authenticated;
grant execute on function public.kiroku_kofi(text, jsonb) to anon;

create or replace function public.kiroku_apoyo()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'total', coalesce(sum(cantidad) filter (where moneda = 'EUR' and tipo in ('Donation', 'Subscription')), 0),
    'pagos', count(*) filter (where moneda = 'EUR' and tipo in ('Donation', 'Subscription')),
    'ultimo', max(creado) filter (where tipo in ('Donation', 'Subscription')),
    'pruebas', count(*) filter (where tipo = 'Prueba'),
    'ultimo_aviso', max(creado) filter (where id <> 'previo-2026-12-13'))
  from public.apoyo
$$;
revoke all on function public.kiroku_apoyo() from public, anon, authenticated;
grant execute on function public.kiroku_apoyo() to anon, authenticated;

commit;

-- Tiene que salir «true»
select kiroku_apoyo() ? 'pruebas' as listo;
