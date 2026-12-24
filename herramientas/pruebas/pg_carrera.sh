#!/usr/bin/env bash
# 24-12: diez invocaciones a la vez con tickets para tres, y diez Recuerdos del día a
# la vez. Cada una en su conexión: lo que un .sql solo no puede probar.
set -u; cd "$(dirname "$0")/../.."; N=kiroku-carrera-$$
docker run -d --rm --name "$N" -e POSTGRES_PASSWORD=x postgres:16-alpine >/dev/null || exit 1
trap 'docker rm -f "$N" >/dev/null 2>&1' EXIT
for i in $(seq 1 40); do docker exec "$N" pg_isready -U postgres >/dev/null 2>&1 && break; sleep 0.5; done; sleep 1
q() { docker exec -i "$N" psql -U postgres -qtA "$@"; }
q < herramientas/pruebas/pg_prep.sql >/dev/null; q < supabase/esquema.sql >/dev/null 2>&1
U=00000000-0000-4000-8000-0000000ca001
q -c "insert into auth.users values ('$U'); insert into perfiles (id, alias) values ('$U', 'carrera'); insert into gacha (usuario) values ('$U') on conflict do nothing; update gacha set gastados = kiroku_techo_tickets('$U') - 3 where usuario = '$U'" >/dev/null
llama() { q -c "begin; select set_config('request.jwt.claim.sub', '$U', true); set local role authenticated; select kiroku_invoca('anime', '[{\"media_id\": $1, \"rareza\": \"n\", \"media\": {}}]', $2); commit" >/dev/null 2>&1; }
for i in $(seq 1 10); do llama "$i" null & done; wait
mal=0; mira() { if [ "$2" = "$3" ]; then echo "✓ $1 ($2)"; else echo "✗ FALLA $1: $2, y tenían que ser $3"; mal=1; fi; }
mira "10 invocaciones a la vez con 3 tickets: salen 3 cartas" "$(q -c "select sum(veces) from cartas where usuario = '$U'")" 3
mira "y no quedan tickets de menos" "$(q -c "select kiroku_techo_tickets('$U') - gastados from gacha where usuario = '$U'")" 0
for i in $(seq 11 20); do llama "$i" current_date & done; wait
mira "10 Recuerdos del día a la vez: sale 1" "$(q -c "select count(*) from cartas where usuario = '$U' and media_id > 10")" 1
# 1.0.3: lo mismo con el sorteo en la base (kiroku_tira), y a la vez que un adviento
q -c "insert into gacha_pozo (media_id, pozo, rareza, media, general) select i, 'anime', (array['n','r','sr','ssr'])[1 + i % 4], '{}', true from generate_series(1000, 1399) i; insert into gacha_estado (completo) values (now()); update gacha set gastados = kiroku_techo_tickets('$U') - 3, diaria = null where usuario = '$U'; delete from cartas where usuario = '$U'" >/dev/null
tira() { q -c "begin; select set_config('request.jwt.claim.sub', '$U', true); set local role authenticated; select kiroku_tira('anime', 1, null, $1); commit" >/dev/null 2>&1; }
for i in $(seq 1 10); do tira null & done; wait
mira "10 kiroku_tira a la vez con 3 tickets: salen 3 cartas" "$(q -c "select sum(veces) from cartas where usuario = '$U'")" 3
for i in $(seq 1 10); do tira current_date & done; wait
mira "10 Recuerdos con kiroku_tira a la vez: sale 1" "$(q -c "select sum(veces) from cartas where usuario = '$U'")" 4
[ $mal = 0 ] && echo "Todo bien" || echo "FALLOS"
