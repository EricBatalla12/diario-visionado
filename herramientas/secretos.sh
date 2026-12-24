#!/usr/bin/env bash
# Busca claves secretas en el código y en TODO el historial de git, y fallos conocidos en
# la única dependencia (supabase-js). La clave publishable de Supabase es pública y no
# cuenta. Nunca enseña la clave: solo dónde está.
#     bash herramientas/secretos.sh
set -u; cd "$(dirname "$0")/.."; mal=0
P='sb_secret_[A-Za-z0-9_-]{10,}|eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|AKIA[0-9A-Z]{16}|AIza[A-Za-z0-9_-]{35}|GOCSPX-[A-Za-z0-9_-]{20,}|sk_live_[A-Za-z0-9]{16,}|-----BEGIN [A-Z ]*PRIVATE KEY|postgres(ql)?://[^:@/ ]+:[^@/ []{6,}@'
A=$(git grep -lIE -e "$P" -- . ':!herramientas/secretos.sh' || true)
[ -z "$A" ] && echo "✓ en el código, nada" || { echo "✗ FALLA hay algo en:"; echo "$A"; mal=1; }
n=0; H=""
while read -r c; do n=$((n + 1)); f=$(git show --format= -U0 "$c" -- . ':!herramientas/secretos.sh' | grep -E '^\+' | grep -cE -e "$P"); [ "$f" = 0 ] || H="$H $c"; done < <(git rev-list --all)
[ -z "$H" ] && echo "✓ en los $n commits del historial, nada" || { echo "✗ FALLA en el historial:$H (hay que cambiar esa clave: borrarla del código no basta)"; mal=1; }
V=$(grep -oE 'supabase-js [0-9.]+' web/js/vendor/supabase.js | head -1 | cut -d' ' -f2)
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; echo "{\"name\":\"x\",\"version\":\"1.0.0\",\"dependencies\":{\"@supabase/supabase-js\":\"$V\"}}" > "$T/package.json"
if (cd "$T" && npm i --package-lock-only --ignore-scripts >/dev/null 2>&1); then
  if (cd "$T" && npm audit >"$T/a.txt" 2>&1); then echo "✓ supabase-js $V, sin fallos conocidos"; else echo "✗ FALLA supabase-js $V:"; tail -15 "$T/a.txt"; mal=1; fi
else echo "· sin red: no se ha podido mirar supabase-js $V"; fi
[ $mal = 0 ] && echo "Todo bien" || { echo "FALLOS"; exit 1; }
