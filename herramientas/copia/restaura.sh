#!/usr/bin/env bash
# Mete una copia en un proyecto NUEVO de Supabase, ya con supabase/esquema.sql ejecutado
# (docs/copias.md). Se niega si allí ya hay perfiles: nunca encima de lo que está en marcha.
#     bash herramientas/copia/restaura.sh ~/.config/kiroku/nuevo.env [fichero.dump.gpg]
set -euo pipefail
ENVF="${1:?falta el fichero con los datos del proyecto nuevo}"; CONF="${KIROKU_CONF:-$HOME/.config/kiroku}"; DEST="${KIROKU_COPIAS:-$HOME/Copias/kiroku}"
F="${2:-$(ls -1t "$DEST"/kiroku-*.dump.gpg | head -1)}"; IMAGEN="${KIROKU_PG:-postgres:17-alpine}"
pg() { docker run -i --rm ${KIROKU_RED:+--network "$KIROKU_RED"} --env-file "$ENVF" "$IMAGEN" "$@"; }
N=$(pg psql -qtA -c "select count(*) from public.perfiles") || { echo "✗ No conecta, o allí falta ejecutar supabase/esquema.sql"; exit 1; }
[ "$N" = 0 ] || { echo "✗ Allí ya hay $N perfiles: no se toca. Esto es solo para un proyecto nuevo."; exit 1; }
abre() { gpg --batch --quiet --pinentry-mode loopback --passphrase-file "$CONF/clave" -d "$F"; }
sql() { abre | docker run -i --rm "$IMAGEN" pg_restore --data-only --no-owner "$@" -f -; }
# Todo o nada, sin disparadores (los topes y avisos no tienen que saltar al restaurar)
{ echo "begin; set local session_replication_role = replica;"
  # lo que el esquema deja puesto de serie (ajustes con una fila), fuera antes de meter lo tuyo
  echo "do \$\$ declare t text; begin for t in select tablename from pg_tables where schemaname = 'public' loop execute format('delete from public.%I', t); end loop; end \$\$;"
  sql --schema=auth -t users -t identities | grep -vE "^(SET|SELECT pg_catalog.set_config)"
  sql --schema=public | grep -vE "^(SET|SELECT pg_catalog.set_config)"
  echo "commit;"; } | pg psql -q -v ON_ERROR_STOP=1 >/dev/null
pg psql -qtA -c "select 'Restaurado: ' || (select count(*) from auth.users) || ' cuentas, ' || (select count(*) from public.perfiles) || ' perfiles, ' || (select count(*) from public.entradas) || ' entradas'"
