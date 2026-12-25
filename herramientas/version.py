#!/usr/bin/env python3
"""Rehace web/version.json: la lista de archivos de la web con su huella.

La usa web/sw.js para guardar la copia de sin conexión. Hay que lanzarlo
después de cambiar cualquier archivo de web/ y antes de publicar. Si se olvida
no se rompe nada: la copia sin conexión se queda en la versión anterior.

    python3 herramientas/version.py            # rehacer
    python3 herramientas/version.py --mira     # solo decir si está al día
"""
import hashlib, json, pathlib, re, sys
arg = [a for a in sys.argv[1:] if not a.startswith("--")]
WEB = pathlib.Path(arg[0]) if arg else pathlib.Path(__file__).resolve().parent.parent / "web"
# sw.js lo guarda el navegador aparte; lo de buscadores y compartir no hace falta sin conexión
FUERA = {"version.json", "sw.js", "_headers", "robots.txt", "sitemap.xml", "favicon.ico", "img/og.png"}

# js/novedad.js lleva el id, la versión y el título del primer parche de
# parches.js (así el arranque no baja todas las notas)
def novedad():
    notas, nov = WEB / "js/parches.js", WEB / "js/novedad.js"
    if not (notas.exists() and nov.exists()):
        return True
    primero = notas.read_text().split("export const PARCHES = [", 1)[1]
    d = {k: re.search(rf'\b{k}: ("(?:[^"\\]|\\.)*")', primero).group(1) for k in ("id", "version", "titulo")}
    linea = "export const ULTIMO = { " + ", ".join(f"{k}: {v}" for k, v in d.items()) + " };"
    antes = nov.read_text()
    despues = re.sub(r"^export const ULTIMO = .*$", lambda _: linea, antes, count=1, flags=re.M)
    if "--mira" not in sys.argv and despues != antes:
        nov.write_text(despues)
    return despues == antes
nov_bien = novedad()

archivos = {}
for p in sorted(WEB.rglob("*")):
    ruta = p.relative_to(WEB).as_posix()
    if not p.is_file() or ruta in FUERA or ruta.startswith(("_prueba/", "visita/", "img/acceso-")) or p.name.startswith("."):
        continue
    archivos["/" if ruta == "index.html" else "/" + ruta] = hashlib.sha256(p.read_bytes()).hexdigest()[:32]
ident = hashlib.sha256(json.dumps(archivos, sort_keys=True).encode()).hexdigest()[:16]
texto = json.dumps({"id": ident, "archivos": archivos}, indent=1) + "\n"
destino = WEB / "version.json"
if "--mira" in sys.argv:
    bien = destino.exists() and destino.read_text() == texto and nov_bien
    print("al día" if bien else "SIN REHACER: python3 herramientas/version.py"); sys.exit(0 if bien else 1)
destino.write_text(texto)
print(len(archivos), "archivos,", ident)
