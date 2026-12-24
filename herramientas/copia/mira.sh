#!/usr/bin/env bash
# Comprueba una copia de verdad: la abre en un Postgres de usar y tirar (Docker, en tu
# PC) y cuenta lo que hay. No toca Supabase.
#     bash herramientas/copia/mira.sh [fichero.dump.gpg]     (sin nada, la última)
set -euo pipefail
CONF="${KIROKU_CONF:-$HOME/.config/kiroku}"; DEST="${KIROKU_COPIAS:-$HOME/Copias/kiroku}"; IMAGEN="${KIROKU_PG:-postgres:17-alpine}"
F="${1:-$(ls -1t "$DEST"/kiroku-*.dump.gpg | head -1)}"; N=kiroku-mira-$$
docker run -d --rm --network none --name "$N" -e POSTGRES_PASSWORD=x "$IMAGEN" >/dev/null; trap 'docker rm -f "$N" >/dev/null 2>&1' EXIT
for i in $(seq 1 60); do docker exec "$N" pg_isready -U postgres >/dev/null 2>&1 && break; sleep 0.5; done; sleep 1
q() { docker exec -i "$N" psql -U postgres -qtA "$@"; }
q -c "create role anon; create role authenticated; create role service_role; create role supabase_auth_admin; create role supabase_admin; create role dashboard_user; create schema extensions; create extension pgcrypto schema extensions; drop schema public" >/dev/null 2>&1 || true
gpg --batch --quiet --pinentry-mode loopback --passphrase-file "$CONF/clave" -d "$F" | docker exec -i "$N" pg_restore -U postgres -d postgres --no-owner --no-privileges 2>/tmp/kiroku-mira-$$.log || true
echo "Copia: $(basename "$F")"
for t in auth.users public.perfiles public.entradas public.cartas public.gacha public.logros public.mensajes public.notas_ep; do printf '  %-20s %s\n' "$t" "$(q -c "select count(*) from $t" 2>/dev/null || echo 'FALTA')"; done
T=$(q -c "select count(*) from pg_tables where schemaname = 'public'"); echo "  tablas de KIROKU: $T"
E=$(grep -c "error: could not execute" /tmp/kiroku-mira-$$.log || true); echo "  avisos al cargar: $E"; [ "$E" = 0 ] || grep "ERROR:" /tmp/kiroku-mira-$$.log | sort | uniq -c | head -5
rm -f /tmp/kiroku-mira-$$.log; [ "$T" -ge 30 ] && echo "Todo bien" || { echo "FALLOS"; exit 1; }
