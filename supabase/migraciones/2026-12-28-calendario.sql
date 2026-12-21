begin;

-- ── Calendario en el móvil (1.0, E) ─────────────────────────────────────────
-- Un enlace secreto (/api/cal/<token>.ics) para suscribirse desde Google Calendar
-- o el iPhone: los próximos episodios de lo que tienes en Viendo. Se guarda solo la
-- huella del token (como con Ko-fi): el enlace se enseña una vez, al crearlo.
-- Cambiarlo invalida el de antes; quitarlo, también. Lo lee el Worker con la clave
-- pública (kiroku_ics), que solo da id y título de lo que está en Viendo.
create table if not exists public.calendarios (
  usuario   uuid primary key references public.perfiles (id) on delete cascade,
  token_sha text not null unique check (token_sha ~ '^[0-9a-f]{64}$'),
  creado    timestamptz not null default now(),
  usado     timestamptz
);
alter table public.calendarios enable row level security;
revoke all on public.calendarios from public, anon, authenticated;

-- Crear (o cambiar) tu enlace: devuelve el token, que no se guarda
create or replace function public.kiroku_cal_crea()
returns text
language plpgsql security definer set search_path = public
as $$
declare t text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
begin
  if auth.uid() is null or not exists (select 1 from public.perfiles where id = auth.uid()) then
    raise exception 'kiroku_cal: hace falta un perfil' using errcode = '42501';
  end if;
  insert into public.calendarios (usuario, token_sha) values (auth.uid(), encode(sha256(convert_to(t, 'UTF8')), 'hex'))
  on conflict (usuario) do update set token_sha = excluded.token_sha, creado = now(), usado = null;
  return t;
end $$;
revoke all on function public.kiroku_cal_crea() from public, anon;
grant execute on function public.kiroku_cal_crea() to authenticated;

create or replace function public.kiroku_cal_quita()
returns void
language sql security definer set search_path = public
as $$ delete from public.calendarios where usuario = auth.uid() $$;
revoke all on function public.kiroku_cal_quita() from public, anon;
grant execute on function public.kiroku_cal_quita() to authenticated;

-- Si tienes enlace: cuándo lo creaste y cuándo lo pidió tu calendario por última vez
create or replace function public.kiroku_cal_estado()
returns table (creado timestamptz, usado timestamptz)
language sql stable security definer set search_path = public
as $$ select c.creado, c.usado from public.calendarios c where c.usuario = auth.uid() $$;
revoke all on function public.kiroku_cal_estado() from public, anon;
grant execute on function public.kiroku_cal_estado() to authenticated;

-- La del Worker: con el token, lo que tiene en Viendo (anime y pelis, con id de
-- AniList; 100 como mucho). Token malo: error «kiroku_ics: token».
create or replace function public.kiroku_ics(p_token text)
returns table (media_id integer, titulo text)
language plpgsql security definer set search_path = public
as $$
declare v uuid;
begin
  select c.usuario into v from public.calendarios c
   where c.token_sha = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex');
  if v is null then raise exception 'kiroku_ics: token'; end if;
  -- (una escritura por hora como mucho)
  update public.calendarios c set usado = now() where c.usuario = v and (c.usado is null or c.usado < now() - interval '1 hour');
  return query
    select e.media_id, e.titulo from public.entradas e
     where e.usuario = v and e.estado = 'viendo' and e.media_id is not null and e.tipo <> 'manga'
     order by e.editado desc nulls last limit 100;
end $$;
revoke all on function public.kiroku_ics(text) from public;
grant execute on function public.kiroku_ics(text) to anon, authenticated;

select exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'calendarios')
   and to_regprocedure('public.kiroku_ics(text)') is not null
   and to_regprocedure('public.kiroku_cal_crea()') is not null
   and to_regprocedure('public.kiroku_cal_quita()') is not null
   and to_regprocedure('public.kiroku_cal_estado()') is not null as listo;

commit;
