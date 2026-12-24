-- ── Notas por episodio: editar y puntuar; intercambios en el chat ────────────
-- (Eric, 24-12)
-- 1. Una nota de episodio se puede editar y puede llevar una puntuación de 0 a 10
--    en medios puntos, opcional. Con puntuación, el texto puede ir vacío. No toca
--    la nota del título.
-- 2. Un mensaje puede contestar a un intercambio entre los dos: guarda una copia
--    de las dos cartas, que se sigue viendo aunque la propuesta se resuelva.
--
-- Las funciones que cambian de parámetros valen también para la web publicada
-- (los nuevos llevan valor por defecto).
-- Ejecutar en el SQL Editor ANTES de publicar la web. Tiene que dar `listo = true`.
begin;

alter table public.notas_ep add column if not exists nota numeric(3, 1);
alter table public.notas_ep add column if not exists editado timestamptz;
alter table public.notas_ep drop constraint if exists notas_ep_nota_check;
alter table public.notas_ep add constraint notas_ep_nota_check check (nota is null or (nota between 0 and 10 and nota * 2 = trunc(nota * 2)));
-- Con puntuación, el texto puede ir vacío
alter table public.notas_ep drop constraint if exists notas_ep_texto_check;
alter table public.notas_ep add constraint notas_ep_texto_check check (char_length(texto) <= 500 and (char_length(btrim(texto)) >= 1 or nota is not null));

drop function if exists public.kiroku_nota_escribe(integer, integer, text, uuid);
create or replace function public.kiroku_nota_escribe(p_media integer, p_episodio integer, p_texto text, p_responde uuid default null, p_nota numeric default null)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  yo    uuid := auth.uid();
  raiz  public.notas_ep;
  fila  public.notas_ep;
  t     text := btrim(coalesce(p_texto, ''));
begin
  if yo is null or not exists (select 1 from public.perfiles where id = yo) then raise exception 'kiroku_nota_sesion: hace falta un perfil'; end if;
  if public.kiroku_baneado(yo) then raise exception 'kiroku_baneado: estás baneado'; end if;
  if p_responde is not null then p_nota := null; end if;   -- una respuesta no puntúa
  if p_nota is not null and not (p_nota between 0 and 10 and p_nota * 2 = trunc(p_nota * 2)) then raise exception 'kiroku_nota_puntos: de 0 a 10, en medios puntos'; end if;
  if char_length(t) > 500 or (t = '' and p_nota is null) then raise exception 'kiroku_nota_texto: de 1 a 500 caracteres'; end if;
  if p_responde is not null then
    select * into raiz from public.notas_ep n where n.id = p_responde and n.responde_a is null;
    if not found or not (raiz.autor = yo or (raiz.autor in (select public.kiroku_comentarios_visibles())
                                             and public.kiroku_llego(yo, raiz.media_id, raiz.episodio))) then
      raise exception 'kiroku_nota_falta: esa nota ya no está';
    end if;
    p_media := raiz.media_id; p_episodio := raiz.episodio;
  elsif p_media is null or p_episodio is null or p_episodio < 1 or not public.kiroku_llego(yo, p_media, p_episodio) then
    raise exception 'kiroku_nota_llega: solo en un episodio al que ya has llegado';
  end if;
  if (select count(*) from public.notas_ep where autor = yo) >= 2000 then raise exception 'kiroku_nota_tope: como mucho 2000 notas'; end if;
  insert into public.notas_ep (autor, media_id, episodio, texto, responde_a, nota) values (yo, p_media, p_episodio, t, p_responde, p_nota)
  returning * into fila;
  return jsonb_build_object('id', fila.id, 'media_id', fila.media_id, 'episodio', fila.episodio, 'texto', fila.texto,
    'responde_a', fila.responde_a, 'creado', fila.creado, 'nota', fila.nota, 'mia', true);
end $$;
revoke all on function public.kiroku_nota_escribe(integer, integer, text, uuid, numeric) from public, anon;
grant execute on function public.kiroku_nota_escribe(integer, integer, text, uuid, numeric) to authenticated;

-- Cambiar una nota tuya: el texto y la puntuación (null = sin puntuar)
create or replace function public.kiroku_nota_edita(p_id uuid, p_texto text, p_nota numeric default null)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  yo   uuid := auth.uid();
  t    text := btrim(coalesce(p_texto, ''));
  fila public.notas_ep;
begin
  if yo is null then raise exception 'kiroku_nota_sesion: hace falta un perfil'; end if;
  if public.kiroku_baneado(yo) then raise exception 'kiroku_baneado: estás baneado'; end if;
  select * into fila from public.notas_ep n where n.id = p_id and n.autor = yo for update;
  if not found then raise exception 'kiroku_nota_falta: esa nota ya no está'; end if;
  if fila.responde_a is not null then p_nota := null; end if;
  if p_nota is not null and not (p_nota between 0 and 10 and p_nota * 2 = trunc(p_nota * 2)) then raise exception 'kiroku_nota_puntos: de 0 a 10, en medios puntos'; end if;
  if char_length(t) > 500 or (t = '' and p_nota is null) then raise exception 'kiroku_nota_texto: de 1 a 500 caracteres'; end if;
  update public.notas_ep set texto = t, nota = p_nota, editado = now() where id = p_id returning * into fila;
  return jsonb_build_object('id', fila.id, 'texto', fila.texto, 'nota', fila.nota, 'editado', fila.editado);
end $$;
revoke all on function public.kiroku_nota_edita(uuid, text, numeric) from public, anon;
grant execute on function public.kiroku_nota_edita(uuid, text, numeric) to authenticated;

