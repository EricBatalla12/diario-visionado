#!/usr/bin/env python3
"""«Echar un vistazo» (1.0, AA): rehace lo que sirve la página /visita/.

    python3 herramientas/visita.py          # rehace web/visita/index.html
    python3 herramientas/visita.py --mira   # solo dice si está al día (falla si no)
    python3 herramientas/visita.py --datos  # además, web/visita/datos.json

index.html sale de web/index.html: el mismo HTML con tres cambios.
  1. Antes que nada, /visita/aislar.js (no es un módulo: corre antes que la web)
     cambia localStorage por sessionStorage y quita IndexedDB. Así la visita no
     lee ni pisa nada de la web de verdad (tu sesión, tu copia sin conexión, tus
     ajustes) y se borra sola al cerrar la pestaña.
  2. Un mapa de importación cambia supabase-js por la imitación (fake-sb.js) y
     config.js por /visita/config.js.
  3. La CSP no deja hablar con Supabase: aunque algo se colara, el navegador no
     conectaría con la base de datos de verdad.
Las rutas pasan a absolutas (la página está en /visita/) y no lleva <base>:
los enlaces #/… se quedan en la visita.

datos.json (los datos de ejemplo) sale de web/_prueba/demo.json, que no está
en git: el archivo de pruebas, sin comentarios de nadie (van unos escritos
para la visita), con «Visitante» en vez de Eric y solo lo que tiene ficha de
AniList. Las sagas, de visita-sagas.json (herramientas/visita-sagas.mjs).
"""
import base64, hashlib, json, pathlib, re, sys
RAIZ = pathlib.Path(__file__).resolve().parent.parent
WEB = RAIZ / "web"
SUPA = "https://ihxokfwwoxzrynhfoips.supabase.co"
MAPA = json.dumps({"imports": {"/js/vendor/supabase.js": "/visita/supabase.js", "/js/config.js": "/visita/config.js"}}, separators=(",", ":"))

def html():
    h = (WEB / "index.html").read_text()
    sha = base64.b64encode(hashlib.sha256(MAPA.encode()).digest()).decode()
    def csp(m):
        c = m.group(1).replace(" " + SUPA, "")
        c = c.replace("script-src 'self'", f"script-src 'self' 'sha256-{sha}'")
        return f'<meta http-equiv="Content-Security-Policy" content="{c}">'
    h, n = re.subn(r'<meta http-equiv="Content-Security-Policy" content="([^"]*)">', csp, h)
    assert n == 1, "sin CSP en web/index.html"
    assert SUPA not in re.search(r'Content-Security-Policy" content="([^"]*)"', h).group(1)
    # Nada que precargue ni avise de Supabase o de los módulos que se cambian
    h = re.sub(r'\s*<link rel="preconnect" href="' + re.escape(SUPA) + r'"[^>]*>', "", h)
    h = re.sub(r'\s*<link rel="modulepreload" href="js/(vendor/supabase|config)\.js">', "", h)
    # Rutas absolutas
    h = re.sub(r'(href|src)="(css|js|img|fonts)/', r'\1="/\2/', h)
    h = h.replace('href="manifest.webmanifest"', 'href="/manifest.webmanifest"')
    cab = ('<meta charset="utf-8">\n'
           '  <!-- GENERADO por herramientas/visita.py a partir de web/index.html: no tocar a mano. -->\n'
           '  <script src="/visita/aislar.js"></script>\n'
           f'  <script type="importmap">{MAPA}</script>\n'
           '  <meta name="robots" content="noindex">')
    assert h.count('<meta charset="utf-8">') == 1
    h = h.replace('<meta charset="utf-8">', cab, 1)
    h, n = re.subn(r"<title>[^<]*</title>", "<title>KIROKU 記録 · De visita</title>", h, count=1)
    assert n == 1
    h, n = re.subn(r'<meta name="description" content="[^"]*">', '<meta name="description" content="Prueba KIROKU con una cuenta de ejemplo, sin registrarte.">', h)
    assert n == 1
    return h

