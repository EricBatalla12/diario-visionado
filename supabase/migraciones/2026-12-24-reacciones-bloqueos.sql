-- 1.0 (F y H-bloquear): reacciones con emoji a lo que termina otro, y bloquear.
-- Van juntas porque bloquear tiene que tapar también las reacciones (y las notas).
--
-- BLOQUEAR. Si A bloquea a B (o B a A), ninguno de los dos ve al otro: ni su
-- perfil (Gente, el directorio, visitarlo), ni su archivo, actividad, ranking,
-- comentarios, me gusta, notas, diario ni reacciones; ni le puede pedir amistad,
-- recomendarle, regalarle ni proponerle un intercambio. Va dentro de las reglas
-- de siempre (kiroku_visibles, kiroku_puede_ver, kiroku_acepta_recos…), así que
-- todo lo que ya las usaba queda tapado sin tocarlo. Bloquear borra la amistad,
-- lo pendiente entre los dos (recomendaciones, con su regalo de vuelta;
-- intercambios), los permisos y los me gusta y reacciones de uno al otro. Al admin
-- no se le puede bloquear (tiene que poder moderar). Como mucho, 500.
--
-- REACCIONES. Cinco fijas (fuego, llora, risa, susto, amor), una por persona y
-- entrada, a algo que otro ha terminado (Visto o Revisto) y cuyo archivo puedes
-- ver. Sin lectura directa: se leen con kiroku_reacciones (cuántas de cada una y
-- la tuya; quién, solo en lo tuyo) y kiroku_reacciones_nuevas (para el aviso).
-- Si la entrada deja de estar terminada, se borran.
--
-- Se puede ejecutar más de una vez.

-- ── Bloqueos ───────────────────────────────────────────────────────────────
create table if not exists public.bloqueos (
  quien    uuid not null references public.perfiles (id) on delete cascade,
  a_quien  uuid not null references public.perfiles (id) on delete cascade,
  creado   timestamptz not null default now(),
  primary key (quien, a_quien),
  check (quien <> a_quien)
);
create index if not exists bloqueos_a_quien_idx on public.bloqueos (a_quien);
alter table public.bloqueos enable row level security;
revoke all on public.bloqueos from anon, authenticated;

-- ¿Hay un bloqueo entre los dos, en cualquier sentido?
create or replace function public.kiroku_bloqueo(a uuid, b uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.bloqueos where (quien = a and a_quien = b) or (quien = b and a_quien = a));
$$;
revoke all on function public.kiroku_bloqueo(uuid, uuid) from public, anon, authenticated;

-- Con quién tienes un bloqueo tú, en cualquier sentido (lo usa la regla de
-- perfiles, que va con los permisos de quien lee y no puede leer bloqueos)
create or replace function public.kiroku_con_bloqueo()
returns setof uuid
language sql stable security definer set search_path = public
as $$
  select a_quien from public.bloqueos where quien = auth.uid()
  union
  select quien from public.bloqueos where a_quien = auth.uid();
$$;
revoke all on function public.kiroku_con_bloqueo() from public, anon;
grant execute on function public.kiroku_con_bloqueo() to authenticated;

-- Los perfiles: todos los que tienen sesión, salvo los que tienen un bloqueo contigo
drop policy if exists "perfiles: leer con sesión" on public.perfiles;
create policy "perfiles: leer con sesión" on public.perfiles
  for select to authenticated using (id = (select auth.uid()) or id not in (select public.kiroku_con_bloqueo()));

