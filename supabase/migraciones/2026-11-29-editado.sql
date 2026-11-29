-- ============================================================================
-- KIROKU 記録 — «editado» solo cuando cambias algo tú (29-11-2026)
--
-- Se pega en Supabase → SQL Editor → Run. Es idempotente y no cambia ninguna
-- fila: solo sustituye la función del trigger. La web funciona con y sin ella.
--
-- Antes, refrescar las fichas de AniList marcaba como recién editadas todas
-- las entradas: la «Actividad» y la «Última actividad» de Operadores salían mal.
-- ============================================================================

-- `editado` lo pone la base de datos, no el navegador (relojes desajustados).
-- Solo cuenta lo que cambia el operador: refrescar la ficha de AniList (`media`)
-- cada pocas horas no es actividad, y ponía todo el archivo como recién editado.
create or replace function public.kiroku_toca_editado()
returns trigger language plpgsql as $$
begin
  if (to_jsonb(new) - 'media' - 'editado') is distinct from (to_jsonb(old) - 'media' - 'editado') then
    new.editado := now();
  else
    new.editado := old.editado;
  end if;
  return new;
end $$;
