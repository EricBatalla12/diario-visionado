-- ── Cerrar el sorteo viejo del Gacha ─────────────────────────────────────────
-- Segunda parte de 2027-01-04-gacha-servidor.sql. Desde aquí nadie puede decirle a la
-- base qué carta le ha salido, y un set se cobra solo si lo tienes entero.
-- Ejecutar DESPUÉS de publicar la web nueva, con el pozo ya relleno (Admin → Uso lo
-- dice) y cuando casi todos tengan la versión nueva: a quien siga con la vieja abierta
-- le fallará invocar hasta que recargue. Si el pozo está vacío, no hace nada y avisa.
begin;

do $$ begin
  if (select completo from public.gacha_estado) is null then
    raise exception 'El pozo del Gacha está sin rellenar: entra en KIROKU con tu cuenta, espera a que Admin → Uso diga que está listo y vuelve a ejecutar esto.';
  end if;
end $$;

-- Siguen existiendo por dentro (las usan kiroku_tira y kiroku_adviento_abre)
revoke all on function public.kiroku_invoca(text, jsonb, date) from public, anon, authenticated;
revoke all on function public.kiroku_adviento(date, jsonb) from public, anon, authenticated;

create or replace function public.kiroku_premio(p_set text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  yo  uuid := auth.uid();
  est public.gacha;
begin
  if yo is null or not exists (select 1 from public.perfiles where id = yo) then
    raise exception 'kiroku_gacha_sesion: hace falta un perfil';
  end if;
  -- Solo los sets que existen (SETS en web/js/gacha.js): al añadir uno allí, hay que añadirlo aquí
  if p_set is null or not (p_set in ('leyendas', 'ghibli', 'noventa', 'dosmil', 'pelis', 'mecha', 'deporte', 'terror', 'romance',
       'mente', 'isekai', 'invierno', 'leyendas-m', 'manhwa', 'manhua', 'clasicos-m', 'seinen', 'terror-m', 'romance-m', 'deporte-m', 'mente-m', 'risa-m')
       or (p_set ~ '^temporada-(winter|spring|summer|fall)-20[0-9]{2}$'
           and right(p_set, 4)::integer between 2026 and extract(year from now())::integer + 1)) then
    raise exception 'kiroku_gacha_set: set no válido';
  end if;
  -- Completo de verdad: todas las del set, como está en la base
  if not exists (select 1 from public.gacha_sets where set_id = p_set) then raise exception 'kiroku_gacha_vacio: ese set se está preparando'; end if;
  if exists (select 1 from public.gacha_sets s where s.set_id = p_set
              and not exists (select 1 from public.cartas c where c.usuario = yo and c.media_id = s.media_id)) then
    raise exception 'kiroku_gacha_set: te faltan cartas';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('kiroku_gacha:' || yo::text, 0));
  insert into public.gacha (usuario) values (yo) on conflict (usuario) do nothing;
  update public.gacha set premios = premios || p_set, editado = now()
   where usuario = yo and not (p_set = any (premios))
  returning * into est;
  if not found then select * into est from public.gacha where usuario = yo; end if;
  return to_jsonb(est);
end $$;

select not has_function_privilege('authenticated', 'public.kiroku_invoca(text, jsonb, date)', 'execute')
   and not has_function_privilege('authenticated', 'public.kiroku_adviento(date, jsonb)', 'execute')
   and has_function_privilege('authenticated', 'public.kiroku_tira(text, integer, text, date)', 'execute')
   and position('gacha_sets' in pg_get_functiondef('public.kiroku_premio(text)'::regprocedure)) > 0 as listo;

commit;