# ── Datos de ejemplo ──────────────────────────────────────────────────────
YO, KAI, MIO = "11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222", "33333333-3333-4333-8333-333333333333"
BASE = "2026-12-20T12:00:00Z"   # datos.json lleva las fechas de este día; supabase.js las mueve a hoy
COMENTARIOS = {   # escritos para la visita (los de demo.json son de Eric)
    YO: {20912: "La música y cómo se cuenta cada ensayo. De lo mejor que he visto.", 1: "Episodios sueltos que, juntos, cuentan muchísimo. El final, inolvidable.",
         2001: "Pura energía de principio a fin.", 163134: "El final de temporada te deja con ganas de más.", 99750: "Llévate pañuelos.",
         172019: "La ciencia nunca había sido tan divertida.", 185874: "Animación espectacular.", 4224: "Una comedia romántica que sabe cuándo ponerse seria.",
         14813: "Diálogos muy afilados.", 185660: "Más loca que la primera, y mejor."},
    KAI: {20912: "Bonita, pero algo lenta al principio.", 1: "Un clásico que hay que ver.", 2001: "¡Rema, rema, rema!", 4224: "Me encantó Taiga."},
}
# Dos entradas de la misma ficha de AniList (ONE PIECE no va por temporadas): se quedan con
# su nombre, que es lo que las distingue. En las demás, el de AniList
TITULOS = {"one piece elbaph parte 1": "ONE PIECE: Elbaph, parte 1", "one piece parte 2 elbaf": "ONE PIECE: Elbaph, parte 2"}
MSJ = [(KAI, "¿Viste el final de Dandadan?", -26 * 60), (YO, "¡Sí! Qué locura de último episodio.", -25 * 60), (KAI, "Pues espera a leer el manga…", -25 * 60 + 4),
       (KAI, "Por cierto, te he dejado una recomendación en el buzón.", -15, ), (KAI, "Dime qué te parece cuando la veas 👀", -14)]

# Fase 5: lo que «Viendo» lleva visto. ONE PIECE, a tres episodios de estar al día
VIENDO = {"Fruits Basket (2019)": 14, "ONE PIECE: Elbaph, parte 2": 1177, "My Ribdiculous Reincarnation": 8}

def alDia(ent, base, iso):
    """Que la demo parezca usada: lo último de cada uno, de estos días, con su mes.
    supabase.js mueve luego todo (fechas, mes y año) al día en que se abre."""
    from datetime import timedelta
    sagas = json.loads((RAIZ / "herramientas/visita-sagas.json").read_text())
    def pon(e, atras, mes=True):
        cuando = base - atras
        e["creado"] = e["editado"] = iso(cuando)
        # Solo el último trimestre: con dos sueltos en septiembre, el Archivo juntaba el año entero
        if mes and cuando.month >= 10 and e["estado"] in ("visto", "revisto", "viendo"): e["anio"], e["mes"] = cuando.year, cuando.month
    for e in ent:
        m = str(e["media_id"])
        if m in sagas: e["media"] = dict(e["media"], saga=sagas[m])
        if e["media"].get("status") == "NOT_YET_RELEASED" and e["estado"] != "pendiente": e.update(estado="pendiente", nota=None, progreso=0)
        if e["usuario"] == YO and e["estado"] == "viendo": e["progreso"] = VIENDO[e["titulo"]]
    def de(u): return sorted((x for x in ent if x["usuario"] == u), key=lambda x: x["editado"], reverse=True)
    # Lo tuyo: el mismo orden, con lo último de ayer; y los tres últimos meses, seguidos
    mias = de(YO); corre = base - timedelta(hours=20) - max(_fecha(x["editado"]) for x in mias)
    n10 = 0
    for e in mias:
        e["creado"] = e["editado"] = iso(_fecha(e["editado"]) + corre)
        if e["anio"] != base.year or not e["mes"]: continue
        if e["mes"] == 11 or e["estado"] == "viendo": e["mes"] = 12
        elif e["mes"] == 10 and n10 < 5: e["mes"] = 11; n10 += 1
    # Tus amigos: seis cosas cada uno en los últimos diez días, y lo demás hacia atrás.
    # Mio va del revés, para que no salgan los dos con lo mismo
    kai = de(KAI); ver = next(x for x in kai if x["estado"] == "pendiente" and (x["media"].get("episodes") or 0) >= 12 and x["media"].get("status") == "FINISHED")
    ver.update(estado="viendo", progreso=7)
    for lista, primera, paso in ((kai, 3, 39), (de(MIO)[::-1], 21, 43)):
        hechas = [x for x in lista if x["estado"] != "pendiente"]
        if ver in hechas: hechas.remove(ver); hechas.insert(0, ver)
        for i, e in enumerate(hechas + [x for x in lista if x["estado"] == "pendiente"]):
            h = primera + i * paso if i < 6 else primera + 5 * paso + (i - 5) * 170
            pon(e, timedelta(hours=h), mes=i < 18)

def _fecha(t):
    from datetime import datetime
    return datetime.fromisoformat(t.replace("Z", "+00:00"))

