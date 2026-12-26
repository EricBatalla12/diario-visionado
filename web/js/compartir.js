// 共有 — compartir un título como imagen (1.0, T). Una imagen vertical para
// historias (1080 × 1920) con la portada, tu nota, el estado, los apartados y, si
// quieres, tu comentario. Se dibuja en este navegador con las piezas del resumen
// del año (resumen.js): no se sube nada a ningún sitio. En el móvil, la hoja de
// compartir del sistema; en el PC, la descarga.
import { esc, aviso, rango, fmtNota, ESTADOS, listaApartados, formato, nombreTipo, totalDe, unidad, tipoDe, MESES, legible } from "./ui.js";
import { yoMismo } from "./almacen.js";
import { F, C, COLOR_R, imagen, fuentes, cabe, lineas, portada } from "./resumen.js";

const W = 1080, H = 1920;
// Los colores de los estados (los de kiroku.css; en el canvas no hay variables)
const COLOR_E = { visto: "#37f29a", viendo: "#39d8ff", pausa: "#8fa6d8", pendiente: "#ff6b1a", revisto: "#a77bff", abandonado: "#ff2e55" };
const fmt = (n) => String(n).replace(".", ",");
const hex = (c) => /^#[0-9a-f]{6}$/i.test(c || "") ? c : null;
const rgba = (c, a) => { const h = hex(c) || "#ff6b1a"; return `rgba(${parseInt(h.slice(1, 3), 16)},${parseInt(h.slice(3, 5), 16)},${parseInt(h.slice(5, 7), 16)},${a})`; };

// Lo que dice la línea del estado: «VISTO · MARZO 2025», «VIENDO · 7 / 12 EP.»…
function lineaEstado(e) {
  const es = ESTADOS[e.estado] || ESTADOS.pendiente, total = totalDe(e);
  const cuando = e.anio ? [e.mes ? MESES[e.mes - 1] : null, e.anio].filter(Boolean).join(" ") : null;
  const prog = ["viendo", "pausa", "abandonado"].includes(e.estado) && e.tipo !== "peli" ? `${e.progreso || 0}${total ? " / " + total : ""} ${unidad(e)}` : null;
  return [es.nombre, prog, cuando].filter(Boolean).join("  ·  ").toUpperCase();
}

