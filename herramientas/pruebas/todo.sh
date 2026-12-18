#!/usr/bin/env bash
# Lanza todas las pruebas de la web (Chrome sin cabeza y Supabase de imitación).
# Necesita web/_prueba/ (local) y el Chrome y puppeteer que trae HyperFrames.
#     bash herramientas/pruebas/todo.sh [nombre…]
cd "$(dirname "$0")"
export S="${S:-$(mktemp -d)}"
for f in ${@:-hoy cuentas gacha092 episodios comparar importar resumen cosm banner listas cola cola-anilist sagas donde operadores gacha recuerdos cambios ajustes tutorial parche perfil escaparate demo buscador explorar ayuda fotos amigos v095 v096 album vuelo invitar zona anchura v099 foto kofi version edit navidad misiones offline varios}; do
  printf '%-10s ' "$f"
  timeout 300 node "$f.mjs" > "$S/$f.log" 2>&1
  grep -E 'FALLA|FALLOS|Todo bien|Error:' "$S/$f.log" | tr '\n' ' ' || true; echo
done
echo "Detalle y capturas en $S"
