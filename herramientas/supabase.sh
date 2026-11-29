#!/usr/bin/env bash
# Rehace web/js/vendor/supabase.js: la librería de Supabase, empaquetada y
# servida desde KIROKU (antes venía de jsDelivr en 9 peticiones).
#
# Solo lleva lo que se usa (sesión y base de datos). El tiempo real, los
# ficheros y las funciones se cambian por huecos: son más de un tercio del peso.
#
#     bash herramientas/supabase.sh [versión]
set -euo pipefail
V="${1:-2.118.0}"
DESTINO="$(cd "$(dirname "$0")/.." && pwd)/web/js/vendor/supabase.js"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT; cd "$T"
npm init -y >/dev/null
# --ignore-scripts: nada de lo descargado se ejecuta al instalar
npm i --ignore-scripts --no-audit --no-fund "@supabase/supabase-js@$V" esbuild@0.25.0 >/dev/null
cat > tiemporeal.mjs <<'JS'
export class RealtimeClient { constructor() {} setAuth() {} getChannels() { return []; } channel() { throw new Error("Sin tiempo real"); } removeChannel() {} removeAllChannels() {} }
JS
cat > ficheros.mjs <<'JS'
export class StorageClient {} export class StorageApiError extends Error {}
JS
cat > funciones.mjs <<'JS'
export class FunctionsClient {} export const FunctionRegion = {};
export class FunctionsError extends Error {} export class FunctionsFetchError extends Error {} export class FunctionsHttpError extends Error {} export class FunctionsRelayError extends Error {}
JS
echo 'export { createClient } from "@supabase/supabase-js";' > entrada.mjs
# esbuild trae su binario aparte; sin scripts de instalación hay que llamarlo por su paquete
ESB="$(ls node_modules/@esbuild/*/bin/esbuild | head -1)"
"$ESB" entrada.mjs --bundle --format=esm --minify --target=es2022 --platform=browser --legal-comments=none \
  --alias:@supabase/realtime-js=./tiemporeal.mjs --alias:@supabase/storage-js=./ficheros.mjs --alias:@supabase/functions-js=./funciones.mjs \
  --banner:js="/* @supabase/supabase-js $V (MIT, github.com/supabase/supabase-js). Hecho por herramientas/supabase.sh: no editar a mano. */" \
  --outfile="$DESTINO"
ls -l "$DESTINO"; gzip -c "$DESTINO" | wc -c
