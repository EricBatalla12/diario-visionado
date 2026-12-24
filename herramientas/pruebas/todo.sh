#!/usr/bin/env bash
# Lanza todas las pruebas de la web (Chrome sin cabeza y Supabase de imitación).
# Necesita web/_prueba/ (local) y el Chrome y puppeteer que trae HyperFrames.
#     bash herramientas/pruebas/todo.sh [nombre…]
cd "$(dirname "$0")"
export S="${S:-$(mktemp -d)}"
for f in ${@:-hoy cuentas gacha092 episodios comparar importar resumen cosm banner listas cola cola-anilist sagas donde operadores gacha gacha-servidor recuerdos cambios ajustes tutorial parche perfil escaparate demo buscador explorar ayuda fotos amigos v095 v096 album vuelo invitar zona anchura v099 foto kofi version edit navidad trailer ir comentarios ak instalar legal borrar orden pausa diario notas reacciones barra canon privtitulo mezcla gusto presentacion generos apartados compartir calendario noticias votacion mensajes visita rapido menu otros terminados estrecho hitos editar limpia pulido fresco arreglos cambio-chat noencontrada historial fallos enlace repaso misiones offline copia varios}; do
  printf '%-10s ' "$f"
  timeout 300 node "$f.mjs" > "$S/$f.log" 2>&1
  grep -E 'FALLA|FALLOS|Todo bien|Error:' "$S/$f.log" | tr '\n' ' ' || true; echo
done
echo "Detalle y capturas en $S"
