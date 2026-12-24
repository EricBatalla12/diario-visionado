#!/usr/bin/env bash
# Prueba la base de datos en Docker (postgres:16-alpine) con la réplica mínima
# de Supabase de pg_prep.sql. Monta dos bases:
#   · «nueva»: esquema.sql dos veces (instalación de cero, idempotente)
#   · «vieja»: el esquema.sql de `main` (o de BASE=commit) y luego las migraciones dadas, dos veces
# Compara la estructura de las dos (tienen que salir iguales) y lanza cada
# prueba en las dos.
#     bash herramientas/pruebas/pg.sh "migración1.sql migración2.sql" prueba.sql…
# Las migraciones, relativas a supabase/migraciones/. Imprime «Todo bien» o FALLA.
# YA="m1.sql m2.sql" (opcional): las que ya están ejecutadas en Supabase, que se
# aplican una sola vez antes de las nuevas (las nuevas, dos veces). Hace falta
# cuando una nueva redefine una vista con una columna más: la de antes ya no se
# puede volver a ejecutar encima, ni hace falta.
set -u
cd "$(dirname "$0")/../.."
MIGS=$1; shift
N=kiroku-pg-$$
docker run -d --rm --name "$N" -e POSTGRES_PASSWORD=x postgres:16-alpine >/dev/null || exit 1
trap 'docker rm -f "$N" >/dev/null 2>&1' EXIT
for i in $(seq 1 40); do docker exec "$N" pg_isready -U postgres >/dev/null 2>&1 && break; sleep 0.5; done
sleep 1
docker cp supabase "$N":/kiroku-supabase >/dev/null
psql() { docker exec -i "$N" psql -U postgres -v ON_ERROR_STOP=1 -q "$@"; }
fallos=0
monta() {   # $1 = base; el resto, ficheros en orden
  local base=$1; shift
  psql -c "create database $base" >/dev/null || return 1
  psql -d "$base" < herramientas/pruebas/pg_prep.sql >/dev/null || return 1
  for f in "$@"; do
    if ! psql -d "$base" < "$f" > /tmp/kiroku-pg-$$.log 2>&1; then echo "FALLA al cargar $f en $base:"; tail -5 /tmp/kiroku-pg-$$.log; return 1; fi
  done
}
VIEJO=$(mktemp); git show "${BASE:-main}:supabase/esquema.sql" > "$VIEJO"
LISTA=(); for m in $MIGS; do LISTA+=("supabase/migraciones/$m"); done
PREVIAS=(); for m in ${YA:-}; do PREVIAS+=("supabase/migraciones/$m"); done
monta nueva supabase/esquema.sql supabase/esquema.sql || fallos=1
monta vieja "$VIEJO" ${PREVIAS[@]+"${PREVIAS[@]}"} "${LISTA[@]}" "${LISTA[@]}" || fallos=1
if [ $fallos = 0 ]; then
  estructura() { docker exec "$N" pg_dump -U postgres -s -d "$1" | grep -v '^--' | grep -v '^$' | grep -vE '^.(un)?restrict ' | sort; }
  if diff <(estructura nueva) <(estructura vieja) > /tmp/kiroku-pg-diff-$$.txt; then echo "✓ nueva ×2 y actualización dan la misma estructura"
  else echo "✗ FALLA: la estructura no coincide"; head -40 /tmp/kiroku-pg-diff-$$.txt; fallos=1; fi
  for t in "$@"; do for base in nueva vieja; do
    echo "── $t en $base"
    salida=$(psql -d "$base" < "$t" 2>&1)
    echo "$salida" | grep -v '^$'
    echo "$salida" | grep -qE '✗|ERROR' && fallos=1
  done; done
fi
rm -f "$VIEJO" /tmp/kiroku-pg-$$.log /tmp/kiroku-pg-diff-$$.txt
[ $fallos = 0 ] && echo "Todo bien" || echo "FALLOS"
