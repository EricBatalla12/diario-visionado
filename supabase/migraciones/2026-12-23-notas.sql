-- ── Notas por episodio (1.0, A) ──────────────────────────────────────────────
-- Una nota corta pegada a un episodio (o capítulo) de un título: «el final del 7,
-- madre mía». Solo la lee quien ya ha llegado a ese episodio: lo comprueba la base
-- de datos con su propio archivo (progreso >= episodio, o el título terminado),
-- así que desde la web no se puede leer antes de tiempo.
--
-- La lee su autor y quien puede ver sus comentarios (kiroku_comentarios_visibles:
-- la misma regla que los comentarios, sin los baneados). Se puede contestar a una
-- nota (un nivel): la respuesta va al mismo episodio y se ve igual. Para escribir
-- hay que haber llegado a ese episodio; los baneados no escriben. Como mucho 2000
-- notas por persona. La borra su autor o el admin; al borrar una, sus respuestas.
--
-- Ejecutar en el SQL Editor ANTES de publicar la web. Tiene que dar `listo = true`.
begin;

create table if not exists public.notas_ep (
  id          uuid primary key default gen_random_uuid(),
  autor       uuid not null references public.perfiles (id) on delete cascade,
  media_id    integer not null,
  episodio    integer not null check (episodio between 1 and 100000),
  texto       text not null check (char_length(btrim(texto)) between 1 and 500),
  responde_a  uuid references public.notas_ep (id) on delete cascade,
  creado      timestamptz not null default now()
);
create index if not exists notas_ep_media_idx on public.notas_ep (media_id, episodio);
create index if not exists notas_ep_autor_idx on public.notas_ep (autor, creado desc);
create index if not exists notas_ep_responde_idx on public.notas_ep (responde_a);
alter table public.notas_ep enable row level security;
revoke all on public.notas_ep from anon, authenticated;

-- ¿Ha llegado `quien` al episodio `ep` de `media`? (en su archivo normal)
create or replace function public.kiroku_llego(p_quien uuid, p_media integer, p_ep integer)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.entradas e where e.usuario = p_quien and e.media_id = p_media
                   and (e.progreso >= p_ep or e.estado in ('visto', 'revisto')));
$$;
revoke all on function public.kiroku_llego(uuid, integer, integer) from public, anon, authenticated;

-- Escribir una nota en el episodio `p_episodio` de `p_media`, o contestar a la
-- nota `p_responde` (entonces el título y el episodio son los de esa nota).
create or replace function public.kiroku_nota_escribe(p_media integer, p_episodio integer, p_texto text, p_responde uuid default null)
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
  if char_length(t) not between 1 and 500 then raise exception 'kiroku_nota_texto: de 1 a 500 caracteres'; end if;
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
  insert into public.notas_ep (autor, media_id, episodio, texto, responde_a) values (yo, p_media, p_episodio, t, p_responde)
  returning * into fila;
  return jsonb_build_object('id', fila.id, 'media_id', fila.media_id, 'episodio', fila.episodio, 'texto', fila.texto,
    'responde_a', fila.responde_a, 'creado', fila.creado, 'mia', true);
end $$;
revoke all on function public.kiroku_nota_escribe(integer, integer, text, uuid) from public, anon;
grant execute on function public.kiroku_nota_escribe(integer, integer, text, uuid) to authenticated;

-- Las notas de `p_media` que puedes leer, con su autor y sus respuestas, y
-- cuántas hay más adelante (de quien te deja leerle) por episodio, sin el texto.
create or replace function public.kiroku_notas(p_media integer)
returns jsonb
language sql stable security definer set search_path = public
as $$
  with vis as (select public.kiroku_comentarios_visibles() as id),
  raices as (
    select n.*, public.kiroku_llego(auth.uid(), n.media_id, n.episodio) as llego
      from public.notas_ep n
     where n.media_id = p_media and n.responde_a is null
       and (n.autor = auth.uid() or n.autor in (select id from vis))
  ), abiertas as (
    select * from raices where autor = auth.uid() or llego
  ), todas as (
    select a.id, a.autor, a.episodio, a.texto, a.responde_a, a.creado from abiertas a
    union all
    select r.id, r.autor, r.episodio, r.texto, r.responde_a, r.creado
      from public.notas_ep r join abiertas a on r.responde_a = a.id
     where r.autor = auth.uid() or r.autor in (select id from vis)
  )
  select jsonb_build_object(
    'notas', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'episodio', t.episodio, 'texto', t.texto, 'responde_a', t.responde_a,
        'creado', t.creado, 'mia', t.autor = auth.uid(),
        'autor', jsonb_build_object('id', p.id, 'alias', p.alias, 'nombre', p.nombre, 'avatar_url', p.avatar_url))
        order by t.episodio, t.creado)
      from todas t join public.perfiles p on p.id = t.autor), '[]'::jsonb),
    'bloqueadas', coalesce((select jsonb_agg(jsonb_build_object('episodio', b.episodio, 'n', b.n) order by b.episodio)
      from (select episodio, count(*) as n from raices where autor <> auth.uid() and not llego group by episodio) b), '[]'::jsonb))
  where auth.uid() is not null;
$$;
revoke all on function public.kiroku_notas(integer) from public, anon;
grant execute on function public.kiroku_notas(integer) to authenticated;

-- Borrar una nota (y sus respuestas): la tuya, o cualquiera si eres admin
create or replace function public.kiroku_nota_borra(p_id uuid)
returns text
language plpgsql security definer set search_path = public
as $$
declare yo uuid := auth.uid();
begin
  if yo is null then raise exception 'kiroku_nota_sesion: hace falta un perfil'; end if;
  delete from public.notas_ep n where n.id = p_id
     and (n.autor = yo or exists (select 1 from public.admins a where a.usuario = yo));
  if not found then raise exception 'kiroku_nota_falta: esa nota ya no está'; end if;
  return 'borrada';
end $$;
revoke all on function public.kiroku_nota_borra(uuid) from public, anon;
grant execute on function public.kiroku_nota_borra(uuid) to authenticated;

select to_regclass('public.notas_ep') is not null
   and to_regprocedure('public.kiroku_notas(integer)') is not null
   and to_regprocedure('public.kiroku_nota_escribe(integer, integer, text, uuid)') is not null
   and to_regprocedure('public.kiroku_nota_borra(uuid)') is not null as listo;

commit;
