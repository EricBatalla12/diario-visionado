-- ── Mensajes entre amigos (1.0, O) ───────────────────────────────────────────
-- Un chat de dos en dos, solo entre amigos (Eric, 20-12: «solo entre amigos y de
-- dos en dos»). Sin tiempo real: la web pregunta cada pocos segundos con la
-- conversación abierta y con el sondeo del buzón fuera de ella.
--
-- Reglas (las pone la base de datos, no la web):
--   · escribe quien tiene perfil, no está baneado y es amigo del otro; no se
--     escribe a un baneado ni con un bloqueo de por medio;
--   · de 1 a 1000 caracteres; como mucho 300 al día y 20 por minuto;
--   · solo leen la conversación los dos que la tienen (la tabla no se lee
--     directamente); si dejáis de ser amigos, se sigue leyendo, pero no se escribe;
--   · cada uno borra los suyos (para los dos); bloquear borra la conversación;
--   · se reporta un mensaje recibido al admin, con una copia del texto. El admin
--     solo ve lo reportado, y lo descarta, lo borra, avisa o banea.
--   · no van cifrados: quien administra la base de datos podría leerlos (lo dice
--     la ayuda).
--
-- Ejecutar en el SQL Editor ANTES de publicar la web. Tiene que dar `listo = true`.
begin;

create table if not exists public.mensajes (
  id      uuid primary key default gen_random_uuid(),
  de      uuid not null references public.perfiles (id) on delete cascade,
  para    uuid not null references public.perfiles (id) on delete cascade,
  texto   text not null check (char_length(btrim(texto)) between 1 and 1000),
  creado  timestamptz not null default now(),
  leido   timestamptz,
  check (de <> para)
);
create index if not exists mensajes_pareja_idx on public.mensajes (least(de, para), greatest(de, para), creado desc);
create index if not exists mensajes_de_idx on public.mensajes (de, creado desc);
create index if not exists mensajes_sin_leer_idx on public.mensajes (para) where leido is null;
alter table public.mensajes enable row level security;
revoke all on public.mensajes from anon, authenticated;

-- Mensajes reportados (un reporte por persona y mensaje; la copia del texto se
-- queda aunque se borre el mensaje)
create table if not exists public.reportes_msj (
  id       uuid primary key default gen_random_uuid(),
  mensaje  uuid references public.mensajes (id) on delete set null,
  autor    uuid not null references public.perfiles (id) on delete cascade,
  reporta  uuid not null references public.perfiles (id) on delete cascade,
  texto    text not null check (char_length(texto) <= 1000),
  creado   timestamptz not null default now(),
  unique (mensaje, reporta)
);
create index if not exists reportes_msj_reporta_idx on public.reportes_msj (reporta);
alter table public.reportes_msj enable row level security;
revoke all on public.reportes_msj from anon, authenticated;

-- Los avisos del admin por un mensaje
alter table public.avisos drop constraint if exists avisos_tipo_check;
alter table public.avisos add constraint avisos_tipo_check
  check (tipo in ('oculto', 'aviso', 'baneo', 'mensaje', 'mensaje_baneo'));

-- Lo justo de un perfil para pintarlo
create or replace function public.kiroku_perfil_corto(p uuid)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object('id', x.id, 'alias', x.alias, 'nombre', x.nombre, 'avatar_url', x.avatar_url)
    from public.perfiles x where x.id = p;
$$;
revoke all on function public.kiroku_perfil_corto(uuid) from public, anon, authenticated;

-- ¿Puede `a` escribir a `b` ahora mismo? null si sí; si no, el motivo
create or replace function public.kiroku_chat_motivo(a uuid, b uuid)
returns text
language sql stable security definer set search_path = public
as $$
  select case
    when public.kiroku_bloqueo(a, b) then 'bloqueo'
    when not public.kiroku_son_amigos(a, b) then 'amigos'
    when public.kiroku_baneado(a) then 'baneado'
    when public.kiroku_baneado(b) then 'otro_baneado'
  end;
$$;
revoke all on function public.kiroku_chat_motivo(uuid, uuid) from public, anon, authenticated;

