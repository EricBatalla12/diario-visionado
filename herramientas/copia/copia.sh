#!/usr/bin/env bash
# Copia semanal de la base de datos de KIROKU, cifrada y fuera de Supabase (el plan
# gratuito no las hace). La lanza kiroku-copia.timer; a mano:
#     bash herramientas/copia/copia.sh
# Lee ~/.config/kiroku/copia.env (solo tuyo, 600), que rellenas tú:
#     PGHOST= PGPORT=5432 PGUSER= PGPASSWORD= PGDATABASE=postgres
# (Supabase → Connect → Session pooler). Nada de eso va al repo ni por pantalla.
# Lleva `public` (todo KIROKU) y `auth` (las cuentas). No lleva los ficheros de las
# fotos (Storage): solo su lista.
set -euo pipefail
CONF="${KIROKU_CONF:-$HOME/.config/kiroku}"; DEST="${KIROKU_COPIAS:-$HOME/Copias/kiroku}"; GUARDA="${KIROKU_GUARDA:-8}"
IMAGEN="${KIROKU_PG:-postgres:17-alpine}"
avisa() { command -v notify-send >/dev/null && notify-send -u "$1" "Copia de KIROKU" "$2" 2>/dev/null || true; }
falla() { echo "✗ $1" >&2; avisa critical "Ha fallado: $1"; exit 1; }
for f in copia.env clave; do
  [ -f "$CONF/$f" ] || falla "falta $CONF/$f (ver docs/copias.md)"
  [ "$(stat -c %a "$CONF/$f")" = 600 ] || falla "$CONF/$f lo puede leer alguien más: chmod 600"
done
umask 077; mkdir -p "$DEST"
SAL="$DEST/kiroku-$(date +%F-%H%M).dump.gpg"; TMP=$(mktemp "$DEST/.a-medias-XXXXXX"); trap 'rm -f "$TMP"' EXIT
# El volcado sale directamente al cifrado: en claro no toca el disco
docker run --rm ${KIROKU_RED:+--network "$KIROKU_RED"} --env-file "$CONF/copia.env" "$IMAGEN" \
  pg_dump -Fc --no-owner --schema=public --schema=auth \
  | gpg --batch --yes --quiet --pinentry-mode loopback --passphrase-file "$CONF/clave" --cipher-algo AES256 -c -o "$TMP" \
  || falla "no se pudo volcar la base de datos"
# Que se abra y tenga las tablas dentro, antes de darla por buena
N=$(gpg --batch --quiet --pinentry-mode loopback --passphrase-file "$CONF/clave" -d "$TMP" | docker run -i --rm "$IMAGEN" pg_restore -l | grep -c "TABLE DATA public " || true)
[ "${N:-0}" -ge 30 ] || falla "la copia salió incompleta (${N:-0} tablas)"
mv "$TMP" "$SAL"; trap - EXIT
ls -1t "$DEST"/kiroku-*.dump.gpg | tail -n +$((GUARDA + 1)) | xargs -r -d '\n' rm --
echo "✓ $SAL ($(du -h "$SAL" | cut -f1), $N tablas)"; avisa low "Hecha: $N tablas"
