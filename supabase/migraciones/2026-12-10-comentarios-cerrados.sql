-- ============================================================================
-- KIROKU 記録 — 0.9.4: comentarios cerrados
--
-- Ejecutar DESPUÉS de publicar la web 0.9.4 (y de 2026-12-10-amigos.sql).
-- Antes no: la web 0.9.3 guarda con un upsert directo en `entradas`, y el
-- upsert necesita poder leer la columna del comentario; sin ese permiso,
-- quien tuviera abierta la web vieja no podría guardar nada.
--
-- Qué hace: ya no se puede leer `entradas.comentario` directamente. Los
-- comentarios se leen con la vista `entradas_ver`, que solo da los que te
-- dejan ver (ajuste «comentarios», ocultos por el admin, baneos), y se
-- escriben con kiroku_guarda. Se puede ejecutar más de una vez.
-- ============================================================================
begin;

revoke select on public.entradas from authenticated;
grant select (id, usuario, media_id, media, titulo, tipo, estado, nota, progreso, anio, mes, generos,
              recomendado_por, creado, editado, oculto) on public.entradas to authenticated;
-- Lo que la web 0.9.4 ya no usa: guardar sin pasar por kiroku_guarda
revoke insert, update on public.entradas from authenticated;

commit;

-- Tiene que salir «true»
select not has_column_privilege('authenticated', 'public.entradas', 'comentario', 'select')
   and has_column_privilege('authenticated', 'public.entradas', 'titulo', 'select')
   and has_table_privilege('authenticated', 'public.entradas_ver', 'select')
   and has_function_privilege('authenticated', 'public.kiroku_guarda(jsonb)', 'execute') as listo;
