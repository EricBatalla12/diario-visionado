#!/usr/bin/env bash
# Publica KIROKU de una vez: lo que antes eran ocho o diez pasos a mano.
#     bash herramientas/publica.sh -m "La 1.0: …" [--migracion supabase/migraciones/X.sql]… [--coautor "Co-Authored-By: …"] [--seco]
#     (--migracion se puede repetir, una por migración)
#
# 1. Si hay migración, comprueba desde fuera que está ejecutada (comprueba-migracion.sh):
#    la web nueva no se publica antes que su migración.
# 2. Rehace las fuentes japonesas (fuentes.py) y las huellas (version.py, siempre lo último).
# 3. Prepara el commit: los cambios de lo ya versionado (salvo .gitignore, que tiene una
#    línea local a propósito) y lo nuevo de web/, herramientas/, supabase/ y worker/
#    (sin los .~lock de LibreOffice). docs/ideas/, video/ y lo demás suelto, nunca.
# 4. Busca secretos en lo que entra (claves sb_secret_ y tokens JWT): si hay, para.
# 5. Commit en la rama actual (normalmente `pruebas`) y push de ese commit a `main`
#    (solo si es avance rápido: si main tiene otra cosa, git lo rechaza y no se pisa
#    nada). Cada push a main lo publica Cloudflare solo, en ~50 s. La `main` local se
#    pone en el mismo commit sin cambiar de rama.
# 6. Espera a que version.json publicado tenga el id nuevo y comprueba la huella de
#    cada archivo (justo al cambiar alguno sale aún viejo: se repiten a los 15 s).
# Con --seco solo dice qué entraría, sin hacer commit ni publicar nada.
# Las pruebas (todo.sh, pg.sh) no las lanza: tardan más de 20 minutos y van antes.
set -u
cd "$(dirname "$0")/.."
MSG="" COAUTOR="" SECO=0; MIGS=()
while [ $# -gt 0 ]; do
  case "$1" in
    -m) MSG=$2; shift 2 ;;
    --migracion) MIGS+=("$2"); shift 2 ;;   # se puede repetir
    --coautor) COAUTOR=$2; shift 2 ;;
    --seco) SECO=1; shift ;;
    *) echo "No entiendo «$1». Uso: publica.sh -m \"mensaje\" [--migracion archivo.sql] [--coautor \"…\"] [--seco]"; exit 2 ;;
  esac
done
[ -n "$MSG" ] || [ $SECO = 1 ] || { echo "Falta el mensaje del commit (-m)."; exit 2; }
para() { echo "✗ $*"; git reset -q 2>/dev/null; exit 1; }

RAMA=$(git branch --show-current)
git merge-base --is-ancestor main HEAD || para "main tiene commits que no están en «$RAMA»: no sería avance rápido."
[ -z "$(git diff --name-only --diff-filter=U)" ] || para "Hay conflictos sin resolver."

for MIG in "${MIGS[@]}"; do
  echo "── Migración $MIG"
  bash herramientas/comprueba-migracion.sh "$MIG" || para "La migración $MIG no está entera en Supabase: no se publica."
done

echo "── Fuentes y huellas"
python3 herramientas/fuentes.py | tail -1
python3 herramientas/visita.py | tail -1   # la página de «Echar un vistazo» sale de web/index.html
python3 herramientas/version.py | tail -1
ID=$(python3 -c "import json;print(json.load(open('web/version.json'))['id'])")

echo "── Lo que entra"
git add -u
git reset -q -- .gitignore
git status --porcelain --untracked-files=all -- web herramientas supabase worker | awk '/^\?\? / {print substr($0, 4)}' | grep -v '\.~lock' | while read -r f; do git add -- "$f"; done
git diff --cached --name-status | sed 's/^/   /'
# Lo de la rama puede estar ya en commits (uno por punto, 24-12): entonces solo hay que subirlos
HECHOS=$(git rev-list --count main..HEAD)
[ "$HECHOS" = 0 ] || { echo "   y $HECHOS commits ya hechos:"; git log --oneline main..HEAD | sed 's/^/   /'; }
[ -n "$(git diff --cached --name-only)" ] || [ "$HECHOS" != 0 ] || para "No hay nada que publicar."

if { git diff --cached -U0; git diff -U0 main HEAD; } | grep -E '^\+' | grep -qE 'sb_secret_[A-Za-z0-9_-]{10,}|eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}'; then
  para "Hay algo que parece una clave secreta en lo que entra. Revísalo antes de publicar."
fi

if [ $SECO = 1 ]; then git reset -q; echo "(en seco: no se ha hecho nada; huellas $ID)"; exit 0; fi

echo "── Commit y push"
case "$COAUTOR" in ""|Co-Authored-By:*) ;; *) COAUTOR="Co-Authored-By: $COAUTOR" ;; esac
if [ -z "$(git diff --cached --name-only)" ]; then echo "(nada suelto: se suben los commits que hay)"
elif [ -n "$COAUTOR" ]; then git commit -q -m "$MSG" -m "$COAUTOR"; else git commit -q -m "$MSG"; fi || para "No se pudo hacer el commit."
git push -q origin HEAD:main || { echo "✗ El push a main falló. El commit está en «$RAMA», sin publicar."; exit 1; }
git fetch -q . HEAD:main 2>/dev/null || git branch -f main HEAD
git log --oneline -1

echo "── Esperando a Cloudflare (huellas $ID)"
python3 - "$ID" <<'EOF'
import hashlib, json, random, sys, time, urllib.request
ID, W = sys.argv[1], "https://kiroku.el-grimorio.workers.dev"
def baja(r):
    req = urllib.request.Request(W + r + "?x=%d" % random.randint(0, 10**9), headers={"User-Agent": "kiroku-publica"})
    with urllib.request.urlopen(req, timeout=30) as f: return f.read()
for i in range(40):
    try:
        if json.loads(baja("/version.json")).get("id") == ID: break
    except Exception: pass
    time.sleep(6)
else:
    print("✗ A los 4 minutos version.json sigue sin el id nuevo. Mira el deploy en Cloudflare."); sys.exit(1)
time.sleep(8)
v = json.load(open("web/version.json"))["archivos"]
def mira(r):   # recién publicado, un archivo nuevo puede dar 404 unos segundos (22-12)
    try: return hashlib.sha256(baja(r)).hexdigest()[:32] == v[r]
    except Exception: return False
malos = [r for r in v if not mira(r)]
if malos: time.sleep(15); malos = [r for r in malos if not mira(r)]
print(f"{len(v) - len(malos)} de {len(v)} archivos con la huella buena" + (f"; mal: {', '.join(malos)}" if malos else ""))
sys.exit(1 if malos else 0)
EOF