-- Escribir a `p_para`
create or replace function public.kiroku_escribe(p_para uuid, p_texto text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  yo  uuid := auth.uid();
  t   text := btrim(coalesce(p_texto, ''));
  m   public.mensajes;
  mot text;
begin
  if yo is null or not exists (select 1 from public.perfiles where id = yo) then raise exception 'kiroku_chat_sesion: hace falta un perfil'; end if;
  if p_para is null or p_para = yo or not exists (select 1 from public.perfiles where id = p_para) then
    raise exception 'kiroku_chat_quien: ese operador no existe';
  end if;
  mot := public.kiroku_chat_motivo(yo, p_para);
  if mot = 'bloqueo' then raise exception 'kiroku_chat_quien: ese operador no existe'; end if;
  if mot = 'amigos' then raise exception 'kiroku_chat_amigos: solo se escribe a los amigos'; end if;
  if mot = 'baneado' then raise exception 'kiroku_baneado: estás baneado'; end if;
  if mot = 'otro_baneado' then raise exception 'kiroku_chat_baneado: ahora no puede recibir mensajes'; end if;
  if char_length(t) not between 1 and 1000 then raise exception 'kiroku_chat_texto: de 1 a 1000 caracteres'; end if;
  perform pg_advisory_xact_lock(hashtextextended('kiroku_chat:' || yo::text, 0));
  if (select count(*) from public.mensajes where de = yo and creado > now() - interval '1 minute') >= 20 then
    raise exception 'kiroku_chat_prisa: espera un momento antes de seguir';
  end if;
  if (select count(*) from public.mensajes where de = yo and creado > now() - interval '1 day') >= 300 then
    raise exception 'kiroku_chat_tope: 300 mensajes al día como mucho';
  end if;
  insert into public.mensajes (de, para, texto) values (yo, p_para, t) returning * into m;
  return jsonb_build_object('id', m.id, 'de_mi', true, 'texto', m.texto, 'creado', m.creado, 'leido', m.leido);
end $$;
revoke all on function public.kiroku_escribe(uuid, text) from public, anon;
grant execute on function public.kiroku_escribe(uuid, text) to authenticated;

-- Tus conversaciones, la más reciente primero (100 como mucho)
create or replace function public.kiroku_conversaciones()
returns jsonb
language sql stable security definer set search_path = public
as $$
  with mias as (
    select case when m.de = auth.uid() then m.para else m.de end as otro, m.*
      from public.mensajes m
     where m.de = auth.uid() or m.para = auth.uid()
  ), por as (
    select distinct on (otro) otro, texto, de = auth.uid() as de_mi, creado
      from mias order by otro, creado desc
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'otro', public.kiroku_perfil_corto(p.otro),
           'ultimo', jsonb_build_object('texto', left(p.texto, 140), 'de_mi', p.de_mi, 'creado', p.creado),
           'sin_leer', (select count(*) from mias s where s.otro = p.otro and s.para = auth.uid() and s.leido is null),
           'puedes', public.kiroku_chat_motivo(auth.uid(), p.otro) is null)
         order by p.creado desc), '[]'::jsonb)
    from (select * from por where not public.kiroku_bloqueo(auth.uid(), otro) order by creado desc limit 100) p;
$$;
revoke all on function public.kiroku_conversaciones() from public, anon;
grant execute on function public.kiroku_conversaciones() to authenticated;

-- Una conversación: los 50 mensajes anteriores a `p_antes` (o los últimos), del
-- más viejo al más nuevo. Marca como leídos los que te ha mandado el otro.
create or replace function public.kiroku_mensajes(p_con uuid, p_antes timestamptz default null)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  yo uuid := auth.uid();
  l  jsonb;
  n  integer;