export async function dibuja(canvas, e, quien, { comentario = true } = {}) {
  canvas.width = W; canvas.height = H;
  const x = canvas.getContext("2d");
  const m = e.media || {}, color = hex(m.coverImage?.color) || C.naranja;
  const titulo = e.titulo || "Sin título";
  const com = comentario && !e.oculto ? String(e.comentario || "").trim() : "";
  const r = rango(e.nota), colN = r ? COLOR_R[r.r] : C.tenue;
  const ap = listaApartados(e.apartados).slice(0, 6);
  const [im] = await Promise.all([imagen(m.coverImage?.extraLarge || m.coverImage?.large),
    fuentes([titulo, quien.nombre, quien.alias, com, lineaEstado(e), "0123456789,ÁÉÍÓÚáéíóúñ«»", ...ap.map(([, n, jp]) => n + jp)])]);
  const txt = (t, px, py, f, col, al = "left", base = "alphabetic") => { x.font = f; x.fillStyle = col; x.textAlign = al; x.textBaseline = base; x.fillText(t, px, py); };
  const esp = (v) => { if ("letterSpacing" in x) x.letterSpacing = v; };

  // Fondo: la portada enorme y apagada detrás, el color de la portada y la rejilla
  x.fillStyle = C.negro; x.fillRect(0, 0, W, H);
  if (im) {
    x.save(); x.globalAlpha = .22;
    const k = Math.max(W / im.naturalWidth, 1200 / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k;
    x.drawImage(im, (W - w) / 2, -80, w, h); x.restore();
  }
  let g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "rgba(6,6,9,.35)"); g.addColorStop(.45, "rgba(6,6,9,.86)"); g.addColorStop(.62, "rgba(6,6,9,1)");
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  g = x.createRadialGradient(W * .85, 120, 0, W * .85, 120, 900); g.addColorStop(0, rgba(color, .32)); g.addColorStop(1, rgba(color, 0)); x.fillStyle = g; x.fillRect(0, 0, W, H);
  g = x.createRadialGradient(0, H, 0, 0, H, 900); g.addColorStop(0, "rgba(255,107,26,.18)"); g.addColorStop(1, "rgba(255,107,26,0)"); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.strokeStyle = "rgba(255,255,255,.03)"; x.lineWidth = 1; x.beginPath();
  for (let i = 60; i < W; i += 60) { x.moveTo(i, 0); x.lineTo(i, H); } for (let j = 60; j < H; j += 60) { x.moveTo(0, j); x.lineTo(W, j); } x.stroke();
  // El kanji del estado, enorme y casi invisible, en vertical a la derecha
  const es = ESTADOS[e.estado] || ESTADOS.pendiente, colE = COLOR_E[e.estado] || C.naranja;
  x.save(); x.translate(W - 40, 1010); x.font = "260px " + F.jp; x.fillStyle = rgba(colE, .045); x.textAlign = "left"; x.textBaseline = "top";
  [...es.jp].forEach((c, i) => x.fillText(c, -230, i * 250)); x.restore();

  // Cabecera
  x.fillStyle = C.naranja; x.fillRect(64, 70, 138, 84); txt("記録", 133, 114, "52px " + F.jp, C.negro, "center", "middle");
  esp("10px"); txt("KIROKU", 226, 112, "700 40px " + F.hud, C.texto); esp("2px");
  txt(cabe((x.font = "400 22px " + F.mono, x), "EL ARCHIVO DE @" + quien.alias.toUpperCase(), 600), 228, 148, "400 22px " + F.mono, C.gris); esp("0px");

  // La portada, grande y centrada, con el filo del color del estado
  const pw = 600, ph = 860, px = (W - pw) / 2, py = 210;
  x.save(); x.shadowColor = rgba(color, .55); x.shadowBlur = 80; x.fillStyle = C.negro; x.fillRect(px + 20, py + 20, pw - 40, ph - 40); x.restore();
  portada(x, im, color, px, py, pw, ph, 30);
  x.fillStyle = colE; x.fillRect(px, py + ph + 14, pw, 6);
  // La nota, en su sello arriba a la derecha de la portada
  const bw = 210, bh = 150, bx = px + pw - bw + 40, by = py - 40;
  x.fillStyle = "rgba(6,6,9,.94)"; x.fillRect(bx, by, bw, bh); x.strokeStyle = colN; x.lineWidth = 3; x.strokeRect(bx + 1.5, by + 1.5, bw - 3, bh - 3);
  txt(e.nota == null ? "—" : fmt(fmtNota(e.nota)), bx + bw / 2, by + 74, `800 ${e.nota != null && e.nota >= 10 ? 76 : 88}px ${F.mono}`, colN, "center", "middle");
  esp("4px"); txt(r ? "RANGO " + r.r : "SIN NOTA", bx + bw / 2, by + 130, "700 22px " + F.mono, C.gris, "center"); esp("0px");

  // Título y lo de AniList
  let y = py + ph + 104;
  x.font = "800 66px " + F.display;
  const ls = lineas(x, titulo, W - 128, 2);
  ls.forEach((l, i) => txt(l, 64, y + i * 74, x.font, C.texto));
  y += (ls.length - 1) * 74 + 50;
  const sub = [formato(m) || nombreTipo(tipoDe(e), m), m.seasonYear || m.startDate?.year, m.studio].filter(Boolean).join("  ·  ");
  if (sub) { txt(cabe((x.font = "400 26px " + F.mono, x), sub, W - 128), 64, y, x.font, C.gris); y += 54; }
  esp("3px"); txt(cabe((x.font = "700 26px " + F.hud, x), lineaEstado(e), W - 128), 64, y, x.font, colE); esp("0px");
  y += 40;

  // Apartados: barras finas, dos columnas
  if (ap.length) {
    y += 14;
    ap.forEach(([k, n, jp], i) => {
      const col = i % 2, fila = Math.floor(i / 2), ax = 64 + col * 486, ay = y + fila * 58, aw = 440;
      txt(jp, ax, ay + 22, "30px " + F.jp, C.naranja); esp("2px"); txt([...n].length > 20 ? [...n].slice(0, 19).join("") + "…" : n.toUpperCase(), ax + 46, ay + 22, "700 21px " + F.hud, C.gris); esp("0px");
      txt(fmt(e.apartados[k]), ax + aw, ay + 22, "800 28px " + F.mono, C.texto, "right");
      x.fillStyle = C.linea; x.fillRect(ax, ay + 36, aw, 6); x.fillStyle = C.naranja; x.fillRect(ax, ay + 36, aw * e.apartados[k] / 10, 6);
    });
    y += Math.ceil(ap.length / 2) * 58 + 10;
  }

  // El comentario, entre comillas, lo que quepa hasta el pie
  const limite = 1730;
  if (com && y < limite - 100) {
    y += 30;
    x.fillStyle = C.naranja; x.fillRect(64, y, 4, 1);   // (se alarga abajo)
    x.font = "400 30px " + F.mono;
    const max = Math.max(1, Math.floor((limite - y - 20) / 44));
    const cl = lineas(x, "«" + com.replace(/\s+/g, " ") + "»", W - 168, Math.min(max, 6));
    if (cl.length && !cl.at(-1).endsWith("»") && !cl.at(-1).endsWith("…")) cl[cl.length - 1] = cabe(x, cl.at(-1) + "…", W - 168);
    cl.forEach((l, i) => txt(l, 92, y + 34 + i * 44, x.font, C.texto));
    x.fillStyle = C.naranja; x.fillRect(64, y, 4, cl.length * 44 + 10);
  }

  // Pie
  x.fillStyle = C.naranja; x.fillRect(64, 1782, 60, 4);
  txt(cabe((x.font = "700 30px " + F.hud, x), quien.nombre, 640), 64, 1832, x.font, C.texto);
  txt("kiroku.el-grimorio.workers.dev", 64, 1872, "400 22px " + F.mono, C.tenue);
  txt("共有", W - 64, 1866, "52px " + F.jp, C.naranja, "right");
  // Líneas de barrido, como en la web
  x.fillStyle = "rgba(0,0,0,.10)"; for (let j = 0; j < H; j += 4) x.fillRect(0, j, W, 1);
}