create or replace function public.kiroku_puede_ver(objetivo uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select auth.uid() is not null and (objetivo = auth.uid() or (not public.kiroku_bloqueo(objetivo, auth.uid()) and coalesce(
    (select case p.ve_archivo
              when 'todos' then true
              when 'amigos' then public.kiroku_son_amigos(objetivo, auth.uid())
                              or exists (select 1 from public.permisos where dueno = objetivo and invitado = auth.uid())
              else false end
       from public.perfiles p where p.id = objetivo), false)));
$$;
revoke all on function public.kiroku_puede_ver(uuid) from public, anon;
grant execute on function public.kiroku_puede_ver(uuid) to authenticated;

create or replace function public.kiroku_visibles()
returns setof uuid
language sql stable security definer set search_path = public
as $$
  select p.id from public.perfiles p
   where auth.uid() is not null
     and (p.id = auth.uid() or (
          not exists (select 1 from public.bloqueos b where (b.quien = auth.uid() and b.a_quien = p.id) or (b.quien = p.id and b.a_quien = auth.uid()))
          and (p.ve_archivo = 'todos'
               or (p.ve_archivo = 'amigos' and (
                     exists (select 1 from public.amistades a where a.aceptada is not null
                               and ((a.de = p.id and a.para = auth.uid()) or (a.para = p.id and a.de = auth.uid())))
                     or exists (select 1 from public.permisos q where q.dueno = p.id and q.invitado = auth.uid()))))));
$$;
revoke all on function public.kiroku_visibles() from public, anon;
grant execute on function public.kiroku_visibles() to authenticated;

create or replace function public.kiroku_acepta_recos(receptor uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select receptor <> auth.uid() and not public.kiroku_baneado(auth.uid()) and not public.kiroku_bloqueo(receptor, auth.uid()) and coalesce(
    (select case p.recibe_recos
              when 'todos' then true
              when 'amigos' then public.kiroku_son_amigos(receptor, auth.uid())
                              or exists (select 1 from public.permisos_reco r where r.dueno = receptor and r.autorizado = auth.uid())
              when 'lista' then public.kiroku_son_amigos(receptor, auth.uid())
                              or exists (select 1 from public.permisos_reco r where r.dueno = receptor and r.autorizado = auth.uid())
              else false end
       from public.perfiles p where p.id = receptor),
    false);
$$;
revoke all on function public.kiroku_acepta_recos(uuid) from public, anon;
grant execute on function public.kiroku_acepta_recos(uuid) to authenticated;

create or replace function public.kiroku_ve_fotos(dueno uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select auth.uid() is not null and dueno is not null and (dueno = auth.uid() or (not public.kiroku_bloqueo(dueno, auth.uid()) and coalesce(
    (select case p.fotos_ve
              when 'todos' then true
              when 'amigos' then public.kiroku_son_amigos(dueno, auth.uid())
                              or exists (select 1 from public.permisos q where q.dueno = kiroku_ve_fotos.dueno and q.invitado = auth.uid())
              when 'archivo' then public.kiroku_puede_ver(dueno)
              else false end
       from public.perfiles p where p.id = dueno), false)));
$$;
revoke all on function public.kiroku_ve_fotos(uuid) from public, anon;
grant execute on function public.kiroku_ve_fotos(uuid) to authenticated;

create or replace function public.kiroku_zona_lee(dueno uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.funciones where usuario = auth.uid() and funcion = 'adulto')
     and (dueno = auth.uid()
          or (exists (select 1 from public.funciones where usuario = dueno and funcion = 'adulto')
              and not public.kiroku_bloqueo(dueno, auth.uid())
              and exists (select 1 from public.adulto_permisos where adulto_permisos.dueno = kiroku_zona_lee.dueno
                                                                  and invitado = auth.uid())))
$$;
revoke all on function public.kiroku_zona_lee(uuid) from public, anon;
grant execute on function public.kiroku_zona_lee(uuid) to authenticated;

-- Pedir amistad: como antes, y nada si hay un bloqueo
create or replace function public.kiroku_pide_amistad(p_para uuid)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  yo uuid := auth.uid();
  f public.amistades;
begin
  if yo is null or not exists (select 1 from public.perfiles where id = yo) then
    raise exception 'kiroku_amistad_sesion: hace falta un perfil';
  end if;
  if p_para is null or p_para = yo or not exists (select 1 from public.perfiles where id = p_para) or public.kiroku_bloqueo(yo, p_para) then
    raise exception 'kiroku_amistad_quien: ese operador no existe';
  end if;
  if public.kiroku_baneado(yo) then raise exception 'kiroku_baneado: estás baneado'; end if;
  perform pg_advisory_xact_lock(hashtextextended('kiroku_amistad:' || least(yo, p_para)::text || greatest(yo, p_para)::text, 0));
  select * into f from public.amistades where (de = yo and para = p_para) or (de = p_para and para = yo);
  if found then
    if f.aceptada is not null then return 'amigos'; end if;
    if f.de = yo then return 'pedida'; end if;
    update public.amistades set aceptada = now() where de = p_para and para = yo;
    return 'amigos';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('kiroku_amistad_tope:' || yo::text, 0));
  if (select count(*) from public.amistades where de = yo and aceptada is null) >= 50 then
    raise exception 'kiroku_amistad_tope: 50 solicitudes sin responder';
  end if;
  if (select count(*) from public.amistades where (de = yo or para = yo) and aceptada is not null) >= 500 then
    raise exception 'kiroku_amistad_max: 500 amigos';
  end if;
  insert into public.amistades (de, para) values (yo, p_para);
  return 'pedida';
end $$;
revoke all on function public.kiroku_pide_amistad(uuid) from public, anon;
grant execute on function public.kiroku_pide_amistad(uuid) to authenticated;

-- ── Reacciones ─────────────────────────────────────────────────────────────
create table if not exists public.reacciones (
  entrada  uuid not null references public.entradas (id) on delete cascade,
  usuario  uuid not null references public.perfiles (id) on delete cascade,
  dueno    uuid not null references public.perfiles (id) on delete cascade,
  emoji    text not null check (emoji in ('fuego', 'llora', 'risa', 'susto', 'amor')),
  creado   timestamptz not null default now(),
  primary key (entrada, usuario),
  check (usuario <> dueno)
);
create index if not exists reacciones_dueno_idx on public.reacciones (dueno, creado desc);
create index if not exists reacciones_usuario_idx on public.reacciones (usuario);
alter table public.reacciones enable row level security;
revoke all on public.reacciones from anon, authenticated;

-- Si deja de estar terminado (o el título cambia), sus reacciones se van
create or replace function public.kiroku_reacciones_limpia()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if (old.estado in ('visto', 'revisto') and new.estado not in ('visto', 'revisto')) or new.media_id is distinct from old.media_id then
    delete from public.reacciones where entrada = new.id;
  end if;
  return null;
end $$;
revoke all on function public.kiroku_reacciones_limpia() from public, anon, authenticated;
drop trigger if exists entradas_reacciones on public.entradas;
create trigger entradas_reacciones after update on public.entradas
  for each row execute function public.kiroku_reacciones_limpia();

-- Reaccionar (p_emoji null = quitar la tuya). Devuelve 'puesta' o 'quitada'.
create or replace function public.kiroku_reacciona(p_entrada uuid, p_emoji text)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  yo uuid := auth.uid();
  e  public.entradas;
begin
  if yo is null or not exists (select 1 from public.perfiles where id = yo) then raise exception 'kiroku_reac_sesion: hace falta un perfil'; end if;
  if p_emoji is null then
    delete from public.reacciones where entrada = p_entrada and usuario = yo;
    return 'quitada';
  end if;
  if public.kiroku_baneado(yo) then raise exception 'kiroku_baneado: estás baneado'; end if;
  if p_emoji not in ('fuego', 'llora', 'risa', 'susto', 'amor') then raise exception 'kiroku_reac_emoji: esa reacción no existe'; end if;
  select * into e from public.entradas where id = p_entrada;
  if not found or e.usuario = yo or e.estado not in ('visto', 'revisto') or e.usuario not in (select public.kiroku_visibles()) then
    raise exception 'kiroku_reac_falta: eso ya no se puede ver';
  end if;
  insert into public.reacciones (entrada, usuario, dueno, emoji) values (e.id, yo, e.usuario, p_emoji)
  on conflict (entrada, usuario) do update set emoji = excluded.emoji, creado = now();
  return 'puesta';
end $$;
revoke all on function public.kiroku_reacciona(uuid, text) from public, anon;
grant execute on function public.kiroku_reacciona(uuid, text) to authenticated;

-- Las de unas entradas (como mucho 200) que puedes ver: cuántas de cada una y la
-- tuya; en las tuyas, además, quién. Sin las de quien tiene un bloqueo contigo.
create or replace function public.kiroku_reacciones(p_entradas uuid[])
returns jsonb
language sql stable security definer set search_path = public
as $$
  with e as (
    select x.id, x.usuario from public.entradas x
     where x.id = any (p_entradas[1:200]) and x.usuario in (select public.kiroku_visibles())
  ), r as (
    select r.*, e.usuario = auth.uid() as mia from public.reacciones r join e on e.id = r.entrada
     where not public.kiroku_bloqueo(r.usuario, auth.uid())
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'entrada', e.id,
    'cuenta', (select coalesce(jsonb_object_agg(c.emoji, c.n), '{}'::jsonb) from (select emoji, count(*) as n from r where r.entrada = e.id group by emoji) c),
    'mia', (select r.emoji from r where r.entrada = e.id and r.usuario = auth.uid()),
    'quien', case when e.usuario = auth.uid() then (select coalesce(jsonb_agg(jsonb_build_object('emoji', r.emoji, 'creado', r.creado,
                  'autor', jsonb_build_object('id', p.id, 'alias', p.alias, 'nombre', p.nombre, 'avatar_url', p.avatar_url)) order by r.creado desc), '[]'::jsonb)
                from r join public.perfiles p on p.id = r.usuario where r.entrada = e.id) end)), '[]'::jsonb)
    from e where auth.uid() is not null and exists (select 1 from r where r.entrada = e.id);
