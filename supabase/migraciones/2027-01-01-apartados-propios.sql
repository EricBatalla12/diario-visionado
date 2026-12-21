-- ── Apartados con nombre propio (1.0, 21-12) ────────────────────────────────
-- Eric (21-12): fuera «Disfrute» de los de serie y que cada uno pueda añadir los
-- suyos («Construcción de mundo», «Relaciones»…). Los cuatro de serie siguen
-- con su clave (historia, animacion, musica, personajes); los propios van con
-- «x:» delante del nombre («x:Relaciones»), de 1 a 30 letras, sin caracteres de
-- control. «disfrute» se sigue aceptando: lo ya puntuado se queda. Como mucho 10
-- apartados por título. Solo cambia la función del check (más permisiva: lo
-- guardado antes sigue valiendo). Se puede ejecutar dos veces.
begin;

create or replace function public.kiroku_apartados_validos(a jsonb)
returns boolean
language sql immutable set search_path = public
as $$
  select a is null or (jsonb_typeof(a) = 'object'
    and (select count(*) from jsonb_object_keys(a)) <= 10
    and not exists (
    select 1 from jsonb_each(a) x
     where not (x.key in ('historia', 'animacion', 'musica', 'personajes', 'disfrute')
                or (x.key like 'x:%' and char_length(x.key) between 3 and 32
                    and x.key !~ '[[:cntrl:]]' and btrim(substr(x.key, 3)) = substr(x.key, 3)))
        or jsonb_typeof(x.value) <> 'number'
        or (x.value)::text::numeric not between 0 and 10
        or (x.value)::text::numeric * 10 <> round((x.value)::text::numeric * 10)))
$$;
revoke all on function public.kiroku_apartados_validos(jsonb) from public, anon, authenticated;
grant execute on function public.kiroku_apartados_validos(jsonb) to authenticated;

commit;

-- Tiene que dar true
select public.kiroku_apartados_validos('{"historia": 8, "x:Construcción de mundo": 9.5, "disfrute": 7}'::jsonb)
   and not public.kiroku_apartados_validos('{"x:": 8}'::jsonb)
   and not public.kiroku_apartados_validos('{"otra": 8}'::jsonb)
   and not public.kiroku_apartados_validos('{"x: con espacio": 8}'::jsonb)
   as listo;
