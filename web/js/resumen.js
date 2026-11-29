// 総集編 — el resumen del año en una imagen para compartir (1080 × 1920, el
// tamaño de una historia). Se dibuja en un canvas en este navegador: no se
// sube nada a ningún sitio.
import { aviso, MESES, genero, rango, fmtNota, tituloApi } from "./ui.js";
import { propias, coleccionPropia, yoMismo } from "./almacen.js";
import { episodios, capitulos, minutos, generosDe } from "./stats.js";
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
    eps: l.reduce((a, e) => a + episodios(e), 0), caps: l.reduce((a, e) => a + capitulos(e), 0), horas: l.reduce((a, e) => a + minutos(e), 0) / 60,
    media: notas.length ? notas.reduce((a, e) => a + e.nota, 0) / notas.length : null,
    generos: cuenta(generosDe).slice(0, 3), estudio: cuenta((e) => [e.media?.studio])[0] || null,
    mes: mes ? { mes: mes[0], n: mes[1] } : null, dieces: notas.filter((e) => e.nota >= 10).length,
    top: [...notas].sort((a, b) => b.nota - a.nota || (b.media?.averageScore || 0) - (a.media?.averageScore || 0)).slice(0, 5),
    cartas: delAnio.length, rara,
  };
}

// ── Dibujo ───────────────────────────────────────────────────────────────
const F = { display: '"Shippori Mincho B1", Georgia, serif', jp: '"Dela Gothic One", "Zen Kaku Gothic New", sans-serif', hud: '"Chakra Petch", sans-serif', mono: '"JetBrains Mono", monospace' };
const C = { negro: "#060609", panel: "#0f0f17", linea: "#23232f", texto: "#eeeae0", gris: "#a6a3b4", tenue: "#8482a0", naranja: "#ff6b1a", cian: "#39d8ff", oro: "#ffd23f" };
const COLOR_R = { EX: "#ffd23f", "S+": "#ff3d81", S: "#ff4d2e", A: "#ff8a1f", B: "#39d8ff", C: "#3cf2a0", D: "#a77bff", F: "#6c6a82" };

