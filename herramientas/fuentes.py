#!/usr/bin/env python3
"""Rehace web/js/fuentes.js con los caracteres japoneses que usa la interfaz.

La fuente de los kanji decorativos (Dela Gothic One) se pide solo con los
caracteres que salen en el código: entera son 30 KB de CSS. Si se añade un
kanji nuevo a la interfaz, hay que volver a lanzarlo; si no, ese kanji sale
con Zen Kaku Gothic New, que está entera.

    python3 herramientas/fuentes.py
"""
import pathlib, re, urllib.parse
WEB = pathlib.Path(__file__).resolve().parent.parent / "web"
texto = "".join(p.read_text() for p in [WEB / "index.html", *sorted((WEB / "js").rglob("*.js"))] if p.name != "fuentes.js")
jp = sorted(set(re.findall(r"[　-ヿ一-鿿＀-￯∞…]", texto)))
ascii_ = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"
dela = urllib.parse.quote("".join(jp) + ascii_)
(WEB / "js" / "fuentes.js").write_text(f'''// Hecho por herramientas/fuentes.py: no editar a mano.
// Las fuentes japonesas se piden aparte para que no retrasen el primer
// pintado: su hoja de estilos es grande (trae cientos de trozos) y con
// display=swap el texto ya se ve mientras llegan.
for (const href of [
  "https://fonts.googleapis.com/css2?family=Shippori+Mincho+B1:wght@800&family=Zen+Kaku+Gothic+New:wght@400;700&display=swap",
  "https://fonts.googleapis.com/css2?family=Dela+Gothic+One&display=swap&text={dela}",
]) {{
  const l = document.createElement("link");
  l.rel = "stylesheet";
  l.href = href;
  document.head.append(l);
}}
''')
print(len(jp), "caracteres japoneses")
