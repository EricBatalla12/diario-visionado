#!/usr/bin/env bash
# Comprueba desde fuera, con la clave publishable (la pública de config.js), que
# una migración ya está ejecutada en el Supabase de verdad:
#     bash herramientas/comprueba-migracion.sh supabase/migraciones/2026-12-19-navidad.sql
#
# Lee del .sql las tablas, columnas y funciones que crea y pregunta por cada una.
# Sin sesión, todo lo de KIROKU está cerrado, así que la respuesta dice si existe:
#   42501 (permiso denegado)           → existe
#   42703 / PGRST205 / PGRST202        → no existe (columna / tabla / función)
# A una función hay que llamarla con los nombres de sus parámetros: sin ellos,
# Supabase contesta PGRST202 exista o no (comprobado el 18-12). Se mandan todos
# a null. Las que la migración deja llamar a anon no se llaman (se ejecutarían
# de verdad): se avisa para mirarlas a mano.
# Lo que solo cambia el cuerpo de una función no se ve desde fuera: para eso, el
# `select … as listo` del final de la migración, que Eric ve al ejecutarla.
# Sale con 0 si todo existe y con 1 si falta algo.
set -u
cd "$(dirname "$0")/.."
F=${1:?Uso: comprueba-migracion.sh supabase/migraciones/AAAA-MM-DD-nombre.sql}
[ -f "$F" ] || { echo "No existe $F"; exit 2; }
python3 - "$F" <<'EOF'
import json, re, sys, urllib.request, urllib.error
sql = open(sys.argv[1], encoding="utf-8").read()
cfg = open("web/js/config.js", encoding="utf-8").read()
url = re.search(r'https://[a-z0-9]+\.supabase\.co', cfg).group(0)
clave = re.search(r'sb_publishable_[A-Za-z0-9_-]+', cfg).group(0)
# Los comentarios fuera: pueden nombrar cosas que la migración no crea
limpio = re.sub(r'--[^\n]*', '', sql)

def pide(ruta, datos=None):
    req = urllib.request.Request(url + "/rest/v1/" + ruta, data=None if datos is None else json.dumps(datos).encode(),
                                 headers={"apikey": clave, "Content-Type": "application/json", "User-Agent": "kiroku-comprueba"})
    try:
        with urllib.request.urlopen(req, timeout=20) as r: return r.status, {}
    except urllib.error.HTTPError as e:
        try: return e.code, json.loads(e.read() or b"{}")
        except Exception: return e.code, {}

tablas = sorted(set(re.findall(r'create table if not exists public\.(\w+)', limpio, re.I)))
columnas = sorted(set(re.findall(r'alter table public\.(\w+) add column if not exists (\w+)', limpio, re.I)))
funciones = {}
for nombre, params in re.findall(r'create or replace function public\.(\w+)\s*\(([^)]*)\)', limpio, re.I):
    funciones[nombre] = [p.split()[0] for p in params.split(",") if p.strip()]
anon = set(re.findall(r'grant execute on function public\.(\w+)\([^)]*\) to [^;]*\banon\b', limpio, re.I))
# Las internas (sin permiso para nadie de fuera: solo las llama otra función) no se ven desde fuera
cerradas = set(re.findall(r'revoke all on function public\.(\w+)\([^)]*\) from [^;]*\bauthenticated\b', limpio, re.I))
internas = cerradas - set(re.findall(r'grant execute on function public\.(\w+)\([^)]*\) to [^;]*\bauthenticated\b', limpio, re.I))
mal = 0
def linea(bien, que, extra=""):
    global mal
    if bien is False: mal += 1
    print(("  ✓ " if bien else "  ✗ FALTA " if bien is False else "  ? ") + que + (f" — {extra}" if extra else ""))

for t in tablas:
    s, r = pide(f"{t}?select=*&limit=0")
    linea(True if s == 200 or r.get("code") == "42501" else False if r.get("code") == "PGRST205" else None, f"tabla {t}", r.get("code") or str(s))
for t, c in columnas:
    s, r = pide(f"{t}?select={c}&limit=0")
    linea(True if s == 200 or r.get("code") == "42501" else False if r.get("code") in ("42703", "PGRST205") else None, f"columna {t}.{c}", r.get("code") or str(s))
for f, ps in sorted(funciones.items()):
    if f in anon: linea(None, f"función {f}", "la puede llamar anon: no se llama; mírala a mano"); continue
    if f in internas: linea(None, f"función {f}", "interna (solo la llama otra función): la comprueba el «listo»"); continue
    s, r = pide(f"rpc/{f}", {p: None for p in ps})
    linea(True if r.get("code") == "42501" else False if r.get("code") == "PGRST202" else None, f"función {f}({', '.join(ps)})", r.get("code") or str(s))
if not (tablas or columnas or funciones): print("  ? La migración no crea tablas, columnas ni funciones: solo vale su «listo».")
print("\nFalta algo: ¿se ejecutó la migración entera?" if mal else "\nTodo lo de la migración existe.")
sys.exit(1 if mal else 0)
EOF