$$;
revoke all on function public.kiroku_reacciones(uuid[]) from public, anon;
grant execute on function public.kiroku_reacciones(uuid[]) to authenticated;

-- Para el aviso: lo tuyo que ha recibido reacciones después de `p_desde`
-- (como mucho 30 días atrás), con cuántas y de quién, lo más reciente primero
create or replace function public.kiroku_reacciones_nuevas(p_desde timestamptz)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select coalesce(jsonb_agg(t order by t->>'ultima' desc), '[]'::jsonb) from (
    select jsonb_build_object('entrada', r.entrada, 'titulo', min(x.titulo), 'n', count(*), 'ultima', max(r.creado),
             'emojis', jsonb_agg(distinct r.emoji),
             'nombres', (array_agg(p.nombre order by r.creado desc))[1:3]) as t
      from public.reacciones r
      join public.entradas x on x.id = r.entrada
      join public.perfiles p on p.id = r.usuario
     where r.dueno = auth.uid() and r.creado > greatest(p_desde, now() - interval '30 days')
       and not public.kiroku_bloqueo(r.usuario, auth.uid())
     group by r.entrada) s;
$$;
revoke all on function public.kiroku_reacciones_nuevas(timestamptz) from public, anon;
grant execute on function public.kiroku_reacciones_nuevas(timestamptz) to authenticated;

