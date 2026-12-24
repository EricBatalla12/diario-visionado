#!/usr/bin/env python3
"""Hace web/_prueba/ donde no está (GitHub Actions): la carpeta no va en git.

    python3 herramientas/pruebas/prepara.py

La página de pruebas sale de web/index.html, como la de la visita. No lleva el modo
demo (demo.js), que solo vive en el PC de Eric: demo.mjs no se lanza allí. Si la
carpeta ya existe no toca nada.
"""
import base64, hashlib, json, pathlib, re, shutil, sys
RAIZ = pathlib.Path(__file__).resolve().parents[2]
WEB, P = RAIZ / "web", RAIZ / "web/_prueba"
if P.exists():
    sys.exit("web/_prueba/ ya existe: no se toca")
MAPA = json.dumps({"imports": {"/js/vendor/supabase.js": "/_prueba/fake-sb.js", "/js/config.js": "/_prueba/config.js"}}, separators=(",", ":"))
sha = base64.b64encode(hashlib.sha256(MAPA.encode()).digest()).decode()
h = (WEB / "index.html").read_text()
h = h.replace("script-src 'self'", f"script-src 'self' 'sha256-{sha}'", 1)
h = re.sub(r'\s*<link rel="(modulepreload|preconnect|manifest)"[^>]*>', "", h)
h = re.sub(r'(href|src)="(css|js|img)/', r'\1="/\2/', h)
h = h.replace('<script src="/js/segura.js">', f'<script type="importmap">{MAPA}</script>\n  <script src="/js/segura.js">', 1)
assert MAPA in h and sha in h
c = (WEB / "js/config.js").read_text()
for k, v in (("SUPABASE_URL", "https://falso.local"), ("SUPABASE_ANON_KEY", "falsa")):
    c, n = re.subn(rf'(export const {k}\s*=\s*)"[^"]*"', rf'\1"{v}"', c)
    assert n == 1, k
P.mkdir()
(P / "index.html").write_text(h)
(P / "config.js").write_text(c)
(P / "fake-sb.js").write_text('export * from "/visita/fake-sb.js";\n')
shutil.copy(RAIZ / "datos/semilla.json", P / "semilla.json")
print("Hecha web/_prueba/")