begin
  if yo is null or not exists (select 1 from public.perfiles where id = yo) then raise exception 'kiroku_chat_sesion: hace falta un perfil'; end if;
  if p_con is null or p_con = yo or not exists (select 1 from public.perfiles where id = p_con) or public.kiroku_bloqueo(yo, p_con) then
    raise exception 'kiroku_chat_quien: ese operador no existe';
  end if;
  if p_antes is null then
    update public.mensajes set leido = now() where de = p_con and para = yo and leido is null;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'de_mi', x.de = yo, 'texto', x.texto, 'creado', x.creado, 'leido', x.leido) order by x.creado), '[]'::jsonb),
         count(*)
    into l, n
    from (select * from public.mensajes m
           where ((m.de = yo and m.para = p_con) or (m.de = p_con and m.para = yo))
             and (p_antes is null or m.creado < p_antes)
           order by m.creado desc limit 50) x;
  return jsonb_build_object('otro', public.kiroku_perfil_corto(p_con),
                            'puedes', public.kiroku_chat_motivo(yo, p_con) is null,
                            'motivo', public.kiroku_chat_motivo(yo, p_con),
                            'mensajes', l, 'mas', n = 50);
end $$;
revoke all on function public.kiroku_mensajes(uuid, timestamptz) from public, anon;
grant execute on function public.kiroku_mensajes(uuid, timestamptz) to authenticated;

-- Cuántos mensajes tienes sin leer (para el número del buzón)
create or replace function public.kiroku_sin_leer()
returns integer
language sql stable security definer set search_path = public
as $$
  select count(*)::integer from public.mensajes m
   where m.para = auth.uid() and m.leido is null and not public.kiroku_bloqueo(auth.uid(), m.de);
$$;
revoke all on function public.kiroku_sin_leer() from public, anon;
grant execute on function public.kiroku_sin_leer() to authenticated;

-- Borrar un mensaje tuyo (desaparece para los dos)
create or replace function public.kiroku_mensaje_borra(p_id uuid)
returns text
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'kiroku_chat_sesion: hace falta un perfil'; end if;
  delete from public.mensajes where id = p_id and de = auth.uid();
  if not found then raise exception 'kiroku_chat_falta: ese mensaje ya no está'; end if;
  return 'borrado';
end $$;
revoke all on function public.kiroku_mensaje_borra(uuid) from public, anon;
grant execute on function public.kiroku_mensaje_borra(uuid) to authenticated;

-- Reportar al admin un mensaje que te han mandado (30 sin resolver como mucho)
create or replace function public.kiroku_reporta_mensaje(p_id uuid)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  yo uuid := auth.uid();
  m  public.mensajes;
begin
  if yo is null or not exists (select 1 from public.perfiles where id = yo) then raise exception 'kiroku_reporte_sesion: hace falta un perfil'; end if;
  select * into m from public.mensajes where id = p_id and para = yo;
  if not found then raise exception 'kiroku_chat_falta: ese mensaje ya no está'; end if;
  perform pg_advisory_xact_lock(hashtextextended('kiroku_reporte:' || yo::text, 0));
  if exists (select 1 from public.reportes_msj where mensaje = p_id and reporta = yo) then return 'ya'; end if;
  if (select count(*) from public.reportes_msj where reporta = yo) >= 30 then
    raise exception 'kiroku_reporte_tope: 30 reportes sin resolver';
  end if;
  insert into public.reportes_msj (mensaje, autor, reporta, texto) values (p_id, m.de, yo, m.texto);
  return 'hecho';
end $$;
revoke all on function public.kiroku_reporta_mensaje(uuid) from public, anon;
grant execute on function public.kiroku_reporta_mensaje(uuid) to authenticated;

-- Lo que ve el admin: los mensajes reportados (nada más del chat)
create or replace function public.kiroku_reportes_mensajes()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.kiroku_soy_admin() then raise exception 'kiroku_admin: solo el admin'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', r.id, 'texto', r.texto, 'existe', r.mensaje is not null, 'creado', r.creado,
      'autor', public.kiroku_perfil_corto(r.autor) || jsonb_build_object('baneado_hasta', a.baneado_hasta),
      'reporta', public.kiroku_perfil_corto(r.reporta)) order by r.creado)
    from public.reportes_msj r join public.perfiles a on a.id = r.autor), '[]'::jsonb);
end $$;
revoke all on function public.kiroku_reportes_mensajes() from public, anon;
grant execute on function public.kiroku_reportes_mensajes() to authenticated;