-- ── Bloquear y desbloquear ─────────────────────────────────────────────────
create or replace function public.kiroku_bloquea(p_usuario uuid)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  yo uuid := auth.uid();
begin
  if yo is null or not exists (select 1 from public.perfiles where id = yo) then raise exception 'kiroku_bloqueo_sesion: hace falta un perfil'; end if;
  if p_usuario is null or p_usuario = yo or not exists (select 1 from public.perfiles where id = p_usuario) then
    raise exception 'kiroku_bloqueo_quien: ese operador no existe';
  end if;
  if exists (select 1 from public.admins where usuario = p_usuario) then raise exception 'kiroku_bloqueo_admin: al admin no se le puede bloquear'; end if;
  if exists (select 1 from public.bloqueos where quien = yo and a_quien = p_usuario) then return 'bloqueado'; end if;
  perform pg_advisory_xact_lock(hashtextextended('kiroku_bloqueo:' || yo::text, 0));
  if (select count(*) from public.bloqueos where quien = yo) >= 500 then raise exception 'kiroku_bloqueo_tope: como mucho 500'; end if;
  insert into public.bloqueos (quien, a_quien) values (yo, p_usuario) on conflict do nothing;
  -- Lo que había entre los dos
  delete from public.amistades where (de = yo and para = p_usuario) or (de = p_usuario and para = yo);
  delete from public.recomendaciones where (de = yo and para = p_usuario) or (de = p_usuario and para = yo);
  delete from public.intercambios where hecho is null and ((de = yo and para = p_usuario) or (de = p_usuario and para = yo));
  delete from public.permisos where (dueno = yo and invitado = p_usuario) or (dueno = p_usuario and invitado = yo);
  delete from public.permisos_reco where (dueno = yo and autorizado = p_usuario) or (dueno = p_usuario and autorizado = yo);
  delete from public.adulto_permisos where (dueno = yo and invitado = p_usuario) or (dueno = p_usuario and invitado = yo);
  delete from public.megusta where (usuario = yo and dueno = p_usuario) or (usuario = p_usuario and dueno = yo);
  delete from public.reacciones where (usuario = yo and dueno = p_usuario) or (usuario = p_usuario and dueno = yo);
  return 'bloqueado';
end $$;
revoke all on function public.kiroku_bloquea(uuid) from public, anon;
grant execute on function public.kiroku_bloquea(uuid) to authenticated;

create or replace function public.kiroku_desbloquea(p_usuario uuid)
returns text
language sql security definer set search_path = public
as $$
  delete from public.bloqueos where quien = auth.uid() and a_quien = p_usuario;
  select 'desbloqueado';
$$;
revoke all on function public.kiroku_desbloquea(uuid) from public, anon;
grant execute on function public.kiroku_desbloquea(uuid) to authenticated;

-- A quién has bloqueado tú (para deshacerlo en Privacidad). Quién te ha
-- bloqueado a ti no se dice.
create or replace function public.kiroku_bloqueados()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'alias', p.alias, 'nombre', p.nombre, 'avatar_url', p.avatar_url, 'creado', b.creado)
           order by b.creado desc), '[]'::jsonb)
    from public.bloqueos b join public.perfiles p on p.id = b.a_quien
   where b.quien = auth.uid();
$$;
revoke all on function public.kiroku_bloqueados() from public, anon;
grant execute on function public.kiroku_bloqueados() to authenticated;

-- Para comprobar desde el SQL Editor que se ha aplicado (tiene que dar true)
select to_regclass('public.bloqueos') is not null and to_regclass('public.reacciones') is not null
   and to_regprocedure('public.kiroku_bloquea(uuid)') is not null
   and to_regprocedure('public.kiroku_reacciones(uuid[])') is not null
   and to_regprocedure('public.kiroku_reacciones_nuevas(timestamptz)') is not null
   and position('bloqueos' in pg_get_functiondef('public.kiroku_visibles()'::regprocedure)) > 0
   and position('kiroku_bloqueo' in pg_get_functiondef('public.kiroku_puede_ver(uuid)'::regprocedure)) > 0
   and position('kiroku_bloqueo' in pg_get_functiondef('public.kiroku_acepta_recos(uuid)'::regprocedure)) > 0 as listo;
