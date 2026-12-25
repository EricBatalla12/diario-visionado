#!/usr/bin/env bash
# Lanza todas las pruebas de la web (Chrome sin cabeza y Supabase de imitación).
# Necesita web/_prueba/ (local; en otra máquina la hace prepara.py) y el Chrome y
# puppeteer que trae HyperFrames (o KIROKU_CHROME y KIROKU_PUPPETEER, ver lib.mjs).
#     bash herramientas/pruebas/todo.sh [nombre…]
# PARTE=2/6 lanza solo la segunda de seis partes. OTRA=1 repite una vez la que falle
# (GitHub va a tirones). Acaba en error si alguna no dice «Todo bien».
cd "$(dirname "$0")"
export S="${S:-$(mktemp -d)}"; mkdir -p "$S"
TODAS="hoy cuentas gacha092 episodios comparar interfaz aligera orden-interfaz importar resumen cosm banner listas cola cola-anilist sagas donde operadores gacha gacha-servidor recuerdos cambios ajustes tutorial parche perfil escaparate demo buscador explorar ayuda fotos amigos v095 v096 album vuelo invitar zona anchura v099 foto kofi version edit navidad trailer ir comentarios ak instalar legal borrar orden pausa diario notas reacciones barra canon privtitulo mezcla gusto presentacion generos apartados compartir calendario noticias votacion mensajes visita rapido menu otros terminados estrecho hitos editar limpia pulido fresco arreglos cambio-chat noencontrada historial fallos enlace plataformas repaso fase0 fase1 fase2 fase3 fase4 fase5 misiones offline copia varios"
LISTA=(${@:-$TODAS}); n=${PARTE%/*}; de=${PARTE#*/}; mal=()
una() { timeout 300 node "$1.mjs" > "$S/$1.log" 2>&1; grep -q 'Todo bien' "$S/$1.log"; }
for i in "${!LISTA[@]}"; do
  f=${LISTA[$i]}
  [ -n "${PARTE:-}" ] && [ $((i % de + 1)) != "$n" ] && continue
  [ "$f" = demo ] && [ ! -f ../../web/_prueba/demo.js ] && continue   # el modo demo solo está en el PC de Eric
  printf '%-10s ' "$f"
  una "$f" || { [ -n "${OTRA:-}" ] && printf '(otra vez) ' && cp "$S/$f.log" "$S/$f-1.log" && una "$f"; } || mal+=("$f")
  grep -E 'FALLA|FALLOS|Todo bien|Error:' "$S/$f.log" | tr '\n' ' ' || true; echo
done
echo "Detalle y capturas en $S"
[ ${#mal[@]} = 0 ] || { echo "Fallan: ${mal[*]}"; exit 1; }
