#!/usr/bin/env python3
"""Baja las fuentes de la web a web/fuentes/ y rehace web/css/fuentes.css.

Desde la 1.0.3 las fuentes las sirve KIROKU: antes las pedía a Google cada
navegador (y Google veía la dirección de quien entraba). Las latinas se guardan
en sus dos trozos de siempre (latín y latín extendido). Las japonesas enteras son
varios megas: van solo con el latín y los caracteres que salen en el código. Lo
demás (un título en japonés, un nombre) sale con la letra del dispositivo.

Si se añade un kanji nuevo a la interfaz hay que volver a lanzarlo (publica.sh lo
hace). Solo sale a internet si han cambiado los caracteres.

    python3 herramientas/fuentes.py            # rehacer si hace falta
    python3 herramientas/fuentes.py --todo     # bajarlas todas otra vez
    python3 herramientas/fuentes.py --mira     # solo decir si está al día
"""
import hashlib, pathlib, re, sys, urllib.parse, urllib.request
WEB = pathlib.Path(__file__).resolve().parent.parent / "web"
DEST, CSS = WEB / "fuentes", WEB / "css" / "fuentes.css"
texto = "".join(p.read_text() for p in [WEB / "index.html", *sorted((WEB / "js").rglob("*.js"))] if "vendor" not in p.parts)
# Todo lo que no es una letra latina ni un emoji: kanji, kana y signos (→ ★ ∞ …)
raros = sorted({c for c in texto if "‐" <= c <= "⟿" or "　" <= c <= "鿿" or "＀" <= c <= "￯"})
latin = [chr(i) for i in (*range(0x20, 0x7F), *range(0xA0, 0x180))]
marca = hashlib.sha256("".join(raros).encode()).hexdigest()[:16]

LATINAS = {"chakra-petch": "Chakra+Petch:wght@400;500;600;700", "jetbrains-mono": "JetBrains+Mono:wght@400;600;800",
           "cormorant-garamond": "Cormorant+Garamond:ital,wght@0,500;0,600;1,500;1,600"}   # la última, solo la zona
JAPONESAS = {"shippori-mincho-b1": "Shippori+Mincho+B1:wght@800", "zen-kaku-gothic-new": "Zen+Kaku+Gothic+New:wght@400;700", "dela-gothic-one": "Dela+Gothic+One"}
# Con el navegador de ahora, Google da woff2
CAB = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36"}
def baja(url):
    assert url.startswith(("https://fonts.googleapis.com/", "https://fonts.gstatic.com/")), url
    return urllib.request.urlopen(urllib.request.Request(url, headers=CAB), timeout=30).read()

bien = CSS.exists() and f"caracteres {marca}" in CSS.read_text()
if "--mira" in sys.argv:
    print("al día" if bien else "SIN REHACER: python3 herramientas/fuentes.py"); sys.exit(0 if bien else 1)
if bien and "--todo" not in sys.argv:
    print(len(raros), "caracteres japoneses y signos: sin cambios"); sys.exit()

DEST.mkdir(exist_ok=True)
caras, nuevos = [], {}
def cara(nombre, bloque, trozo=""):
    v = lambda k: re.search(rf"{k}:\s*([^;]+);", bloque)
    datos = nuevos.get(url := re.search(r"url\((https://[^)]+)\)", bloque).group(1)) or baja(url)
    assert datos[:4] == b"wOF2", url
    nuevos[url] = datos
    f = f"{nombre}{trozo}-{hashlib.sha256(datos).hexdigest()[:8]}.woff2"
    (DEST / f).write_bytes(datos)
    rango = v("unicode-range")
    caras.append(f'@font-face {{ font-family: {v("font-family").group(1)}; font-style: {v("font-style").group(1)}; font-weight: {v("font-weight").group(1)}; font-display: swap; '
                 f'src: url("../fuentes/{f}") format("woff2");{f" unicode-range: {rango.group(1)};" if rango else ""} }}')
    return f
usados = set()
for n, fam in LATINAS.items():
    css = baja(f"https://fonts.googleapis.com/css2?family={fam}&display=swap").decode()
    for trozo, bloque in re.findall(r"/\* ([\w-]+) \*/\s*(@font-face \{.*?\})", css, re.S):
        if trozo in ("latin", "latin-ext"): usados.add(cara(n, bloque, "-" + trozo))
for n, fam in JAPONESAS.items():
    # Dela Gothic One es solo de adorno: sin acentos. Cada tanda va aparte: con más
    # de unos 500 caracteres Google no hace caso y manda la fuente entera
    for letras in ["".join(raros), "".join(c for c in latin if c.isascii() or not n.startswith("dela"))]:
        css = baja(f"https://fonts.googleapis.com/css2?family={fam}&display=swap&text={urllib.parse.quote(letras)}").decode()
        bloques = re.findall(r"@font-face \{.*?\}", css, re.S)
        assert len(bloques) <= 2, f"{n}: Google ha mandado la fuente entera"
        for b in bloques: usados.add(cara(n, b))
for f in DEST.glob("*.woff2"):
    if f.name not in usados: f.unlink()
CSS.write_text(f"/* Hecho por herramientas/fuentes.py: no editar a mano (caracteres {marca}). Licencia de las fuentes: fuentes/OFL.txt */\n" + "\n".join(caras) + "\n")
print(len(raros), "caracteres japoneses y signos;", len(usados), "archivos,", sum((DEST / f).stat().st_size for f in usados) // 1024, "KB")
