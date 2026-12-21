-- ── Preferencias (1.0, H) ────────────────────────────────────────────────────
-- Tabla `preferencias`: los géneros que no quieres ver en Explorar, «Esta
-- temporada» y la mezcla, guardados en tu cuenta para que valgan en todos tus
-- dispositivos. Solo la lee y la escribe su dueño. Sin esta migración, la web los
-- guarda solo en ese navegador. Se puede ejecutar dos veces.
begin;

create table if not exists public.preferencias (
  usuario        uuid primary key default auth.uid() references public.perfiles (id) on delete cascade,
  generos_fuera  text[] not null default '{}'
                 check (cardinality(generos_fuera) <= 30 and char_length(array_to_string(generos_fuera, ',')) <= 600),
  actualizado    timestamptz not null default now()
);
alter table public.preferencias enable row level security;
revoke all on public.preferencias from anon, authenticated;
grant select, insert, update on public.preferencias to authenticated;
drop policy if exists "preferencias: las mías" on public.preferencias;
create policy "preferencias: las mías" on public.preferencias for all to authenticated
  using (usuario = (select auth.uid()))
  with check (usuario = (select auth.uid()));

select to_regclass('public.preferencias') is not null
   and exists (select 1 from pg_policies where tablename = 'preferencias' and policyname = 'preferencias: las mías') as listo;

commit;
