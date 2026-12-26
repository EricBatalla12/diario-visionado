// Contraste, zonas táctiles, letras y ancho de lo que hay en pantalla (fase2 y fase3).
// Se ejecuta dentro de la página: p.evaluate(mide).
// Lo que no llega a 44 a propósito: el mapa de días de Estadísticas (no se toca), el
// deslizador de la nota (se arrastra), los datos enlazados de la ficha («TV · Otoño 2026»,
// texto corrido) y lo que crece solo por fuera (::after)
export const mide = () => {
  const y0 = scrollY, cajas = [...document.querySelectorAll("dialog[open]")].map((d) => [d, d.scrollTop]);
  const lin = (c) => { c /= 255; return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }, L = ([r, g, b]) => .2126 * lin(r) + .7152 * lin(g) + .0722 * lin(b);
  const cv = document.createElement("canvas").getContext("2d", { willReadFrequently: true }); cv.canvas.width = cv.canvas.height = 1;
  const rgba = (s) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = s; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const mez = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3]));
  const modal = [...document.querySelectorAll("dialog:modal")].at(-1);   // lo de detrás no se puede tocar
  const poco = [], chico = [], letras = new Set();
  for (const n of document.querySelectorAll("body *")) {
    if (n.closest("script, style, svg, .c3-cara:not(.delante), .amb-kanji, .nieve, .vacio-jp, .ap-petalo, [disabled], .demo, #demo") || !n.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const r = n.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
    const s = getComputedStyle(n), txt = [...n.childNodes].filter((c) => c.nodeType === 3 && c.data.trim()).map((c) => c.data.trim()).join(" "), q = n.tagName.toLowerCase() + "." + (n.className?.trim?.().replace(/\s+/g, ".") || "") + " «" + (txt || n.textContent.trim()).slice(0, 18) + "»";
    if (txt) {
      letras.add(s.fontFamily.split(",")[0].replace(/"/g, ""));
      let img = false, o = 1; const l = [];
      for (let x = n; x; x = x.parentElement) o *= +getComputedStyle(x).opacity;
      for (let x = n; x && x !== document.body; x = x.parentElement) { const c = getComputedStyle(x), b = rgba(c.backgroundColor); if (c.backgroundImage !== "none") img = true; if (b[3]) l.push(b); if (b[3] === 1) break; }
      if (!img && !n.closest(".carta, .kc")) { let f = [6, 6, 9]; for (const c of l.reverse()) f = mez(c, f); const c = rgba(s.color); c[3] *= o; const a = L(mez(c, f)), d = L(f), k = (Math.max(a, d) + .05) / (Math.min(a, d) + .05); if (k < 4.5) poco.push(`${k.toFixed(2)} ${q}`); }
    }
    if (!(modal && !modal.contains(n)) && n.matches("button, a[href], select, summary, [role=button]") && s.display !== "inline" && !n.closest(".demo, #demo, .dr-celdas, .pie") && !n.matches(".solo-lector, .fi-meta .fi-ir")) {
      // 26-12: lo que se ve más pequeño tiene que responder igual en 44: se toca de verdad, de
      // arriba abajo y de lado a lado. Dos zonas vecinas se reparten lo que les falta (40 vale)
      if (r.width < 43.5 || r.height < 43.5) {
        n.scrollIntoView({ block: "center", inline: "center", behavior: "instant" }); const z = n.getBoundingClientRect(), cx = z.left + z.width / 2, cy = z.top + z.height / 2;
        const mio = (x, y) => { const e = document.elementFromPoint(x, y); return !!e && (e === n || n.contains(e)); };
        const tira = (dx, dy) => { let k = 0; for (const s of [-1, 1]) for (let i = s < 0 ? 0 : 1; i < 24 && mio(cx + dx * i * s, cy + dy * i * s); i++) k++; return k; };
        const w = Math.max(r.width, tira(1, 0)), h = Math.max(r.height, tira(0, 1));
        if (w < 39.5 || h < 39.5) chico.push(`${Math.round(w)}×${Math.round(h)} ${q}`);
      }
    }
  }
  scrollTo({ top: y0, behavior: "instant" }); cajas.forEach(([d, y]) => { d.scrollTop = y; });
  return { poco: [...new Set(poco)], chico: [...new Set(chico)], letras: [...letras], ancho: document.documentElement.scrollWidth - innerWidth };
};