-- Qué hace el admin con un mensaje reportado: 'descarta', 'borra' (lo borra sin
-- avisar), 'avisa' (lo borra y avisa) o 'banea' (lo borra y banea p_dias días; 0
-- o null = para siempre). Se cierran los reportes de ese mensaje.
create or replace function public.kiroku_modera_mensaje(p_reporte uuid, p_accion text, p_texto text default null, p_dias integer default null)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  r     public.reportes_msj;
  hasta timestamptz;
begin
  if not public.kiroku_soy_admin() then raise exception 'kiroku_admin: solo el admin'; end if;
  if p_accion not in ('descarta', 'borra', 'avisa', 'banea') then raise exception 'kiroku_modera: acción desconocida'; end if;
  select * into r from public.reportes_msj where id = p_reporte;
  if not found then return 'hecho'; end if;
  if p_accion = 'descarta' then
    delete from public.reportes_msj where id = p_reporte or (r.mensaje is not null and mensaje = r.mensaje);
    return 'hecho';
  end if;
  if r.autor = auth.uid() and p_accion = 'banea' then raise exception 'kiroku_modera: no te puedes banear'; end if;
  if r.mensaje is not null then delete from public.mensajes where id = r.mensaje; end if;
  if p_accion = 'banea' then
    hasta := case when coalesce(p_dias, 0) <= 0 then 'infinity'::timestamptz else now() + make_interval(days => least(p_dias, 3650)) end;
    update public.perfiles set baneado_hasta = hasta where id = r.autor;
  end if;
  if p_accion in ('avisa', 'banea') then
    insert into public.avisos (para, tipo, texto, titulo, hasta)
    values (r.autor, case p_accion when 'avisa' then 'mensaje' else 'mensaje_baneo' end, left(coalesce(p_texto, ''), 600), '', hasta);
  end if;
  -- El reporte y los demás de ese mensaje (ya borrado: mensaje es null)
  delete from public.reportes_msj where id = p_reporte or (mensaje is null and autor = r.autor and texto = r.texto);
  return 'hecho';
end $$;
revoke all on function public.kiroku_modera_mensaje(uuid, text, text, integer) from public, anon;
grant execute on function public.kiroku_modera_mensaje(uuid, text, text, integer) to authenticated;

-- El número de Reportes del admin cuenta también los mensajes
create or replace function public.kiroku_reportes_abiertos()
returns integer
language sql stable security definer set search_path = public
as $$
  select case when public.kiroku_soy_admin()
    then (select count(distinct entrada)::integer from public.reportes) + (select count(*)::integer from public.reportes_msj)
    else 0 end;
$$;
revoke all on function public.kiroku_reportes_abiertos() from public, anon;
grant execute on function public.kiroku_reportes_abiertos() to authenticated;

-- Bloquear borra también la conversación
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
  delete from public.mensajes where (de = yo and para = p_usuario) or (de = p_usuario and para = yo);
  return 'bloqueado';
end $$;
revoke all on function public.kiroku_bloquea(uuid) from public, anon;
grant execute on function public.kiroku_bloquea(uuid) to authenticated;

select to_regclass('public.mensajes') is not null and to_regclass('public.reportes_msj') is not null
   and to_regprocedure('public.kiroku_escribe(uuid, text)') is not null
   and to_regprocedure('public.kiroku_conversaciones()') is not null
   and to_regprocedure('public.kiroku_mensajes(uuid, timestamptz)') is not null
   and to_regprocedure('public.kiroku_sin_leer()') is not null
   and to_regprocedure('public.kiroku_mensaje_borra(uuid)') is not null
   and to_regprocedure('public.kiroku_reporta_mensaje(uuid)') is not null
   and to_regprocedure('public.kiroku_reportes_mensajes()') is not null
   and to_regprocedure('public.kiroku_modera_mensaje(uuid, text, text, integer)') is not null
   and position('mensajes' in pg_get_functiondef('public.kiroku_bloquea(uuid)'::regprocedure)) > 0
   and position('reportes_msj' in pg_get_functiondef('public.kiroku_reportes_abiertos()'::regprocedure)) > 0
   and pg_get_constraintdef((select oid from pg_constraint where conname = 'avisos_tipo_check' and conrelid = 'public.avisos'::regclass)) like '%mensaje_baneo%' as listo;

commit;
