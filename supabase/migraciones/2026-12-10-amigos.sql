-- ============================================================================
-- KIROKU 記録 — 0.9.4 «Amigos»
--
-- Se pega entero en Supabase → SQL Editor → Run. Se puede ejecutar más de una
-- vez. Va después de 2026-12-09-fotos.sql y ANTES de publicar la web 0.9.4.
-- La web de la 0.9.3 sigue funcionando con esto (solo añade cosas).
--
-- Después de publicar la web 0.9.4 (y no antes) hay que ejecutar además
-- 2026-12-10-comentarios-cerrados.sql: es la que impide leer los comentarios
-- sin pasar por las reglas nuevas.
--
--   · Amigos: solicitud que hay que aceptar. La privacidad pasa a ser «todos /
--     amigos / nadie» para el archivo, los comentarios, las recomendaciones y
--     las fotos. Las listas de antes (privacidad y «pueden recomendarme") se
--     convierten en solicitudes de amistad y su acceso se mantiene hasta que
--     se responden.
--   · Me gusta en los comentarios.
--   · Normas (aviso de spoilers), reportes, admin, avisos y baneos.
-- ============================================================================
begin;

-- ── Ajustes de privacidad ───────────────────────────────────────────────────
-- 'todos' = cualquiera con sesión; 'amigos'; 'nadie' = solo tú. `privado` se
-- queda (la web vieja lo lee y lo escribe) y un trigger lo mantiene a la par.
alter table public.perfiles add column if not exists ve_archivo text not null default 'todos';
alter table public.perfiles add column if not exists ve_comentarios text not null default 'todos';
do $$ begin
  alter table public.perfiles add constraint perfiles_ve_archivo_check check (ve_archivo in ('todos', 'amigos', 'nadie'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.perfiles add constraint perfiles_ve_comentarios_check check (ve_comentarios in ('todos', 'amigos', 'nadie'));
exception when duplicate_object then null; end $$;
-- 'lista' y 'archivo' siguen valiendo para la web vieja
alter table public.perfiles drop constraint if exists perfiles_recibe_recos_check;
alter table public.perfiles add constraint perfiles_recibe_recos_check check (recibe_recos in ('nadie', 'lista', 'amigos', 'todos'));
alter table public.perfiles drop constraint if exists perfiles_fotos_ve_check;
alter table public.perfiles add constraint perfiles_fotos_ve_check check (fotos_ve in ('todos', 'amigos', 'archivo', 'nadie'));
alter table public.perfiles alter column fotos_ve set default 'amigos';
-- Cuándo aceptó las normas (aviso de spoilers) y hasta cuándo está baneado
alter table public.perfiles add column if not exists normas timestamptz;
alter table public.perfiles add column if not exists baneado_hasta timestamptz;
grant update (ve_archivo, ve_comentarios, normas) on public.perfiles to authenticated;

-- Lo de antes, a lo nuevo (solo cambia lo que aún está como antes)
update public.perfiles set ve_archivo = 'amigos' where privado and ve_archivo = 'todos';
update public.perfiles set recibe_recos = 'amigos' where recibe_recos = 'lista';
update public.perfiles set fotos_ve = case ve_archivo when 'todos' then 'todos' when 'amigos' then 'amigos' else 'nadie' end
 where fotos_ve = 'archivo';

-- `privado` y `ve_archivo` dicen lo mismo: si la web vieja cambia `privado`,
-- se traduce; si cambia `ve_archivo`, `privado` lo sigue
create or replace function public.kiroku_sincroniza_privado()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if new.privado and new.ve_archivo = 'todos' then new.ve_archivo := 'amigos'; end if;
  elsif new.ve_archivo is not distinct from old.ve_archivo and new.privado is distinct from old.privado then
    new.ve_archivo := case when new.privado then 'amigos' else 'todos' end;
  end if;
  new.privado := new.ve_archivo <> 'todos';
  return new;
end $$;
revoke all on function public.kiroku_sincroniza_privado() from public, anon, authenticated;
drop trigger if exists perfiles_privado on public.perfiles;
create trigger perfiles_privado before insert or update on public.perfiles
  for each row execute function public.kiroku_sincroniza_privado();

-- ── Amigos ──────────────────────────────────────────────────────────────────
-- Una fila por pareja (en cualquier sentido): `de` la pidió y `para` la acepta.
-- Sin aceptar, solicitud; aceptada, amigos. Se borra para rechazar, cancelar o
-- dejar de ser amigos. Solo se crea y se acepta con las funciones de abajo.
create table if not exists public.amistades (
  de        uuid not null default auth.uid() references public.perfiles (id) on delete cascade,
  para      uuid not null references public.perfiles (id) on delete cascade,
  aceptada  timestamptz,
  creado    timestamptz not null default now(),
  primary key (de, para),
  check (de <> para)
);
create unique index if not exists amistades_pareja_idx on public.amistades (least(de, para), greatest(de, para));
create index if not exists amistades_para_idx on public.amistades (para);
alter table public.amistades enable row level security;
revoke all on public.amistades from anon, authenticated;
grant select, delete on public.amistades to authenticated;
drop policy if exists "amistades: ver las mías" on public.amistades;
create policy "amistades: ver las mías" on public.amistades
  for select to authenticated using (de = (select auth.uid()) or para = (select auth.uid()));
drop policy if exists "amistades: quitar" on public.amistades;
create policy "amistades: quitar" on public.amistades
  for delete to authenticated using (de = (select auth.uid()) or para = (select auth.uid()));

create or replace function public.kiroku_son_amigos(a uuid, b uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.amistades
                  where aceptada is not null and ((de = a and para = b) or (de = b and para = a)));
$$;
revoke all on function public.kiroku_son_amigos(uuid, uuid) from public, anon, authenticated;

create or replace function public.kiroku_baneado(quien uuid)
returns boolean
language sql stable security definer set search_path = public
as $$ select coalesce((select baneado_hasta > now() from public.perfiles where id = quien), false) $$;
revoke all on function public.kiroku_baneado(uuid) from public, anon, authenticated;

-- Pedir amistad. Si el otro ya te la había pedido, quedáis como amigos.
-- Devuelve 'pedida' o 'amigos'.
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
  if p_para is null or p_para = yo or not exists (select 1 from public.perfiles where id = p_para) then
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

create or replace function public.kiroku_acepta_amistad(p_de uuid)
returns text
language plpgsql security definer set search_path = public
as $$
begin
  if (select count(*) from public.amistades where (de = auth.uid() or para = auth.uid()) and aceptada is not null) >= 500 then
    raise exception 'kiroku_amistad_max: 500 amigos';
  end if;
  update public.amistades set aceptada = now() where de = p_de and para = auth.uid() and aceptada is null;
  if not found then raise exception 'kiroku_amistad_id: esa solicitud ya no está'; end if;
  return 'amigos';
end $$;
revoke all on function public.kiroku_acepta_amistad(uuid) from public, anon;
grant execute on function public.kiroku_acepta_amistad(uuid) to authenticated;

-- Las listas de antes (permisos y permisos_reco) valen mientras la solicitud
-- que salió de ellas esté sin responder; al responderla, se borran
create or replace function public.kiroku_amistad_limpia()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  a uuid := coalesce(new.de, old.de);
  b uuid := coalesce(new.para, old.para);
begin
  if tg_op = 'DELETE' or new.aceptada is not null then
    delete from public.permisos where (dueno = a and invitado = b) or (dueno = b and invitado = a);
    delete from public.permisos_reco where (dueno = a and autorizado = b) or (dueno = b and autorizado = a);
  end if;
  return null;
end $$;
revoke all on function public.kiroku_amistad_limpia() from public, anon, authenticated;
drop trigger if exists amistades_limpia on public.amistades;
create trigger amistades_limpia after insert or update or delete on public.amistades
  for each row execute function public.kiroku_amistad_limpia();

-- Cada permiso de antes, una solicitud de su dueño (si los dos se habían dado
-- permiso, amigos directamente)
insert into public.amistades (de, para, creado, aceptada)
select distinct on (least(x.de, x.para), greatest(x.de, x.para)) x.de, x.para, x.creado,
       case when exists (select 1 from public.permisos q where q.dueno = x.para and q.invitado = x.de)
              or exists (select 1 from public.permisos_reco q where q.dueno = x.para and q.autorizado = x.de) then now() end
  from (select dueno as de, invitado as para, creado from public.permisos
        union all select dueno, autorizado, creado from public.permisos_reco) x
 where not exists (select 1 from public.amistades a
                    where (a.de = x.de and a.para = x.para) or (a.de = x.para and a.para = x.de))
 order by least(x.de, x.para), greatest(x.de, x.para), x.creado
on conflict do nothing;

-- ── Quién ve qué ────────────────────────────────────────────────────────────
-- ¿Me deja `dueno` ver lo que tiene a ese nivel? (incluye el permiso de antes)
create or replace function public.kiroku_puede_ver(objetivo uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select auth.uid() is not null and (objetivo = auth.uid() or coalesce(
    (select case p.ve_archivo
              when 'todos' then true
              when 'amigos' then public.kiroku_son_amigos(objetivo, auth.uid())
                              or exists (select 1 from public.permisos where dueno = objetivo and invitado = auth.uid())
              else false end
       from public.perfiles p where p.id = objetivo), false));
$$;
revoke all on function public.kiroku_puede_ver(uuid) from public, anon;
grant execute on function public.kiroku_puede_ver(uuid) to authenticated;

-- Lo mismo para todos de una vez (lo usan las reglas de lectura)
create or replace function public.kiroku_visibles()
returns setof uuid
language sql stable security definer set search_path = public
as $$
  select p.id from public.perfiles p
   where auth.uid() is not null
     and (p.id = auth.uid() or p.ve_archivo = 'todos'
          or (p.ve_archivo = 'amigos' and (
                exists (select 1 from public.amistades a where a.aceptada is not null
                          and ((a.de = p.id and a.para = auth.uid()) or (a.para = p.id and a.de = auth.uid())))
                or exists (select 1 from public.permisos q where q.dueno = p.id and q.invitado = auth.uid()))));
$$;
revoke all on function public.kiroku_visibles() from public, anon;
grant execute on function public.kiroku_visibles() to authenticated;

-- De quién puedo leer los comentarios: de quien veo el archivo, si su ajuste
-- de comentarios me deja y no está baneado (los tuyos, siempre)
create or replace function public.kiroku_comentarios_visibles()
returns setof uuid
language sql stable security definer set search_path = public
as $$
  select p.id from public.perfiles p
   where p.id in (select public.kiroku_visibles())
     and (p.id = auth.uid() or (
          coalesce(p.baneado_hasta <= now(), true)
          and (p.ve_comentarios = 'todos'
               or (p.ve_comentarios = 'amigos' and (
                     exists (select 1 from public.amistades a where a.aceptada is not null
                               and ((a.de = p.id and a.para = auth.uid()) or (a.para = p.id and a.de = auth.uid())))
                     or exists (select 1 from public.permisos q where q.dueno = p.id and q.invitado = auth.uid()))))));
$$;
revoke all on function public.kiroku_comentarios_visibles() from public, anon;
grant execute on function public.kiroku_comentarios_visibles() to authenticated;

-- Recomendaciones: 'amigos' (y 'lista', la de antes, que vale lo mismo más su
-- lista). Quien está baneado no recomienda ni propone intercambios.
create or replace function public.kiroku_acepta_recos(receptor uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select receptor <> auth.uid() and not public.kiroku_baneado(auth.uid()) and coalesce(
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

create or replace function public.kiroku_tope_recos()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  maximo smallint;
begin
  if public.kiroku_baneado(new.de) then
    raise exception 'kiroku_baneado: estás baneado';
  end if;
  -- La regla de inserción ya lo impide; esto solo da un error que se entienda
  -- (el trigger corre antes que la regla)
  if not public.kiroku_acepta_recos(new.para) then
    raise exception 'kiroku_recos_no_acepta: este operador no acepta tus recomendaciones';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('kiroku_reco:' || new.de::text, 0));
  select recos_max into maximo from public.perfiles where id = new.para;
  if (select count(*) from public.recomendaciones where de = new.de and para = new.para) >= coalesce(maximo, 3) then
    raise exception 'kiroku_recos_max: este operador ya tiene % recomendaciones tuyas pendientes', coalesce(maximo, 3);
  end if;
  if (select count(*) from public.recomendaciones where de = new.de) >= 200 then
    raise exception 'kiroku_recos_total: límite de 200 recomendaciones pendientes';
  end if;
  return new;
end $$;
revoke all on function public.kiroku_tope_recos() from public, anon, authenticated;

-- Fotos: 'amigos' nuevo; 'archivo' (lo de antes) = quien ve el archivo
create or replace function public.kiroku_ve_fotos(dueno uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select auth.uid() is not null and dueno is not null and (dueno = auth.uid() or coalesce(
    (select case p.fotos_ve
              when 'todos' then true
              when 'amigos' then public.kiroku_son_amigos(dueno, auth.uid())
                              or exists (select 1 from public.permisos q where q.dueno = kiroku_ve_fotos.dueno and q.invitado = auth.uid())
              when 'archivo' then public.kiroku_puede_ver(dueno)
              else false end
       from public.perfiles p where p.id = dueno), false));
$$;
revoke all on function public.kiroku_ve_fotos(uuid) from public, anon;
grant execute on function public.kiroku_ve_fotos(uuid) to authenticated;

-- ── Comentarios: ocultos, baneos y me gusta ─────────────────────────────────
-- `oculto` lo pone el admin (kiroku_modera). Si su dueño reescribe el
-- comentario, vuelve a verse; nadie más lo puede cambiar.
alter table public.entradas add column if not exists oculto boolean not null default false;

-- Ocultar un comentario no es actividad (la fecha de «editado» no se mueve)
create or replace function public.kiroku_toca_editado()
returns trigger language plpgsql as $$
begin
  if (to_jsonb(new) - 'media' - 'editado' - 'oculto') is distinct from (to_jsonb(old) - 'media' - 'editado' - 'oculto') then
    new.editado := now();
  else
    new.editado := old.editado;
  end if;
  return new;
end $$;
revoke all on function public.kiroku_toca_editado() from public, anon, authenticated;

create or replace function public.kiroku_comentario()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  cambia boolean := tg_op = 'INSERT' or new.comentario is distinct from old.comentario;
begin
  if current_setting('kiroku.modera', true) = 'si' then return new; end if;
  if cambia and btrim(new.comentario) <> '' and public.kiroku_baneado(new.usuario) then
    raise exception 'kiroku_baneado: no puedes escribir comentarios mientras dure el baneo';
  end if;
  new.oculto := case when tg_op = 'INSERT' or cambia then false else old.oculto end;
  return new;
end $$;
revoke all on function public.kiroku_comentario() from public, anon, authenticated;
drop trigger if exists entradas_comentario on public.entradas;
create trigger entradas_comentario before insert or update on public.entradas
  for each row execute function public.kiroku_comentario();

-- Leer las entradas con los comentarios que te dejan ver (los demás, vacíos).
-- La vista es de su dueño (no pasa por las reglas de `entradas`), así que
-- repite aquí la de lectura: solo lo de quien te deja ver su archivo.
create or replace view public.entradas_ver with (security_barrier = true) as
  select e.id, e.usuario, e.media_id, e.media, e.titulo, e.tipo, e.estado, e.nota,
         case when e.usuario = auth.uid() then e.comentario
              when not e.oculto and e.usuario in (select public.kiroku_comentarios_visibles()) then e.comentario
              else '' end as comentario,
         case when e.usuario = auth.uid() then e.oculto else false end as oculto,
         e.progreso, e.anio, e.mes, e.generos, e.recomendado_por, e.creado, e.editado
    from public.entradas e
   where e.usuario in (select public.kiroku_visibles());
revoke all on public.entradas_ver from public, anon, authenticated;
grant select on public.entradas_ver to authenticated;

-- ¿Puedo leer (y dar me gusta, o reportar) el comentario de esta entrada?
create or replace function public.kiroku_ve_comentario(p_entrada uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.entradas e
                  where e.id = p_entrada and btrim(e.comentario) <> '' and not e.oculto and e.usuario <> auth.uid()
                    and e.usuario in (select public.kiroku_comentarios_visibles()));
$$;
revoke all on function public.kiroku_ve_comentario(uuid) from public, anon;
-- La regla de los me gusta la llama como quien da el me gusta
grant execute on function public.kiroku_ve_comentario(uuid) to authenticated;

-- Guardar entradas (lo que antes era un upsert directo): el upsert necesita
-- poder leer la columna del comentario, y la siguiente migración lo cierra.
-- Hace lo mismo que el upsert de PostgREST con las reglas de `entradas`: solo
-- lo tuyo (una fila de otro con el mismo id no se toca) y pasa por los mismos
-- triggers y restricciones.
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

-- Me gusta: de cualquiera que pueda leer el comentario (el tuyo, no). `dueno`
-- (de quién es el comentario) lo pone la base de datos.
create table if not exists public.megusta (
  entrada  uuid not null references public.entradas (id) on delete cascade,
  usuario  uuid not null default auth.uid() references public.perfiles (id) on delete cascade,
  dueno    uuid not null references public.perfiles (id) on delete cascade,
  creado   timestamptz not null default now(),
  primary key (entrada, usuario)
);
create index if not exists megusta_dueno_idx on public.megusta (dueno);
create index if not exists megusta_usuario_idx on public.megusta (usuario);
alter table public.megusta enable row level security;
revoke all on public.megusta from anon, authenticated;
grant select, delete on public.megusta to authenticated;
grant insert (entrada) on public.megusta to authenticated;

create or replace function public.kiroku_megusta_dueno()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  new.usuario := auth.uid();
  new.dueno := (select usuario from public.entradas where id = new.entrada);
  if new.dueno is null then raise exception 'kiroku_megusta: ese comentario ya no está'; end if;
  if public.kiroku_baneado(new.usuario) then raise exception 'kiroku_baneado: estás baneado'; end if;
  return new;
end $$;
revoke all on function public.kiroku_megusta_dueno() from public, anon, authenticated;
drop trigger if exists megusta_dueno on public.megusta;
create trigger megusta_dueno before insert on public.megusta
  for each row execute function public.kiroku_megusta_dueno();

drop policy if exists "megusta: leer" on public.megusta;
create policy "megusta: leer" on public.megusta for select to authenticated
  using (usuario = (select auth.uid()) or dueno in (select public.kiroku_comentarios_visibles()));
drop policy if exists "megusta: dar" on public.megusta;
create policy "megusta: dar" on public.megusta for insert to authenticated
  with check (usuario = (select auth.uid()) and public.kiroku_ve_comentario(entrada));
drop policy if exists "megusta: quitar" on public.megusta;
create policy "megusta: quitar" on public.megusta for delete to authenticated
  using (usuario = (select auth.uid()));

-- Si el comentario se borra, se van sus me gusta (los de otros: por eso
-- security definer)
create or replace function public.kiroku_megusta_limpia()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if btrim(new.comentario) = '' and btrim(old.comentario) <> '' then
    delete from public.megusta where entrada = new.id;
  end if;
  return null;
end $$;
revoke all on function public.kiroku_megusta_limpia() from public, anon, authenticated;
drop trigger if exists entradas_megusta on public.entradas;
create trigger entradas_megusta after update on public.entradas
  for each row execute function public.kiroku_megusta_limpia();

-- ── Admin, reportes y avisos ────────────────────────────────────────────────
-- Quién es admin: solo se cambia desde el SQL Editor
create table if not exists public.admins (
  usuario uuid primary key references public.perfiles (id) on delete cascade,
  creado  timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;
insert into public.admins (usuario) select id from public.perfiles where alias = 'ratixx_batalla' on conflict do nothing;

create or replace function public.kiroku_soy_admin()
returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.admins where usuario = auth.uid()) $$;
revoke all on function public.kiroku_soy_admin() from public, anon;
grant execute on function public.kiroku_soy_admin() to authenticated;

-- Un reporte por persona y comentario, con una copia del texto (el comentario
-- puede cambiar o borrarse antes de que lo mire el admin)
create table if not exists public.reportes (
  id        uuid primary key default gen_random_uuid(),
  entrada   uuid not null references public.entradas (id) on delete cascade,
  autor     uuid not null references public.perfiles (id) on delete cascade,
  reporta   uuid not null default auth.uid() references public.perfiles (id) on delete cascade,
  motivo    text not null default 'spoiler' check (motivo in ('spoiler')),
  texto     text not null check (char_length(texto) <= 600),
  titulo    text not null default '' check (char_length(titulo) <= 120),
  media_id  integer,
  creado    timestamptz not null default now(),
  unique (entrada, reporta)
);
create index if not exists reportes_reporta_idx on public.reportes (reporta);
alter table public.reportes enable row level security;
revoke all on public.reportes from anon, authenticated;
grant select on public.reportes to authenticated;
drop policy if exists "reportes: ver los míos" on public.reportes;
create policy "reportes: ver los míos" on public.reportes for select to authenticated
  using (reporta = (select auth.uid()));

-- Lo que le llega a alguien del admin: comentario ocultado, aviso o baneo.
-- Lo ve al entrar y, con «Entendido», lo borra.
create table if not exists public.avisos (
  id      uuid primary key default gen_random_uuid(),
  para    uuid not null references public.perfiles (id) on delete cascade,
  tipo    text not null check (tipo in ('oculto', 'aviso', 'baneo')),
  texto   text not null default '' check (char_length(texto) <= 600),
  titulo  text not null default '' check (char_length(titulo) <= 120),
  hasta   timestamptz,
  creado  timestamptz not null default now()
);
create index if not exists avisos_para_idx on public.avisos (para);
alter table public.avisos enable row level security;
revoke all on public.avisos from anon, authenticated;
grant select, delete on public.avisos to authenticated;
drop policy if exists "avisos: ver los míos" on public.avisos;
create policy "avisos: ver los míos" on public.avisos for select to authenticated using (para = (select auth.uid()));
drop policy if exists "avisos: quitar los míos" on public.avisos;
create policy "avisos: quitar los míos" on public.avisos for delete to authenticated using (para = (select auth.uid()));

-- Reportar un comentario como spoiler (como mucho 30 sin resolver por persona)
create or replace function public.kiroku_reporta(p_entrada uuid)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  e public.entradas;
begin
  if auth.uid() is null or not exists (select 1 from public.perfiles where id = auth.uid()) then
    raise exception 'kiroku_reporte_sesion: hace falta un perfil';
  end if;
  if public.kiroku_baneado(auth.uid()) then raise exception 'kiroku_baneado: estás baneado'; end if;
  if not public.kiroku_ve_comentario(p_entrada) then raise exception 'kiroku_reporte_id: ese comentario ya no está'; end if;
  select * into e from public.entradas where id = p_entrada;
  perform pg_advisory_xact_lock(hashtextextended('kiroku_reporte:' || auth.uid()::text, 0));
  if exists (select 1 from public.reportes where entrada = p_entrada and reporta = auth.uid()) then return 'ya'; end if;
  if (select count(*) from public.reportes where reporta = auth.uid()) >= 30 then
    raise exception 'kiroku_reporte_tope: 30 reportes sin resolver';
  end if;
  insert into public.reportes (entrada, autor, reporta, texto, titulo, media_id)
  values (p_entrada, e.usuario, auth.uid(), left(e.comentario, 600), left(e.titulo, 120), e.media_id);
  return 'hecho';
end $$;
revoke all on function public.kiroku_reporta(uuid) from public, anon;
grant execute on function public.kiroku_reporta(uuid) to authenticated;

-- Cuántos comentarios reportados hay sin mirar (0 si no eres admin)
create or replace function public.kiroku_reportes_abiertos()
returns integer
language sql stable security definer set search_path = public
as $$
  select case when public.kiroku_soy_admin() then (select count(distinct entrada)::integer from public.reportes) else 0 end;
$$;
revoke all on function public.kiroku_reportes_abiertos() from public, anon;
grant execute on function public.kiroku_reportes_abiertos() to authenticated;

-- Lo que ve el admin: los comentarios reportados (con el texto de entonces y
-- el de ahora) y quién está baneado
create or replace function public.kiroku_reportes()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.kiroku_soy_admin() then raise exception 'kiroku_admin: solo el admin'; end if;
  return jsonb_build_object(
    'reportes', coalesce((select jsonb_agg(x.j order by x.primero) from (
      select min(r.creado) as primero, jsonb_build_object(
        'entrada', r.entrada, 'titulo', max(r.titulo), 'media_id', max(r.media_id),
        'texto', (array_agg(r.texto order by r.creado desc))[1], 'actual', max(e.comentario), 'oculto', bool_or(e.oculto),
        'n', count(*), 'primero', min(r.creado),
        'autor', jsonb_build_object('id', a.id, 'alias', a.alias, 'nombre', a.nombre, 'avatar_url', a.avatar_url, 'baneado_hasta', a.baneado_hasta),
        'quienes', jsonb_agg(jsonb_build_object('alias', q.alias, 'nombre', q.nombre) order by r.creado)) as j
      from public.reportes r
      join public.perfiles a on a.id = r.autor
      join public.perfiles q on q.id = r.reporta
      left join public.entradas e on e.id = r.entrada
     group by r.entrada, a.id) x), '[]'::jsonb),
    'baneados', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'alias', p.alias, 'nombre', p.nombre, 'avatar_url', p.avatar_url, 'hasta', p.baneado_hasta) order by p.baneado_hasta)
      from public.perfiles p where p.baneado_hasta > now()), '[]'::jsonb));
end $$;
revoke all on function public.kiroku_reportes() from public, anon;
grant execute on function public.kiroku_reportes() to authenticated;

-- Qué hace el admin con un comentario reportado:
--   'descarta' (no era para tanto), 'oculta', 'avisa' (oculta y avisa) o
--   'banea' (oculta y banea p_dias días; 0 o null = para siempre).
-- El dueño recibe un aviso; los reportes de ese comentario se cierran.
create or replace function public.kiroku_modera(p_entrada uuid, p_accion text, p_texto text default null, p_dias integer default null)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  e public.entradas;
  hasta timestamptz;
begin
  if not public.kiroku_soy_admin() then raise exception 'kiroku_admin: solo el admin'; end if;
  if p_accion not in ('descarta', 'oculta', 'avisa', 'banea') then raise exception 'kiroku_modera: acción desconocida'; end if;
  select * into e from public.entradas where id = p_entrada;
  if not found or p_accion = 'descarta' then
    delete from public.reportes where entrada = p_entrada;
    return 'hecho';
  end if;
  if e.usuario = auth.uid() and p_accion = 'banea' then raise exception 'kiroku_modera: no te puedes banear'; end if;
  perform set_config('kiroku.modera', 'si', true);
  update public.entradas set oculto = true where id = p_entrada;
  perform set_config('kiroku.modera', '', true);
  if p_accion = 'banea' then
    hasta := case when coalesce(p_dias, 0) <= 0 then 'infinity'::timestamptz else now() + make_interval(days => least(p_dias, 3650)) end;
    update public.perfiles set baneado_hasta = hasta where id = e.usuario;
  end if;
  insert into public.avisos (para, tipo, texto, titulo, hasta)
  values (e.usuario, case p_accion when 'oculta' then 'oculto' when 'avisa' then 'aviso' else 'baneo' end,
          left(coalesce(p_texto, ''), 600), left(e.titulo, 120), hasta);
  delete from public.reportes where entrada = p_entrada;
  return 'hecho';
end $$;
revoke all on function public.kiroku_modera(uuid, text, text, integer) from public, anon;
grant execute on function public.kiroku_modera(uuid, text, text, integer) to authenticated;

create or replace function public.kiroku_desbanea(p_usuario uuid)
returns text
language plpgsql security definer set search_path = public
as $$
begin
  if not public.kiroku_soy_admin() then raise exception 'kiroku_admin: solo el admin'; end if;
  update public.perfiles set baneado_hasta = null where id = p_usuario;
  return 'hecho';
end $$;
revoke all on function public.kiroku_desbanea(uuid) from public, anon;
grant execute on function public.kiroku_desbanea(uuid) to authenticated;

commit;

-- Tiene que salir «true»
select to_regclass('public.amistades') is not null and to_regclass('public.megusta') is not null
   and to_regclass('public.reportes') is not null and to_regclass('public.avisos') is not null
   and to_regclass('public.entradas_ver') is not null
   and exists (select 1 from information_schema.columns where table_name = 'perfiles' and column_name = 've_comentarios')
   and exists (select 1 from information_schema.columns where table_name = 'entradas' and column_name = 'oculto')
   and not exists (select 1 from public.perfiles where privado <> (ve_archivo <> 'todos')) as listo;