// El diálogo: la imagen, «Con mi comentario», Guardar y Compartir
let dlg = null;
export function abre(e) {
  if (!e) return;
  const quien = yoMismo();
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.className = "importar comparte-dlg";
    dlg.setAttribute("aria-label", "Compartir como imagen");
    document.body.append(dlg);
    dlg.addEventListener("click", (ev) => { if (ev.target === dlg) dlg.close(); });
  }
  const conCom = Boolean(String(e.comentario || "").trim()) && !e.oculto;
  dlg.innerHTML = `<div class="imp-caja">
    <header class="imp-cab"><h2 class="p-tit"><span>Compartir como imagen</span><i>共有</i></h2><button class="imp-x" data-cierra aria-label="Cerrar">✕</button></header>
    <div class="cm-lienzo dibujando"><canvas width="${W}" height="${H}" role="img" aria-label="${esc(e.titulo)}: tu nota y tu registro, como imagen"></canvas><div class="cargando"><span></span>Dibujando…</div></div>
    ${conCom ? `<label class="cm-com"><input type="checkbox" data-cm-com checked> Con mi comentario</label>` : ""}
    <p class="cm-nota">Se hace en tu navegador: no se sube a ningún sitio.</p>
    <div class="fi-acc"><button class="btn primario" data-cm-baja disabled>↓ Guardar</button><button class="btn" data-cm-comparte disabled hidden>↗ Compartir</button><button class="btn" data-cierra>Cerrar</button></div></div>`;
  dlg.querySelectorAll("[data-cierra]").forEach((b) => b.addEventListener("click", () => dlg.close()));
  dlg.showModal();
  const canvas = dlg.querySelector("canvas"), caja = dlg.querySelector(".cm-lienzo");
  const baja = dlg.querySelector("[data-cm-baja]"), comp = dlg.querySelector("[data-cm-comparte]"), chk = dlg.querySelector("[data-cm-com]");
  let vez = 0;
  const pinta = async () => {
    const mia = ++vez;
    caja.classList.add("dibujando"); baja.disabled = comp.disabled = true;
    // Se dibuja aparte y se copia al acabar: así no se ve a medias
    const tmp = document.createElement("canvas");
    try { await dibuja(tmp, e, quien, { comentario: chk ? chk.checked : false }); }
    catch (err) { if (mia === vez) caja.querySelector(".cargando").lastChild.textContent = "No se pudo dibujar"; return; }
    if (mia !== vez || !canvas.isConnected) return;
    canvas.getContext("2d").drawImage(tmp, 0, 0);
    caja.classList.remove("dibujando"); baja.disabled = comp.disabled = false;
  };
  chk?.addEventListener("change", pinta);
  pinta();
  const blob = () => new Promise((ok, ko) => canvas.toBlob((b) => b ? ok(b) : ko(new Error("el navegador no ha dado la imagen")), "image/png"));
  const nombre = `kiroku-${quien.alias}-${String(e.titulo || "titulo").toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "titulo"}.png`;
  baja.addEventListener("click", async () => {
    try {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(await blob());
      a.download = nombre;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } catch (err) { aviso("No se pudo guardar: " + legible(err)); }
  });
  // En el móvil, la hoja de compartir del sistema (si puede compartir archivos)
  comp.hidden = !(() => { try { return navigator.canShare?.({ files: [new File([""], "x.png", { type: "image/png" })] }); } catch { return false; } })();
  comp.addEventListener("click", async () => {
    try { await navigator.share({ files: [new File([await blob()], nombre, { type: "image/png" })], title: `${e.titulo} en KIROKU` }); }
    catch (err) { if (err.name !== "AbortError") aviso("No se pudo compartir: " + legible(err)); }
  });
}