def datos():
    from datetime import datetime, timedelta, timezone
    d = json.loads((WEB / "_prueba/demo.json").read_text())
    base = datetime.fromisoformat(BASE.replace("Z", "+00:00"))
    iso = lambda dt: dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")
    hace = lambda **k: iso(base - timedelta(**k))
    nombre = lambda m: (m.get("title") or {}).get("english") or (m.get("title") or {}).get("romaji") or "?"
    perf = {p["id"]: p for p in d["perfiles"]}
    perf[YO].update(alias="visitante", nombre="Visitante", creado=hace(days=90), publico=False, normas=hace(days=90),
                    escaparate={"w": ["favoritos", "cartas", "ultimos", "album"], "vt": "carrusel", "fs": "podio", "ps": "ficha"})
    perf[KAI].update(creado=hace(days=300)); perf[MIO].update(creado=hace(days=200))
    ent = []
    for e in d["entradas"]:
        if not e.get("media") or e["usuario"] not in (YO, KAI): continue
        e = dict(e, titulo=TITULOS.get(e["titulo"].strip().lower()) or nombre(e["media"]), comentario=COMENTARIOS.get(e["usuario"], {}).get(e["media_id"]), recomendado_por=None)
        ent.append(e)
    # Mio: una parte de lo de Kai, con otras notas
    for i, e in enumerate([x for x in ent if x["usuario"] == KAI][:30]):
        n = e["nota"]
        ent.append(dict(e, id=f"33333333-0000-4000-8000-{i:012d}", usuario=MIO, comentario=None, nota=None if n is None else max(0, min(10, round(n + (i % 3 - 1) * .5, 1)))))
    alDia(ent, base, iso)
    mias = [x for x in ent if x["usuario"] == YO]
    # El diario: 70 días con algo casi siempre
    vis, n = [], 0
    eps = [x for x in mias if x["estado"] in ("visto", "revisto", "viendo") and (x["media"].get("episodes") or 0) >= 6]
    for dia in range(70):
        if dia % 7 in (2, 5) and dia % 3: continue
        e = eps[dia % len(eps)]; n += 1
        de = (dia * 3) % max(1, (e["media"]["episodes"] - 3)); sube = 1 + dia % 4
        cuando = base - timedelta(days=dia, hours=(dia * 5) % 9 - 1)
        vis.append({"id": n, "usuario": YO, "media_id": e["media_id"], "manga": False, "desde": de, "hasta": de + sube, "termina": dia % 11 == 0, "cuando": iso(cuando)})
    tuyos_vistos = [x for x in mias if x["estado"] == "visto" and x.get("nota")]
    # Lo que Kai te recomienda: uno de tus pendientes, que se quita de tu archivo
    kai_no = next(x for x in mias if x["estado"] == "pendiente")
    ent.remove(kai_no); mias.remove(kai_no)
    out = {
        "fecha_base": BASE,
        "perfiles": [perf[YO], perf[KAI], perf[MIO]],
        "entradas": ent,
        "cartas": [c for c in d["cartas"] if c["usuario"] in (YO, KAI)],
        "gacha": [dict(g, gastados=0, diaria=None) for g in d["gacha"] if g["usuario"] in (YO, KAI)],
        "intercambios": d.get("intercambios", []),
        "amistades": [{"de": KAI, "para": YO, "creado": hace(days=60), "aceptada": hace(days=59)}, {"de": YO, "para": MIO, "creado": hace(days=40), "aceptada": hace(days=39)}],
        "mensajes": [{"id": f"aaaaaaaa-1111-4000-8000-{i:012d}", "de": de, "para": YO if de != YO else KAI, "texto": t, "creado": iso(base + timedelta(minutes=m)),
                      "leido": None if m > -60 else iso(base + timedelta(minutes=m + 1))} for i, (de, t, m) in enumerate(MSJ)],
        "recomendaciones": [{"id": "aaaaaaaa-2222-4000-8000-000000000001", "de": KAI, "para": YO, "media_id": kai_no["media_id"], "media": kai_no["media"],
                             "mensaje": "Creo que te va a encantar.", "nota": kai_no.get("nota"), "regalo": False, "creado": hace(minutes=16)}],
        "reacciones": [{"entrada": tuyos_vistos[0]["id"], "usuario": KAI, "dueno": YO, "emoji": "🔥", "creado": hace(hours=5)},
                       {"entrada": tuyos_vistos[0]["id"], "usuario": MIO, "dueno": YO, "emoji": "❤️", "creado": hace(hours=3)}],
        "visionados": vis,
    }
    return out

if __name__ == "__main__":
    nuevo = html(); dest = WEB / "visita/index.html"
    if "--mira" in sys.argv:
        bien = dest.exists() and dest.read_text() == nuevo
        print("al día" if bien else "SIN REHACER: python3 herramientas/visita.py"); sys.exit(0 if bien else 1)
    dest.write_text(nuevo); print("web/visita/index.html")
    if "--datos" in sys.argv:
        t = json.dumps(datos(), ensure_ascii=False, separators=(",", ":"))
        (WEB / "visita/datos.json").write_text(t + "\n"); print("web/visita/datos.json", len(t) // 1024, "KB")