create or replace function public.kiroku_notas(p_media integer)
returns jsonb
language sql stable security definer set search_path = public
as $$
  with vis as (select public.kiroku_comentarios_visibles() as id),
  raices as (
    select n.*, public.kiroku_llego(auth.uid(), n.media_id, n.episodio) as llego
      from public.notas_ep n
     where n.media_id = p_media and n.responde_a is null
       and (n.autor = auth.uid() or (n.autor in (select id from vis) and not public.kiroku_solo_yo(n.autor, n.media_id)))
  ), abiertas as (
    select * from raices where autor = auth.uid() or llego
  ), todas as (
    select a.id, a.autor, a.episodio, a.texto, a.responde_a, a.creado, a.nota, a.editado from abiertas a
    union all
    select r.id, r.autor, r.episodio, r.texto, r.responde_a, r.creado, r.nota, r.editado
      from public.notas_ep r join abiertas a on r.responde_a = a.id
     where r.autor = auth.uid() or (r.autor in (select id from vis) and not public.kiroku_solo_yo(r.autor, r.media_id))
  )
  select jsonb_build_object(
    'puntua', true,   -- la web enseña la puntuación y «Editar»
    'notas', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'episodio', t.episodio, 'texto', t.texto, 'responde_a', t.responde_a,
        'creado', t.creado, 'nota', t.nota, 'editado', t.editado, 'mia', t.autor = auth.uid(),
        'autor', jsonb_build_object('id', p.id, 'alias', p.alias, 'nombre', p.nombre, 'avatar_url', p.avatar_url))
        order by t.episodio, t.creado)
      from todas t join public.perfiles p on p.id = t.autor), '[]'::jsonb),
    'bloqueadas', coalesce((select jsonb_agg(jsonb_build_object('episodio', b.episodio, 'n', b.n) order by b.episodio)
      from (select episodio, count(*) as n from raices where autor <> auth.uid() and not llego group by episodio) b), '[]'::jsonb))
  where auth.uid() is not null;
$$;
revoke all on function public.kiroku_notas(integer) from public, anon;
grant execute on function public.kiroku_notas(integer) to authenticated;

alter table public.mensajes add column if not exists cambio jsonb;

drop function if exists public.kiroku_escribe(uuid, text);
create or replace function public.kiroku_escribe(p_para uuid, p_texto text, p_cambio uuid default null)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  yo  uuid := auth.uid();
  t   text := btrim(coalesce(p_texto, ''));
  m   public.mensajes;
  mot text;
  tr  jsonb;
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
  -- Contestar a un intercambio: se guarda una copia de lo justo para pintarlo
  if p_cambio is not null then
    select jsonb_build_object('id', i.id, 'de', i.de, 'rareza', i.rareza,
             'da', jsonb_build_object('id', i.da, 'title', i.da_media -> 'title', 'coverImage', i.da_media -> 'coverImage'),
             'pide', jsonb_build_object('id', i.pide, 'title', i.pide_media -> 'title', 'coverImage', i.pide_media -> 'coverImage'))
      into tr from public.intercambios i
     where i.id = p_cambio and ((i.de = yo and i.para = p_para) or (i.de = p_para and i.para = yo));
    if tr is null then raise exception 'kiroku_chat_cambio: ese intercambio ya no está'; end if;
  end if;
  insert into public.mensajes (de, para, texto, cambio) values (yo, p_para, t, tr) returning * into m;
  return jsonb_build_object('id', m.id, 'de_mi', true, 'texto', m.texto, 'creado', m.creado, 'leido', m.leido, 'cambio', m.cambio - 'de', 'cambio_mio', (m.cambio ->> 'de')::uuid = yo);
end $$;
revoke all on function public.kiroku_escribe(uuid, text, uuid) from public, anon;
grant execute on function public.kiroku_escribe(uuid, text, uuid) to authenticated;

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
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'de_mi', x.de = yo, 'texto', x.texto, 'creado', x.creado, 'leido', x.leido,
           'cambio', x.cambio - 'de', 'cambio_mio', (x.cambio ->> 'de')::uuid = yo) order by x.creado), '[]'::jsonb),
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

-- 3. Repaso de seguridad: cuántas fotos tiene cada uno solo se lo dice a él
create or replace function public.kiroku_fotos_ficheros(dueno uuid)
returns integer
language sql stable security definer set search_path = public
as $$ select count(*)::integer from storage.objects where bucket_id = 'fotos' and name like dueno::text || '/%'
     and dueno = auth.uid()   -- cuántas tiene otro no es cosa tuya $$;

select exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'notas_ep' and column_name = 'nota')
   and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'mensajes' and column_name = 'cambio')
   and to_regprocedure('public.kiroku_nota_edita(uuid, text, numeric)') is not null
   and to_regprocedure('public.kiroku_nota_escribe(integer, integer, text, uuid, numeric)') is not null
   and to_regprocedure('public.kiroku_nota_escribe(integer, integer, text, uuid)') is null
   and to_regprocedure('public.kiroku_escribe(uuid, text, uuid)') is not null
   and to_regprocedure('public.kiroku_escribe(uuid, text)') is null
   and position('puntua' in pg_get_functiondef('public.kiroku_notas(integer)'::regprocedure)) > 0
   and position('cambio_mio' in pg_get_functiondef('public.kiroku_mensajes(uuid, timestamptz)'::regprocedure)) > 0
   and position('auth.uid()' in pg_get_functiondef('public.kiroku_fotos_ficheros(uuid)'::regprocedure)) > 0 as listo;

commit;
