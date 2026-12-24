#!/usr/bin/env bash
# 24-12: la copia de la base de datos, de punta a punta y sin Supabase: una base de
# mentira en Docker, copia cifrada, que en claro no quede nada, abrirla en otra y
# comparar; permisos del fichero de la clave y rotación.
set -u; cd "$(dirname "$0")/../.."; R=kiroku-red-$$; N=kiroku-orig-$$; T=$(mktemp -d); mal=0
trap 'docker rm -f "$N" >/dev/null 2>&1; docker network rm "$R" >/dev/null 2>&1; rm -rf "$T"' EXIT
ok() { if [ "$2" = "$3" ]; then echo "✓ $1"; else echo "✗ FALLA $1: «$2», y tenía que ser «$3»"; mal=1; fi; }
docker network create "$R" >/dev/null; docker run -d --rm --network "$R" --name "$N" -e POSTGRES_PASSWORD=x postgres:17-alpine >/dev/null
for i in $(seq 1 60); do docker exec "$N" pg_isready -U postgres >/dev/null 2>&1 && break; sleep 0.5; done; sleep 1
q() { docker exec -i "$N" psql -U postgres -qtA "$@"; }
q < herramientas/pruebas/pg_prep.sql >/dev/null; q < supabase/esquema.sql >/dev/null 2>&1
q -c "insert into auth.users select gen_random_uuid() from generate_series(1, 7); insert into perfiles (id, alias) select id, 'u' || row_number() over () || '_x' from auth.users; insert into entradas (usuario, media_id, titulo, tipo, estado, comentario) select id, 5, 'T', 'anime', 'visto', 'SECRETO-DE-PRUEBA' from perfiles" >/dev/null
export KIROKU_CONF="$T/conf" KIROKU_COPIAS="$T/copias" KIROKU_RED="$R" KIROKU_GUARDA=2; mkdir -p "$T/conf"
printf 'PGHOST=%s\nPGUSER=postgres\nPGPASSWORD=x\nPGDATABASE=postgres\n' "$N" > "$T/conf/copia.env"; openssl rand -base64 32 > "$T/conf/clave"
chmod 644 "$T/conf/clave"; chmod 600 "$T/conf/copia.env"
bash herramientas/copia/copia.sh >/dev/null 2>&1; ok "con la clave a la vista de otros, no sigue" $? 1
chmod 600 "$T/conf/clave"; S=$(bash herramientas/copia/copia.sh 2>&1); ok "se hace" $? 0; echo "  $S"
F=$(ls "$T"/copias/*.gpg); ok "solo la lees tú" "$(stat -c %a "$F")" 600
ok "en el fichero no se lee nada en claro" "$(grep -ac 'SECRETO-DE-PRUEBA\|PGDMP' "$F")" 0
M=$(bash herramientas/copia/mira.sh "$F" 2>&1); echo "$M"; ok "se abre entera" "$(echo "$M" | tail -1)" "Todo bien"
ok "con las 7 cuentas y las 7 entradas" "$(echo "$M" | grep -cE '(auth.users|public.perfiles|public.entradas) +7$')" 3
# Restaurar en otra base nueva, con el esquema puesto
N2=kiroku-dest-$$; docker run -d --rm --network "$R" --name "$N2" -e POSTGRES_PASSWORD=x postgres:17-alpine >/dev/null
for i in $(seq 1 60); do docker exec "$N2" pg_isready -U postgres >/dev/null 2>&1 && break; sleep 0.5; done; sleep 1
q2() { docker exec -i "$N2" psql -U postgres -qtA "$@"; }
q2 < herramientas/pruebas/pg_prep.sql >/dev/null; q2 < supabase/esquema.sql >/dev/null 2>&1
printf 'PGHOST=%s\nPGUSER=postgres\nPGPASSWORD=x\nPGDATABASE=postgres\n' "$N2" > "$T/conf/nuevo.env"
X=$(bash herramientas/copia/restaura.sh "$T/conf/nuevo.env" "$F" 2>&1); ok "restaurada en otra base" "$X" "Restaurado: 7 cuentas, 7 perfiles, 7 entradas"
H="select md5(string_agg(e::text, '|' order by id)) from entradas e"; ok "y las entradas son idénticas" "$(q2 -c "$H")" "$(q -c "$H")"
bash herramientas/copia/restaura.sh "$T/conf/nuevo.env" "$F" >/dev/null 2>&1; ok "encima de una con perfiles, se niega" $? 1
docker rm -f "$N2" >/dev/null 2>&1
for d in 2020-01-01 2021-01-01; do cp "$F" "$T/copias/kiroku-$d-0000.dump.gpg"; touch -d $d "$T/copias/kiroku-$d-0000.dump.gpg"; done
bash herramientas/copia/copia.sh >/dev/null 2>&1; ok "guarda las 2 últimas y quita las viejas" "$(ls "$T"/copias | grep -c 2020)-$(ls "$T"/copias | wc -l)" "0-2"
printf 'PGHOST=no-existe\nPGUSER=postgres\nPGPASSWORD=x\n' > "$T/conf/copia.env"; A=$(ls "$T/copias" | wc -l); bash herramientas/copia/copia.sh >/dev/null 2>&1; ok "si no conecta, falla y lo dice" $? 1
ok "y no deja una copia a medias" "$(ls -A "$T/copias" | wc -l)" "$A"
[ $mal = 0 ] && echo "Todo bien" || echo "FALLOS"