// Las portadas de AniList admiten CORS: con crossOrigin, el canvas se puede
// exportar. Si una no llega, se dibuja un hueco de su color.
const imagen = (src) => new Promise((ok) => {
  if (!src) return ok(null);
  const im = new Image();
  im.crossOrigin = "anonymous";
  const t = setTimeout(() => ok(null), 8000);
  im.onload = () => { clearTimeout(t); ok(im); };
  im.onerror = () => { clearTimeout(t); ok(null); };
  im.src = src;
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

export async function dibuja(canvas, d, quien) {
  canvas.width = W; canvas.height = H;
  const x = canvas.getContext("2d");
  const tTop = d.top.map((e) => e.titulo);
  const [ims, imRara] = await Promise.all([Promise.all(d.top.map((e) => imagen(e.media?.coverImage?.extraLarge || e.media?.coverImage?.large))), imagen(d.rara?.media.coverImage?.large),
    fuentes([...tTop, quien.nombre, d.rara ? tituloApi(d.rara.media) : "", "0123456789ÁÉÍÓÚáéíóúñ"])]);
  const txt = (t, px, py, f, color, al = "left", base = "alphabetic") => { x.font = f; x.fillStyle = color; x.textAlign = al; x.textBaseline = base; x.fillText(t, px, py); };
  const esp = (v) => { if ("letterSpacing" in x) x.letterSpacing = v; };

  // Fondo: negro, resplandor, rejilla y kanji enorme
  x.fillStyle = C.negro; x.fillRect(0, 0, W, H);
  let g = x.createRadialGradient(W * 0.85, 0, 0, W * 0.85, 0, 1000); g.addColorStop(0, "rgba(255,107,26,.30)"); g.addColorStop(1, "rgba(255,107,26,0)"); x.fillStyle = g; x.fillRect(0, 0, W, H);
  g = x.createRadialGradient(0, H, 0, 0, H, 900); g.addColorStop(0, "rgba(167,123,255,.22)"); g.addColorStop(1, "rgba(167,123,255,0)"); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.strokeStyle = "rgba(255,255,255,.03)"; x.lineWidth = 1; x.beginPath();
  for (let i = 60; i < W; i += 60) { x.moveTo(i, 0); x.lineTo(i, H); } for (let j = 60; j < H; j += 60) { x.moveTo(0, j); x.lineTo(W, j); } x.stroke();
  txt("総集編", W + 30, 560, "330px " + F.jp, "rgba(255,107,26,.07)", "right");

  // Cabecera
  x.fillStyle = C.naranja; x.fillRect(64, 70, 138, 84); txt("記録", 133, 114, "52px " + F.jp, C.negro, "center", "middle");
  esp("10px"); txt("KIROKU", 226, 112, "700 40px " + F.hud, C.texto); esp("2px"); txt("EL AÑO DE @" + quien.alias.toUpperCase(), 228, 148, "400 22px " + F.mono, C.gris); esp("0px");
  txt(String(d.anio), 54, 400, "800 280px " + F.display, C.texto);
  txt("総集編", 64, 462, "46px " + F.jp, C.naranja);
  txt(cabe((x.font = "700 40px " + F.hud, x), quien.nombre, 440), W - 64, 462, "700 40px " + F.hud, C.gris, "right");

  // Cifras
  const cif = [["HORAS", Math.round(d.horas).toLocaleString("es-ES")], ["TÍTULOS", String(d.titulos)], ["EPISODIOS", d.eps.toLocaleString("es-ES")], d.caps ? ["CAPÍTULOS", d.caps.toLocaleString("es-ES")] : ["NOTA MEDIA", d.media == null ? "—" : d.media.toFixed(1).replace(".", ",")]];
  cif.forEach(([t, v], i) => {
    const px = 64 + i * 242, pw = 226;
    x.fillStyle = C.panel; x.fillRect(px, 500, pw, 138); x.fillStyle = i ? C.linea : C.naranja; x.fillRect(px, 500, pw, 4);
    let tam = 62; x.font = `800 ${tam}px ${F.mono}`; while (x.measureText(v).width > pw - 30 && tam > 30) x.font = `800 ${--tam}px ${F.mono}`;
    txt(v, px + 18, 576, x.font, i ? C.texto : C.naranja); esp("3px"); txt(t, px + 18, 616, "400 19px " + F.mono, C.tenue); esp("0px");
  });

  // Lo mejor del año: la primera grande y cuatro al lado
  esp("6px"); txt("■", 64, 712, "400 18px " + F.mono, C.naranja); txt("LO MEJOR", 94, 712, "700 26px " + F.hud, C.texto); esp("0px");
  const una = (e, im, px, py, pw, ph, grande) => {
    portada(x, im, e.media?.coverImage?.color, px, py, pw, ph, grande ? 24 : 14);
    const r = rango(e.nota), col = COLOR_R[r.r];
    const gr = x.createLinearGradient(0, py + ph * 0.5, 0, py + ph); gr.addColorStop(0, "rgba(6,6,9,0)"); gr.addColorStop(1, "rgba(6,6,9,.95)"); x.fillStyle = gr; x.fillRect(px, py, pw, ph);
    const f = grande ? `800 44px ${F.display}` : `700 22px ${F.hud}`; x.font = f;
    const ls = lineas(x, e.titulo, pw - (grande ? 48 : 24), 2), alto = grande ? 48 : 26;
    ls.forEach((l, i) => txt(l, px + (grande ? 24 : 12), py + ph - (grande ? 28 : 16) - (ls.length - 1 - i) * alto, f, C.texto));
    const bw = grande ? 116 : 70, bh = grande ? 76 : 46;
    x.fillStyle = "rgba(6,6,9,.88)"; x.fillRect(px + pw - bw - 10, py + 10, bw, bh); x.fillStyle = col; x.fillRect(px + pw - bw - 10, py + 10 + bh - 4, bw, 4);
    txt(fmtNota(e.nota).replace(".", ","), px + pw - bw / 2 - 10, py + 10 + bh / 2, `800 ${grande ? 50 : 28}px ${F.mono}`, col, "center", "middle");
  };
  if (d.top[0]) una(d.top[0], ims[0], 64, 740, 470, 660, true);
  d.top.slice(1).forEach((e, i) => una(e, ims[i + 1], 554 + (i % 2) * 236, 740 + Math.floor(i / 2) * 336, 226, 324, false));
  if (!d.top.length) txt("Sin notas este año", W / 2, 1060, "700 40px " + F.hud, C.tenue, "center");

  // Géneros, mes, estudio y carta más rara
  const caja = (t, v, px, py, pw, ph = 150, color = C.texto) => {
    x.fillStyle = C.panel; x.fillRect(px, py, pw, ph); esp("3px"); txt(t, px + 22, py + 40, "400 19px " + F.mono, C.tenue); esp("0px");
    let tam = 42; x.font = `800 ${tam}px ${F.display}`; while (x.measureText(v).width > pw - 44 && tam > 26) x.font = `800 ${--tam}px ${F.display}`;
    txt(cabe(x, v, pw - 44), px + 22, py + 98, x.font, color); };
  const conRara = Boolean(d.rara), anchoIzq = conRara ? 560 : 952, m = (anchoIzq - 16) / 2;
  caja("GÉNERO", d.generos[0] ? genero(d.generos[0][0]) : "—", 64, 1436, m, 130, C.naranja);
  caja("ESTUDIO", d.estudio ? d.estudio[0] : "—", 64 + m + 16, 1436, m, 130);
  caja("MES", d.mes ? MESES[d.mes.mes - 1] : "—", 64, 1582, m, 130);
  caja(d.caps ? "NOTA MEDIA" : "TERMINADOS", d.caps ? (d.media == null ? "—" : d.media.toFixed(2).replace(".", ",")) : String(d.terminados), 64 + m + 16, 1582, m, 130, C.cian);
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
  x.fillStyle = C.naranja; x.fillRect(64, 1764, 60, 4);
  const pie = [d.dieces ? `${d.dieces} ${d.dieces === 1 ? "diez" : "dieces"}` : null, d.terminados ? `${d.terminados} terminados` : null, d.cartas ? `${d.cartas} cartas` : null, d.mes ? `${d.mes.n} en ${MESES[d.mes.mes - 1].toLowerCase()}` : null].filter(Boolean).join("  ·  ");
  txt(cabe((x.font = "400 24px " + F.mono, x), pie, W - 128), 64, 1814, "400 24px " + F.mono, C.gris);
  txt("kiroku.el-grimorio.workers.dev", 64, 1858, "400 22px " + F.mono, C.tenue);
  txt("また来年", W - 64, 1856, "40px " + F.jp, C.naranja, "right");
  // Líneas de barrido, como en la web
  x.fillStyle = "rgba(0,0,0,.10)"; for (let j = 0; j < H; j += 4) x.fillRect(0, j, W, 1);
}

// ── Diálogo ──────────────────────────────────────────────────────────────
let dlg = null;
export function abre() {
  const lista = propias(), anios = aniosCon(lista);
  if (!anios.length) return aviso("Aún no tienes nada registrado con año.");
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.className = "importar resumen";
    dlg.setAttribute("aria-label", "Resumen del año");
    document.body.append(dlg);
  }
  let anio = anios.includes(new Date().getFullYear()) ? new Date().getFullYear() : anios[0];
  dlg.innerHTML = `<div class="imp-caja panel">
    <header class="imp-cab"><h2 class="p-tit"><span>Resumen del año</span><i>総集編</i></h2><button class="imp-x" data-cierra aria-label="Cerrar">✕</button></header>
    <div class="rs-fila"><label class="sel"><span>Año</span><select data-anio>${anios.map((a) => `<option ${a === anio ? "selected" : ""}>${a}</option>`).join("")}</select></label>
      <p class="tenue">La imagen se hace en tu navegador; no se sube a ningún sitio.</p></div>
    <div class="rs-lienzo"><canvas width="${W}" height="${H}" role="img"></canvas><div class="cargando"><span></span>Dibujando…</div></div>
    <div class="fi-acc"><button class="btn primario" data-baja disabled>↓ Guardar imagen</button><button class="btn" data-comparte disabled hidden>Compartir</button></div>
  </div>`;
  if (!dlg.open) dlg.showModal();
  const $ = (s) => dlg.querySelector(s), canvas = $("canvas");
  let turno = 0;
  const pinta = async () => {
    const mio = ++turno;
    $(".rs-lienzo").classList.add("dibujando");
    $("[data-baja]").disabled = $("[data-comparte]").disabled = true;
    const d = datosDelAnio(anio, propias(), coleccionPropia().cartas);
    const tmp = document.createElement("canvas");
    try { await dibuja(tmp, d, yoMismo()); } catch (err) { if (mio === turno) aviso("No se pudo dibujar: " + err.message); return; }
    if (mio !== turno || !dlg.open) return;
    canvas.getContext("2d").drawImage(tmp, 0, 0);
    canvas.setAttribute("aria-label", `Resumen de ${anio}: ${d.titulos} títulos, ${Math.round(d.horas)} horas, ${d.eps} episodios.`);
    $(".rs-lienzo").classList.remove("dibujando");
    $("[data-baja]").disabled = $("[data-comparte]").disabled = false;
  };
  const blob = () => new Promise((ok, ko) => canvas.toBlob((b) => b ? ok(b) : ko(new Error("el navegador no ha dado la imagen")), "image/png"));
  const nombre = () => `kiroku-${yoMismo().alias}-${anio}.png`;
  dlg.querySelectorAll("[data-cierra]").forEach((b) => b.addEventListener("click", () => dlg.close()));
  dlg.onclick = (ev) => { if (ev.target === dlg) dlg.close(); };
  $("[data-anio]").addEventListener("change", (ev) => { anio = +ev.target.value; pinta(); });
  $("[data-baja]").addEventListener("click", async () => {
    try {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(await blob());
      a.download = nombre();
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } catch (err) { aviso("No se pudo guardar: " + err.message); }
  });
  // En el móvil, la hoja de compartir del sistema
  const puede = (() => { try { return navigator.canShare?.({ files: [new File([""], "x.png", { type: "image/png" })] }); } catch { return false; } })();
  $("[data-comparte]").hidden = !puede;
  $("[data-comparte]").addEventListener("click", async () => {
    try { await navigator.share({ files: [new File([await blob()], nombre(), { type: "image/png" })], title: `Mi ${anio} en KIROKU` }); }
    catch (err) { if (err.name !== "AbortError") aviso("No se pudo compartir: " + err.message); }
  });
  pinta();
}
