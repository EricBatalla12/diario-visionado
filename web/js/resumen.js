// 総集編 — el resumen del año. Desde la 0.9.2 (Eric, 8-12: «como el Wrapped
// de Spotify») son pantallas a pantalla completa que se pasan como historias,
// una cifra por pantalla, y al final la imagen para compartir (1080 × 1920,
// el tamaño de una historia). Todo se hace en este navegador: no se sube nada
// a ningún sitio.
import { aviso, MESES, genero, rango, fmtNota, tituloApi, esc, reducido, anioResumen, legible } from "./ui.js";
import { propias, coleccionPropia, yoMismo } from "./almacen.js";
import { episodios, capitulos, minutos, generosDe, contemplativo } from "./stats.js";
import { RAREZA } from "./gacha.js";
import { estilos } from "./estilos.js";

await estilos();

const W = 1080, H = 1920;
const ORDEN_R = { ssr: 0, sr: 1, r: 2, n: 3 };

export const aniosCon = (lista) => [...new Set(lista.filter((e) => e.anio && e.estado !== "pendiente").map((e) => e.anio))].sort((a, b) => b - a);

// Los números del año: lo registrado con ese año que no sea un pendiente, y
// las cartas del Gacha conseguidas en él
export function datosDelAnio(anio, lista, cartas) {
  const l = lista.filter((e) => e.anio === anio && e.estado !== "pendiente");
  const cuenta = (fn) => { const m = new Map(); for (const e of l) for (const k of fn(e)) if (k) m.set(k, (m.get(k) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };
  const notas = l.filter((e) => e.nota != null);
  const mes = cuenta((e) => [e.mes])[0];
  const delAnio = cartas.filter((c) => new Date(c.creado).getFullYear() === anio);
  const rara = [...delAnio].sort((a, b) => (b.brillante - a.brillante) || ORDEN_R[a.rareza] - ORDEN_R[b.rareza] || (b.media.averageScore || 0) - (a.media.averageScore || 0))[0] || null;
  return {
    anio, titulos: l.length, terminados: l.filter((e) => e.estado === "visto" || e.estado === "revisto").length,
    // Doraemon y Shin-chan no suman horas ni episodios (0.9.1)
    eps: l.filter((e) => !contemplativo(e)).reduce((a, e) => a + episodios(e), 0), caps: l.reduce((a, e) => a + capitulos(e), 0), horas: l.filter((e) => !contemplativo(e)).reduce((a, e) => a + minutos(e), 0) / 60,
    media: notas.length ? notas.reduce((a, e) => a + e.nota, 0) / notas.length : null,
    generos: cuenta(generosDe).slice(0, 5), estudio: cuenta((e) => [e.media?.studio])[0] || null,
    mes: mes ? { mes: mes[0], n: mes[1] } : null, dieces: notas.filter((e) => e.nota >= 10).length,
    top: [...notas].sort((a, b) => b.nota - a.nota || (b.media?.averageScore || 0) - (a.media?.averageScore || 0)).slice(0, 5),
    cartas: delAnio.length, rara,
    // Para las pantallas (0.9.2): títulos por mes, portadas, las del estudio
    // y la nota media que les da AniList a los que puntuaste
    meses: Array.from({ length: 12 }, (_, i) => l.filter((e) => e.mes === i + 1).length),
    portadas: [...l].sort((a, b) => (b.nota ?? -1) - (a.nota ?? -1)).map(portadaDe).filter(Boolean).slice(0, 28),
    delEstudio: l.filter((e) => e.media?.studio && e.media.studio === (cuenta((x) => [x.media?.studio])[0] || [])[0]).map(portadaDe).filter(Boolean).slice(0, 3),
    anilist: (() => { const c = notas.filter((e) => e.media?.averageScore); return c.length ? { media: c.reduce((a, e) => a + e.media.averageScore / 10, 0) / c.length, nuestra: c.reduce((a, e) => a + e.nota, 0) / c.length } : null; })(),
  };
}
const portadaDe = (e) => e.media?.coverImage?.large || e.media?.coverImage?.extraLarge || null;
// Tu nota frente a la de AniList en lo que has puntuado (pantalla «nota» y la imagen)
export function personalidad(d) {
  if (d.media == null) return null;
  const dif = d.anilist ? d.anilist.nuestra - d.anilist.media : 0;
  return { dif, tipo: dif >= .4 ? "Corazón blando" : dif <= -.4 ? "Crítico implacable" : "Juez justo" };
}

// ── Dibujo ───────────────────────────────────────────────────────────────
const F = { display: '"Shippori Mincho B1", Georgia, serif', jp: '"Dela Gothic One", "Zen Kaku Gothic New", sans-serif', hud: '"Chakra Petch", sans-serif', mono: '"Chakra Petch", sans-serif' };
const C = { negro: "#060609", panel: "#0f0f17", linea: "#23232f", texto: "#eeeae0", gris: "#a6a3b4", tenue: "#8482a0", naranja: "#ff6b1a", adorno: "#8f8c9c", crema: "#d8d2c3", cian: "#39d8ff", oro: "#ffd23f" };
const COLOR_R = { EX: "#ffd75e", "S+": "#f2c14e", S: "#f2c14e", A: "#e3cf9a", B: "#c4bba8", C: "#a5a1ae", D: "#8a8894", F: "#8a8894" };

// Las portadas de AniList admiten CORS: con crossOrigin, el canvas se puede
// exportar. Si una no llega, se dibuja un hueco de su color.
// Ojo (Eric, 8-12: salían huecos): el CDN solo manda Access-Control-Allow-Origin
// (y Vary: Origin) si la petición lleva Origin. La portada que el navegador ya
// tenía del Archivo (pedida sin CORS) se reutilizaba aquí y fallaba. Con algo
// en la dirección es otra entrada de la caché; el CDN lo ignora (comprobado).
const conCors = (src) => src + (src.includes("?") ? "&" : "?") + "cors=1";
const imagen = (src) => new Promise((ok) => {
  if (!src) return ok(null);
  const im = new Image();
  im.crossOrigin = "anonymous";
  const t = setTimeout(() => ok(null), 8000);
  im.onload = () => { clearTimeout(t); ok(im); };
  im.onerror = () => { clearTimeout(t); ok(null); };
  im.src = conCors(src);
});
async function fuentes(textos) {
  const t = textos.join("");
  await Promise.all([["800 80px " + F.display, t], ["40px " + F.jp, "総集編記録" + t], ["700 40px " + F.hud, t], ["800 40px " + F.mono, t], ["400 40px " + F.mono, t]]
    .map(([f, x]) => document.fonts.load(f, x).catch(() => {})));
}
// El texto que no cabe se acorta con puntos suspensivos
function cabe(x, t, ancho) {
  if (x.measureText(t).width <= ancho) return t;
  let a = 0, b = t.length;
  while (a < b) { const m = (a + b + 1) >> 1; if (x.measureText(t.slice(0, m).trimEnd() + "…").width <= ancho) a = m; else b = m - 1; }
  return t.slice(0, a).trimEnd() + "…";
}
// En líneas (como mucho `max`)
function lineas(x, t, ancho, max) {
  const out = [];
  let l = "";
  for (const p of t.split(/\s+/)) {
    const n = l ? l + " " + p : p;
    if (x.measureText(n).width <= ancho || !l) l = n;
    else { out.push(l); l = p; if (out.length === max) break; }
  }
  if (out.length < max) out.push(l); else out[max - 1] += " " + l;
  return out.slice(0, max).map((y) => cabe(x, y, ancho));
}
function portada(x, im, color, px, py, pw, ph, bisel = 16) {
  x.save();
  x.beginPath();
  x.moveTo(px, py); x.lineTo(px + pw - bisel, py); x.lineTo(px + pw, py + bisel); x.lineTo(px + pw, py + ph); x.lineTo(px + bisel, py + ph); x.lineTo(px, py + ph - bisel); x.closePath();
  x.fillStyle = color || C.linea; x.fill(); x.clip();
  if (im) { const k = Math.max(pw / im.naturalWidth, ph / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k; x.drawImage(im, px + (pw - w) / 2, py + (ph - h) / 2, w, h); }
  x.restore();
}

// 1.0 (T): las piezas del dibujo, para la imagen de un título (compartir.js)
export { F, C, COLOR_R, imagen, fuentes, cabe, lineas, portada };

export async function dibuja(canvas, d, quien) {
  canvas.width = W; canvas.height = H;
  const x = canvas.getContext("2d");
  const tTop = d.top.map((e) => e.titulo);
  // 0.9.4: detrás del año, un muro tenue con las portadas del año (las que no
  // estén en el top: esas ya salen grandes)
  const enTop = new Set(d.top.map(portadaDe)), muroSrc = (d.portadas || []).filter((u) => !enTop.has(u)).slice(0, 16);
  const pers = personalidad(d);
  const [ims, imRara, muro] = await Promise.all([Promise.all(d.top.map((e) => imagen(e.media?.coverImage?.extraLarge || e.media?.coverImage?.large))), imagen(d.rara?.media.coverImage?.large),
    Promise.all(muroSrc.map(imagen)),
    fuentes([...tTop, quien.nombre, d.rara ? tituloApi(d.rara.media) : "", pers ? pers.tipo.toUpperCase() : "", "0123456789ÁÉÍÓÚáéíóúñ"])]);
  const txt = (t, px, py, f, color, al = "left", base = "alphabetic") => { x.font = f; x.fillStyle = color; x.textAlign = al; x.textBaseline = base; x.fillText(t, px, py); };
  const esp = (v) => { if ("letterSpacing" in x) x.letterSpacing = v; };

  // Fondo: negro, resplandor, rejilla y kanji enorme
  x.fillStyle = C.negro; x.fillRect(0, 0, W, H);
  // El muro: 8 por fila, ligeramente girado, y un velo para que el año se lea
  const hay = muro.filter(Boolean);
  if (hay.length >= 4) {
    x.save(); x.translate(W / 2, 250); x.rotate(-0.06); x.globalAlpha = 0.5;
    hay.forEach((im, i) => { const col = i % 8, fila = Math.floor(i / 8); portada(x, im, null, -W / 2 - 60 + col * 152, -300 + fila * 226 + (col % 2) * 40, 142, 210, 10); });
    x.restore(); x.globalAlpha = 1;
    const v = x.createLinearGradient(0, 0, 0, 640); v.addColorStop(0, "rgba(6,6,9,.55)"); v.addColorStop(.55, "rgba(6,6,9,.82)"); v.addColorStop(1, "rgba(6,6,9,1)");
    x.fillStyle = v; x.fillRect(0, 0, W, 640);
  }
  let g = x.createRadialGradient(W * 0.85, 0, 0, W * 0.85, 0, 1000); g.addColorStop(0, "rgba(255,107,26,.30)"); g.addColorStop(1, "rgba(255,107,26,0)"); x.fillStyle = g; x.fillRect(0, 0, W, H);
  g = x.createRadialGradient(0, H, 0, 0, H, 900); g.addColorStop(0, "rgba(167,123,255,.22)"); g.addColorStop(1, "rgba(167,123,255,0)"); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.strokeStyle = "rgba(255,255,255,.03)"; x.lineWidth = 1; x.beginPath();
  for (let i = 60; i < W; i += 60) { x.moveTo(i, 0); x.lineTo(i, H); } for (let j = 60; j < H; j += 60) { x.moveTo(0, j); x.lineTo(W, j); } x.stroke();
  txt("総集編", W + 30, 560, "330px " + F.jp, "rgba(255,107,26,.07)", "right");

  // Cabecera
  x.fillStyle = C.naranja; x.fillRect(64, 70, 138, 84); txt("記録", 133, 114, "52px " + F.jp, C.negro, "center", "middle");
  esp("10px"); txt("KIROKU", 226, 112, "700 40px " + F.hud, C.texto); esp("2px"); txt("EL AÑO DE @" + quien.alias.toUpperCase(), 228, 148, "400 22px " + F.mono, C.gris); esp("0px");
  txt(String(d.anio), 54, 400, "800 280px " + F.display, C.texto);
  txt("総集編", 64, 462, "46px " + F.jp, C.adorno);
  if (pers) {
    txt(cabe((x.font = "700 40px " + F.hud, x), quien.nombre, 440), W - 64, 428, "700 40px " + F.hud, C.gris, "right");
    esp("4px"); txt(pers.tipo.toUpperCase(), W - 64, 468, "700 22px " + F.mono, C.crema, "right"); esp("0px");
  } else txt(cabe((x.font = "700 40px " + F.hud, x), quien.nombre, 440), W - 64, 462, "700 40px " + F.hud, C.gris, "right");

  // Cifras
  const cif = [["HORAS", Math.round(d.horas).toLocaleString("es-ES")], ["TÍTULOS", String(d.titulos)], ["EPISODIOS", d.eps.toLocaleString("es-ES")], d.caps ? ["CAPÍTULOS", d.caps.toLocaleString("es-ES")] : ["NOTA MEDIA", d.media == null ? "—" : d.media.toFixed(1).replace(".", ",")]];
  cif.forEach(([t, v], i) => {
    const px = 64 + i * 242, pw = 226;
    x.fillStyle = C.panel; x.fillRect(px, 500, pw, 138); x.fillStyle = i ? C.linea : C.crema; x.fillRect(px, 500, pw, 4);
    let tam = 62; x.font = `800 ${tam}px ${F.mono}`; while (x.measureText(v).width > pw - 30 && tam > 30) x.font = `800 ${--tam}px ${F.mono}`;
    txt(v, px + 18, 576, x.font, C.texto); esp("3px"); txt(t, px + 18, 616, "400 19px " + F.mono, C.tenue); esp("0px");
  });

  // Lo mejor del año: la primera grande y cuatro al lado
  esp("6px"); txt("■", 64, 712, "400 18px " + F.mono, C.naranja); txt(d.top.length > 1 ? `TU TOP ${d.top.length}` : "LO MEJOR", 94, 712, "700 26px " + F.hud, C.texto); esp("0px");
  const una = (e, im, px, py, pw, ph, grande, n) => {
    portada(x, im, e.media?.coverImage?.color, px, py, pw, ph, grande ? 24 : 14);
    // El puesto, arriba a la izquierda (la nota va a la derecha)
    const gn = x.createLinearGradient(px, py, px, py + (grande ? 150 : 90)); gn.addColorStop(0, "rgba(6,6,9,.75)"); gn.addColorStop(1, "rgba(6,6,9,0)"); x.fillStyle = gn; x.fillRect(px, py, pw, grande ? 150 : 90);
    txt(String(n), px + (grande ? 26 : 14), py + (grande ? 84 : 50), `800 ${grande ? 80 : 44}px ${F.display}`, n === 1 ? C.oro : C.texto);
    const r = rango(e.nota), col = COLOR_R[r.r];
    const gr = x.createLinearGradient(0, py + ph * 0.5, 0, py + ph); gr.addColorStop(0, "rgba(6,6,9,0)"); gr.addColorStop(1, "rgba(6,6,9,.95)"); x.fillStyle = gr; x.fillRect(px, py, pw, ph);
    const f = grande ? `800 44px ${F.display}` : `700 22px ${F.hud}`; x.font = f;
    const ls = lineas(x, e.titulo, pw - (grande ? 48 : 24), 2), alto = grande ? 48 : 26;
    ls.forEach((l, i) => txt(l, px + (grande ? 24 : 12), py + ph - (grande ? 28 : 16) - (ls.length - 1 - i) * alto, f, C.texto));
    const bw = grande ? 116 : 70, bh = grande ? 76 : 46;
    x.fillStyle = "rgba(6,6,9,.88)"; x.fillRect(px + pw - bw - 10, py + 10, bw, bh); x.fillStyle = col; x.fillRect(px + pw - bw - 10, py + 10 + bh - 4, bw, 4);
    txt(fmtNota(e.nota).replace(".", ","), px + pw - bw / 2 - 10, py + 10 + bh / 2, `800 ${grande ? 50 : 28}px ${F.mono}`, col, "center", "middle");
  };
  if (d.top[0]) una(d.top[0], ims[0], 64, 740, 470, 660, true, 1);
  d.top.slice(1).forEach((e, i) => una(e, ims[i + 1], 554 + (i % 2) * 236, 740 + Math.floor(i / 2) * 336, 226, 324, false, i + 2));
  if (!d.top.length) txt("Sin notas este año", W / 2, 1060, "700 40px " + F.hud, C.tenue, "center");

  // Géneros, mes, estudio y carta más rara
  const caja = (t, v, px, py, pw, ph = 150, color = C.texto) => {
    x.fillStyle = C.panel; x.fillRect(px, py, pw, ph); esp("3px"); txt(t, px + 22, py + 40, "400 19px " + F.mono, C.tenue); esp("0px");
    let tam = 42; x.font = `800 ${tam}px ${F.display}`; while (x.measureText(v).width > pw - 44 && tam > 26) x.font = `800 ${--tam}px ${F.display}`;
    txt(cabe(x, v, pw - 44), px + 22, py + 98, x.font, color); };
  const conRara = Boolean(d.rara), anchoIzq = conRara ? 560 : 952, m = (anchoIzq - 16) / 2;
  caja("GÉNERO", d.generos[0] ? genero(d.generos[0][0]) : "—", 64, 1436, m, 130, C.crema);
  caja("ESTUDIO", d.estudio ? d.estudio[0] : "—", 64 + m + 16, 1436, m, 130);
  caja("MES", d.mes ? MESES[d.mes.mes - 1] : "—", 64, 1582, m, 130);
  caja(d.caps ? "NOTA MEDIA" : "VISTOS", d.caps ? (d.media == null ? "—" : d.media.toFixed(2).replace(".", ",")) : String(d.terminados), 64 + m + 16, 1582, m, 130, C.cian);
  if (conRara) {
    const c = d.rara, r = RAREZA[c.rareza], col = { ssr: C.oro, sr: "#a77bff", r: C.cian, n: "#37f29a" }[c.rareza], px = 640, pw = 376, py = 1436, ph = 276;
    x.fillStyle = C.panel; x.fillRect(px, py, pw, ph); x.strokeStyle = col; x.lineWidth = 3; x.strokeRect(px + 1.5, py + 1.5, pw - 3, ph - 3);
    portada(x, imRara, c.media.coverImage?.color, px + 16, py + 16, 164, 244, 12);
    esp("2px"); txt("CARTA MÁS", px + 198, py + 46, "400 18px " + F.mono, C.tenue); txt("RARA", px + 198, py + 70, "400 18px " + F.mono, C.tenue); esp("0px");
    txt(r.nombre, px + 198, py + 132, "800 52px " + F.mono, col);
    txt("★".repeat(r.estrellas), px + 198, py + 164, "24px " + F.hud, col);
    x.font = "700 21px " + F.hud; lineas(x, tituloApi(c.media), pw - 214, 3).forEach((l, i) => txt(l, px + 198, py + 198 + i * 25, x.font, C.texto));
    if (c.brillante) txt("✦", px + pw - 34, py + 46, "34px " + F.hud, C.oro, "center");
  }
  // Pie
  x.fillStyle = C.adorno; x.fillRect(64, 1764, 60, 4);
  const dias = d.horas / 24;
  const pie = [dias >= 1 ? `${dias.toFixed(dias < 10 ? 1 : 0).replace(".", ",")} días de pantalla` : null, d.dieces ? `${d.dieces} ${d.dieces === 1 ? "diez" : "dieces"}` : null, d.terminados ? `${d.terminados} vistos` : null, d.cartas ? `${d.cartas} cartas` : null].filter(Boolean).join("  ·  ");   // el mes ya tiene su caja
  txt(cabe((x.font = "400 24px " + F.mono, x), pie, W - 128), 64, 1806, "400 24px " + F.mono, C.gris);
  txt("kiroku.el-grimorio.workers.dev", 64, 1858, "400 22px " + F.mono, C.tenue);
  txt("また来年", W - 64, 1856, "40px " + F.jp, C.adorno, "right");
  // Líneas de barrido, como en la web
  x.fillStyle = "rgba(0,0,0,.10)"; for (let j = 0; j < H; j += 4) x.fillRect(0, j, W, 1);
}

// ── Historias (0.9.2) ────────────────────────────────────────────────────
// Cada pantalla es { id, dura (ms; null = no pasa sola), color, html }; las
// que no tienen datos no salen. Los números con data-cuenta suben de 0 a su
// valor al entrar (con las animaciones quitadas salen ya puestos, y las
// entradas de CSS las anula la regla global de kiroku.css).
const fmt = (v, dec = 0) => Number(v).toLocaleString("es-ES", { minimumFractionDigits: dec, maximumFractionDigits: dec });
const cifra = (v, dec = 0) => `<b class="wr-cifra" aria-hidden="true" data-cuenta="${v}" data-dec="${dec}">${fmt(v, dec)}</b><span class="solo-lector">${fmt(v, dec)}</span>`;
const COLOR_RZ = { ssr: "var(--oro)", sr: "var(--violeta)", r: "var(--cian)", n: "var(--verde)" };
// Las pantallas no necesitan CORS (no se leen sus píxeles): sin crossorigin
const img = (u, mas = "") => u ? `<img src="${esc(u)}" alt="" decoding="async" ${mas}>` : `<span class="wr-hueco" ${mas}></span>`;
const pl = (n, uno, varios) => n === 1 ? uno : varios;

function pantallas(d, quien, anios) {
  const P = [], jp = (t) => `<span class="wr-jp" aria-hidden="true">${t}</span>`;
  P.push({ id: "portada", dura: 5000, color: "var(--naranja)", html: `${jp("総集編")}
    <div class="wr-centro">
      <p class="wr-pre wr-in">Tu año en KIROKU</p>
      <b class="wr-anio wr-in" style="--d:.15s">${d.anio}</b>
      <p class="wr-txt wr-in" style="--d:.5s">@${esc(quien.alias)} · ${d.titulos} ${pl(d.titulos, "registro", "registros")}</p>
      ${anios.length > 1 ? `<div class="wr-anios wr-in" style="--d:.7s" role="group" aria-label="Elegir año">${anios.map((a) => `<button data-anio="${a}" aria-pressed="${a === d.anio}">${a}</button>`).join("")}</div>` : ""}
      <p class="wr-pista wr-in" style="--d:1.1s">Toca para seguir ▸</p>
    </div>` });

  const h = Math.round(d.horas);
  if (h >= 1 || d.caps) {
    const [v, uni] = h >= 1 ? [h, pl(h, "hora", "horas")] : [d.caps, pl(d.caps, "capítulo", "capítulos")];
    const comp = h >= 24 ? `Eso son <b>${fmt(d.horas / 24, 1)} días</b> seguidos sin pestañear.` : h >= 4 ? `Como <b>${Math.round(h / 2)} pelis</b> de dos horas.` : h >= 1 ? "Poco a poco se llena el archivo." : "Página a página.";
    P.push({ id: "horas", dura: 6000, color: "var(--naranja)", html: `${jp("時間")}
      <div class="wr-centro">
        <p class="wr-pre wr-in">${h >= 1 ? "Este año le diste" : "Este año leíste"}</p>
        <div class="wr-in" style="--d:.15s">${cifra(v)}</div>
        <p class="wr-uni wr-in" style="--d:.3s">${uni}</p>
        <p class="wr-txt wr-in" style="--d:.9s">${comp}</p>
        <p class="wr-chips wr-in" style="--d:1.2s">${d.eps ? `<span><b>${fmt(d.eps)}</b> ${pl(d.eps, "episodio", "episodios")}</span>` : ""}${d.caps && h >= 1 ? `<span><b>${fmt(d.caps)}</b> ${pl(d.caps, "capítulo", "capítulos")}</span>` : ""}</p>
      </div>` });
  }

  // Un muro de portadas que sube despacio por detrás
  const muro = d.portadas.length ? Array.from({ length: 30 }, (_, k) => d.portadas[k % d.portadas.length]) : [];
  P.push({ id: "titulos", dura: 6000, color: "var(--cian)", html: `${muro.length ? `<div class="wr-muro" aria-hidden="true">${muro.map((u) => img(u)).join("")}</div><span class="wr-velo"></span>` : jp("記録")}
    <div class="wr-centro">
      <p class="wr-pre wr-in">Registraste</p>
      <div class="wr-in" style="--d:.15s">${cifra(d.titulos)}</div>
      <p class="wr-uni wr-in" style="--d:.3s">${pl(d.titulos, "título", "títulos")}</p>
      <p class="wr-txt wr-in" style="--d:.9s">${d.terminados ? `Y terminaste <b>${d.terminados}</b>.` : "Y lo mejor está por llegar."}</p>
    </div>` });

  if (d.generos.length) {
    const max = d.generos[0][1];
    P.push({ id: "genero", dura: 6500, color: "var(--violeta)", html: `${jp("好物")}
      <div class="wr-centro">
        <p class="wr-pre wr-in">Lo que más te tiró</p>
        <b class="wr-grande wr-in" style="--d:.15s">${esc(genero(d.generos[0][0]))}</b>
        <ol class="wr-generos">${d.generos.map(([g, c], k) => `<li class="wr-in" style="--d:${(.7 + k * .14).toFixed(2)}s"><span>${esc(genero(g))}</span><i style="--w:${(c / max).toFixed(3)}"></i><b>${c}</b></li>`).join("")}</ol>
      </div>` });
  }

  if (d.mes) {
    const max = Math.max(...d.meses);
    P.push({ id: "mes", dura: 6000, color: "var(--verde)", html: `${jp("月")}
      <div class="wr-centro">
        <p class="wr-pre wr-in">Tu mes más intenso</p>
        <b class="wr-grande wr-in" style="--d:.15s">${MESES[d.mes.mes - 1]}</b>
        <p class="wr-txt wr-in" style="--d:.4s"><b>${d.mes.n}</b> ${pl(d.mes.n, "título", "títulos")} en un mes.</p>
        <div class="wr-meses" aria-hidden="true">${d.meses.map((c, k) => `<span class="${k === d.mes.mes - 1 ? "on" : ""}" style="--h:${max ? (c / max).toFixed(3) : 0};--d:${(.6 + k * .05).toFixed(2)}s"><i></i><small>${MESES[k][0]}</small></span>`).join("")}</div>
      </div>` });
  }

  if (d.estudio && d.estudio[1] >= 2) P.push({ id: "estudio", dura: 5500, color: "var(--rosa)", html: `${jp("制作")}
    <div class="wr-centro">
      <p class="wr-pre wr-in">Tu estudio de cabecera</p>
      ${d.delEstudio.length ? `<div class="wr-abanico" aria-hidden="true">${d.delEstudio.map((u, k) => img(u, `class="wr-in" style="--i:${k - (d.delEstudio.length - 1) / 2};--d:${(.2 + k * .15).toFixed(2)}s"`)).join("")}</div>` : ""}
      <b class="wr-grande wr-in" style="--d:.6s">${esc(d.estudio[0])}</b>
      <p class="wr-txt wr-in" style="--d:.9s"><b>${d.estudio[1]}</b> títulos suyos este año.</p>
    </div>` });

  // Del quinto al primero, uno a uno
  if (d.top.length) {
    const n = d.top.length;
    P.push({ id: "top", dura: 3500 + n * 1100, color: "var(--oro)", html: `${jp("最高")}
      <div class="wr-centro wr-arriba">
        <p class="wr-pre wr-in">Lo mejor de tu año</p>
        <ol class="wr-top">${d.top.map((e, k) => `<li class="wr-in ${k ? "" : "uno"}" style="--d:${(.5 + (n - 1 - k) * .9).toFixed(2)}s;--rc:${COLOR_R[rango(e.nota).r]}"><em>${k + 1}</em>${img(portadaDe(e))}<span class="wr-top-t">${esc(e.titulo)}</span><b>${esc(fmtNota(e.nota).replace(".", ","))}</b></li>`).join("")}</ol>
      </div>` });
  }

  if (d.media != null) {
    const r = rango(d.media), al = d.anilist, { dif, tipo } = personalidad(d);
    P.push({ id: "nota", dura: 6500, color: COLOR_R[r.r], html: `${jp("評価")}
      <div class="wr-centro">
        <p class="wr-pre wr-in">Tu nota media</p>
        <div class="wr-in" style="--d:.15s">${cifra(d.media.toFixed(2), 2)}</div>
        <p class="wr-rango wr-in" style="--d:.5s">Rango <b>${r.r}</b></p>
        ${al ? `<b class="wr-etiqueta wr-in" style="--d:1s">${tipo}</b><p class="wr-txt wr-in" style="--d:1.2s">A esos mismos títulos AniList les da un <b>${fmt(al.media, 1)}</b>; tú, un <b>${fmt(al.nuestra, 1)}</b>.</p>` : ""}
        ${d.dieces ? `<p class="wr-chips wr-in" style="--d:1.5s"><span><b>${d.dieces}</b> ${pl(d.dieces, "diez", "dieces")}</span></p>` : ""}
      </div>` });
  }

  if (d.rara) {
    const c = d.rara, r = RAREZA[c.rareza], col = COLOR_RZ[c.rareza];
    P.push({ id: "carta", dura: 6000, color: col, html: `${jp("札")}
      <div class="wr-centro wr-medio">
        <p class="wr-pre wr-in">Tu carta más rara</p>
        <div class="wr-carta wr-in ${c.brillante ? "brilla" : ""}" style="--d:.25s">
          ${img(c.media.coverImage?.large)}
          <span class="wr-carta-rz"><b>${r.nombre}</b><i>${"★".repeat(r.estrellas)}</i></span>
          ${c.brillante ? `<span class="wr-carta-br">✦ Brillante</span>` : ""}
        </div>
        <b class="wr-titulo wr-in" style="--d:.8s">${esc(tituloApi(c.media))}</b>
        <p class="wr-txt wr-in" style="--d:1.1s">Una de las <b>${d.cartas}</b> ${pl(d.cartas, "carta", "cartas")} que conseguiste en ${d.anio}.</p>
      </div>` });
  }

  P.push({ id: "final", dura: null, color: "var(--naranja)", html: `
    <div class="wr-final">
      <p class="wr-pre wr-in">Tu ${d.anio}, en una imagen</p>
      <div class="wr-lienzo wr-in dibujando" style="--d:.1s"><canvas width="${W}" height="${H}" role="img" aria-label="Resumen de ${d.anio}: ${d.titulos} títulos, ${h} horas, ${d.eps} episodios."></canvas><div class="cargando"><span></span>Dibujando…</div></div>
      <div class="wr-acc wr-in" style="--d:.3s"><button class="btn primario" data-baja disabled>↓ Guardar</button><button class="btn" data-comparte disabled hidden>Compartir</button><button class="btn" data-otra>↺ Otra vez</button></div>
      <p class="wr-nota">La imagen se hace en tu navegador; no se sube a ningún sitio.</p>
    </div>` });
  return P;
}

function cuentas(raiz) {
  if (reducido()) return;
  for (const b of raiz.querySelectorAll("[data-cuenta]")) {
    const fin = +b.dataset.cuenta, dec = +b.dataset.dec, t0 = performance.now() + 200, dura = 1500;
    b.textContent = fmt(0, dec);
    const paso = (t) => {
      if (!b.isConnected) return;
      const k = Math.min(1, Math.max(0, (t - t0) / dura));
      b.textContent = fmt(fin * (1 - Math.pow(1 - k, 3)), dec);
      if (k < 1) requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
  }
}

// ── Visor ────────────────────────────────────────────────────────────────
// Como las historias: toque a la derecha (o →) avanza, a la izquierda (o ←)
// vuelve, mantener pulsado pausa, deslizar de lado cambia y hacia abajo
// cierra. Cada pantalla pasa sola; la última (la imagen) se queda.
let dlg = null, limpia = null;
export function abre(anioPedido) {
  const lista = propias(), anios = aniosCon(lista);
  if (!anios.length) return aviso("Aún no tienes nada registrado con año.");
  const anio = [anioPedido, anioResumen(), new Date().getFullYear()].find((a) => a && anios.includes(a)) || anios[0];
  const d = datosDelAnio(anio, lista, coleccionPropia().cartas), quien = yoMismo(), P = pantallas(d, quien, anios);
  // La imagen se dibuja desde el principio, mientras se pasan las pantallas
  const tmp = document.createElement("canvas");
  const lista_ = dibuja(tmp, d, quien).then(() => true, (err) => { aviso("No se pudo dibujar la imagen: " + legible(err)); return false; });

  const final = async (escena) => {
    const canvas = escena.querySelector("canvas"), caja = escena.querySelector(".wr-lienzo");
    const bien = await lista_;
    if (!canvas.isConnected) return;
    if (!bien) { caja.querySelector(".cargando").lastChild.textContent = "No se pudo dibujar"; return; }
    canvas.getContext("2d").drawImage(tmp, 0, 0);
    caja.classList.remove("dibujando");
    const baja = escena.querySelector("[data-baja]"), comp = escena.querySelector("[data-comparte]");
    baja.disabled = comp.disabled = false;
    const blob = () => new Promise((ok, ko) => canvas.toBlob((b) => b ? ok(b) : ko(new Error("el navegador no ha dado la imagen")), "image/png"));
    const nombre = `kiroku-${quien.alias}-${anio}.png`;
    baja.onclick = async () => {
      try {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(await blob());
        a.download = nombre;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      } catch (err) { aviso("No se pudo guardar: " + legible(err)); }
    };
    // En el móvil, la hoja de compartir del sistema
    comp.hidden = !(() => { try { return navigator.canShare?.({ files: [new File([""], "x.png", { type: "image/png" })] }); } catch { return false; } })();
    comp.onclick = async () => {
      try { await navigator.share({ files: [new File([await blob()], nombre, { type: "image/png" })], title: `Mi ${anio} en KIROKU` }); }
      catch (err) { if (err.name !== "AbortError") aviso("No se pudo compartir: " + legible(err)); }
    };
  };
  historias(P, {
    etiqueta: "Resumen del año", logo: `KIROKU · ${anio}`,
    alPantalla: (p, escena) => { if (p.id === "final") final(escena); },
    alClic: (ev, ve) => {
      const a = ev.target.closest("[data-anio]");
      if (a && +a.dataset.anio !== anio) return abre(+a.dataset.anio);
      if (ev.target.closest("[data-otra]")) ve(0);
    },
  });
}

// El visor de historias (pantallas que pasan solas, con barras arriba, dedo,
// ratón y teclado). Lo usan el resumen del año y la presentación de la 1.0.
// `P`: [{ id, dura (ms, o null para la última), color, html }]. Devuelve una
// promesa que se cumple al cerrarlo.
export function historias(P, { etiqueta = "", logo = "KIROKU", alPantalla = null, alClic = null } = {}) {
  limpia?.();
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.className = "wrapped";
    document.body.append(dlg);
  }
  dlg.setAttribute("aria-label", etiqueta);
  dlg.innerHTML = `<button class="wr-lado" data-ant aria-label="Anterior">‹</button>
    <div class="wr-marco">
      <div class="wr-barras" aria-hidden="true">${P.map(() => "<i><b></b></i>").join("")}</div>
      <div class="wr-cab"><span class="wr-logo"><i>記録</i>${esc(logo)}</span><button class="wr-btn" data-pausa aria-label="Pausar">❚❚</button><button class="wr-btn" data-cierra aria-label="Cerrar">✕</button></div>
      <div class="wr-escena"></div>
    </div>
    <button class="wr-lado" data-sig aria-label="Siguiente">›</button>`;
  if (!dlg.open) dlg.showModal();
  const $ = (s) => dlg.querySelector(s), escena = $(".wr-escena"), marco = $(".wr-marco"), barras = [...dlg.querySelectorAll(".wr-barras b")];

  let i = -1, inicio = 0, gastado = 0, pausa = false, raf = 0, toque = null;
  const motivos = new Set();   // "boton", "dedo", "oculta": pausado si hay alguno
  const actualiza = () => {
    const v = motivos.size > 0;
    if (v !== pausa) { const t = performance.now(); if (v) gastado += t - inicio; else inicio = t; pausa = v; }
    dlg.classList.toggle("pausado", v);
    const b = $("[data-pausa]");
    b.textContent = motivos.has("boton") ? "▶" : "❚❚";
    b.setAttribute("aria-label", motivos.has("boton") ? "Seguir" : "Pausar");
  };
  const bucle = (t) => {
    const p = P[i];
    if (!p?.dura) { raf = 0; return; }
    const k = (gastado + (pausa ? 0 : t - inicio)) / p.dura;
    barras[i].style.setProperty("--p", Math.min(1, k).toFixed(4));
    if (k >= 1) { raf = 0; return ve(i + 1); }
    raf = requestAnimationFrame(bucle);
  };
  const ve = (k) => {
    k = Math.max(0, k);
    if (k >= P.length) return;
    i = k; gastado = 0; inicio = performance.now();
    barras.forEach((b, j) => b.style.setProperty("--p", j < i || !P[i].dura && j === i ? 1 : 0));
    const p = P[i];
    escena.innerHTML = `<section class="wr-pant wp-${p.id}" style="--wc:${p.color}" aria-roledescription="pantalla" aria-label="${i + 1} de ${P.length}">${p.html}</section>`;
    marco.style.setProperty("--wc", p.color);
    marco.dataset.pantalla = p.id;
    $("[data-ant]").disabled = i === 0;
    $("[data-sig]").disabled = i === P.length - 1;
    cuentas(escena);
    alPantalla?.(p, escena);
    if (!raf && p.dura) raf = requestAnimationFrame(bucle);
  };

  // Dedo y ratón
  marco.addEventListener("pointerdown", (ev) => {
    if (ev.button > 0 || ev.target.closest("button, a, canvas")) return;
    toque = { x: ev.clientX, y: ev.clientY, id: ev.pointerId, quieto: true };
    toque.reloj = setTimeout(() => { if (toque) { toque.quieto = false; motivos.add("dedo"); actualiza(); } }, 220);
  });
  const suelta = (ev) => {
    if (!toque || ev.pointerId !== toque.id) return;
    clearTimeout(toque.reloj);
    const dx = ev.clientX - toque.x, dy = ev.clientY - toque.y, corto = toque.quieto;
    toque = null; motivos.delete("dedo"); actualiza();
    if (ev.type === "pointercancel") return;
    if (dy > 90 && dy > Math.abs(dx)) return dlg.close();
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) return ve(dx < 0 ? i + 1 : i - 1);
    if (!corto || Math.hypot(dx, dy) > 12) return;
    const r = marco.getBoundingClientRect();
    ve(ev.clientX - r.left < r.width * .3 ? i - 1 : i + 1);
  };
  marco.addEventListener("pointerup", suelta);
  marco.addEventListener("pointercancel", suelta);
  marco.addEventListener("contextmenu", (ev) => { if (!ev.target.closest("canvas")) ev.preventDefault(); });
  if (alClic) escena.addEventListener("click", (ev) => alClic(ev, ve, () => dlg.close()));
  $("[data-ant]").onclick = () => ve(i - 1);
  $("[data-sig]").onclick = () => ve(i + 1);
  $("[data-cierra]").onclick = () => dlg.close();
  $("[data-pausa]").onclick = () => { motivos.has("boton") ? motivos.delete("boton") : motivos.add("boton"); actualiza(); };
  // En el documento: el foco puede no estar dentro del diálogo
  const teclas = (ev) => {
    if (!dlg.open || ev.altKey || ev.ctrlKey || ev.metaKey) return;
    if (ev.key === "ArrowRight") { ev.preventDefault(); ve(i + 1); }
    else if (ev.key === "ArrowLeft") { ev.preventDefault(); ve(i - 1); }
    else if (ev.key === " " && !ev.target.closest("button")) { ev.preventDefault(); $("[data-pausa]").click(); }
  };
  dlg.onclick = (ev) => { if (ev.target === dlg) dlg.close(); };
  const vis = () => { document.hidden ? motivos.add("oculta") : motivos.delete("oculta"); actualiza(); };
  document.addEventListener("visibilitychange", vis);
  document.addEventListener("keydown", teclas);
  let alCerrar;
  const cerrado = new Promise((ok) => { alCerrar = ok; });
  limpia = () => { cancelAnimationFrame(raf); raf = 0; i = P.length; document.removeEventListener("visibilitychange", vis); document.removeEventListener("keydown", teclas); limpia = null; alCerrar(); };
  dlg.onclose = () => { limpia?.(); escena.innerHTML = ""; };
  ve(0);
  return cerrado;
}
