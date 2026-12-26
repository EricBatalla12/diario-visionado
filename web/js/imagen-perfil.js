// La imagen de tu enlace público (1.0.3): lo que sale al pegarlo en Discord o en
// WhatsApp. La dibuja tu navegador con lo mismo que enseña el enlace
// (kiroku_publico: nada que no se vea ya sin cuenta) y la sirve el Worker en
// /p/alias.jpg. Se hace al activar el enlace o al copiarlo, y cada semana al entrar.
import { yoMismo } from "./almacen.js";
import { publico, guardaImagen } from "./nube.js";
import { F, C, imagen, fuentes, cabe, lineas, portada } from "./resumen.js";

const W = 1200, H = 630, CLAVE = "kiroku:imagen-publica", SEMANA = 7 * 864e5;
const hex = (c) => /^#[0-9a-f]{6}$/i.test(c || "") ? c : null;
const rgba = (c, a) => `rgba(${parseInt(c.slice(1, 3), 16)},${parseInt(c.slice(3, 5), 16)},${parseInt(c.slice(5, 7), 16)},${a})`;
const num = (n) => Math.round(+n || 0).toLocaleString("es-ES");

export async function dibuja(canvas, d) {
  canvas.width = W; canvas.height = H;
  const x = canvas.getContext("2d"), c = d.cifras || {}, nombre = String(d.perfil.nombre || d.perfil.alias);
  const favs = (d.favoritos || []).filter((f) => f?.media?.coverImage).slice(0, 5), color = hex(favs[0]?.media.coverImage.color) || C.naranja;
  const media = c.media == null ? "—" : (+c.media).toFixed(2).replace(".", ",");
  const [ims] = await Promise.all([Promise.all(favs.map((f) => imagen(f.media.coverImage.extraLarge || f.media.coverImage.large))), fuentes([nombre, d.perfil.alias, "NOTAMEDIAVISTOSEPISODIOSHORAS0123456789,.@"])]);
  const txt = (t, px, py, f, col, al = "left") => { x.font = f; x.fillStyle = col; x.textAlign = al; x.textBaseline = "alphabetic"; x.fillText(t, px, py); };
  const esp = (v) => { if ("letterSpacing" in x) x.letterSpacing = v; };
  // Fondo: negro, el color de su favorito y la rejilla
  x.fillStyle = C.negro; x.fillRect(0, 0, W, H);
  let g = x.createRadialGradient(W * .8, 0, 0, W * .8, 0, 800); g.addColorStop(0, rgba(color, .34)); g.addColorStop(1, rgba(color, 0)); x.fillStyle = g; x.fillRect(0, 0, W, H);
  g = x.createRadialGradient(0, H, 0, 0, H, 620); g.addColorStop(0, "rgba(255,107,26,.2)"); g.addColorStop(1, "rgba(255,107,26,0)"); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.strokeStyle = "rgba(255,255,255,.03)"; x.lineWidth = 1; x.beginPath();
  for (let i = 60; i < W; i += 60) { x.moveTo(i, 0); x.lineTo(i, H); } for (let j = 60; j < H; j += 60) { x.moveTo(0, j); x.lineTo(W, j); } x.stroke();
  // La marca
  x.fillStyle = C.naranja; x.fillRect(56, 46, 84, 52); txt("記録", 98, 84, "33px " + F.jp, C.negro, "center");
  esp("7px"); txt("KIROKU", 158, 82, "700 27px " + F.hud, C.texto); esp("0px");
  // Quién
  x.font = "800 76px " + F.display; txt(cabe(x, nombre, 680), 54, 194, x.font, C.texto);
  txt("@" + d.perfil.alias, 58, 234, "400 25px " + F.mono, C.gris);
  // La nota media, enorme, a la derecha
  if (c.media != null) {
  esp("-7px"); txt(media, W - 63, 180, "800 112px " + F.mono, C.naranja, "right"); esp("0px");
  esp("5px"); txt("NOTA MEDIA", W - 51, 228, "700 21px " + F.hud, C.gris, "right"); esp("0px");
  }
  // Sus favoritos; si no hay, las cifras en grande
  const cifras = [[num(c.vistos ?? c.terminados), "VISTOS"], [num(c.eps), "EPISODIOS"], [num((+c.minutos || 0) / 60), "HORAS"]];
  if (favs.length) {
    const pw = 176, ph = 250, hueco = 22;
    favs.forEach((f, i) => portada(x, ims[i], hex(f.media.coverImage.color), 56 + i * (pw + hueco), 274, pw, ph, 14));
    // Lo que no tenga portada, con su título
    favs.forEach((f, i) => { if (!ims[i]) { x.font = "800 22px " + F.display; lineas(x, String(f.titulo || ""), pw - 24, 5).forEach((l, k) => txt(l, 68 + i * (pw + hueco), 312 + k * 27, x.font, C.texto)); } });
  }
  let px = 56;
  for (const [n, t] of cifras) {
    const y = favs.length ? 584 : 420, tam = favs.length ? 34 : 84;
    txt(n, px, y, `800 ${tam}px ${F.mono}`, C.texto); const w = x.measureText(n).width;
    esp("3px"); txt(t, px + (favs.length ? w + 12 : 4), favs.length ? y : y + 40, "700 18px " + F.hud, C.gris); const w2 = x.measureText(t).width; esp("0px");
    px += favs.length ? w + 12 + w2 + 40 : Math.max(w, w2) + 80;
  }
}

const jpeg = (canvas, q) => new Promise((ok, no) => canvas.toBlob((b) => b ? ok(b) : no(new Error("no se pudo hacer la imagen")), "image/jpeg", q));
let haciendo = null;
// `fuerza`: aunque la de esta semana ya esté. Si falla no pasa nada: sale la de KIROKU
export const asegura = ({ fuerza = false } = {}) => haciendo ||= (async () => {
  try {
    const yo = yoMismo();
    if (!yo?.publico) return false;
    const ya = JSON.parse(localStorage.getItem(CLAVE) || "null");
    if (!fuerza && ya?.id === yo.id && Date.now() - ya.en < SEMANA) return true;
    const d = await publico(yo.alias);
    if (!d?.perfil) return false;
    const lienzo = document.createElement("canvas");
    await dibuja(lienzo, d);
    let b = await jpeg(lienzo, .88);
    for (const q of [.75, .6]) if (b.size > 240000) b = await jpeg(lienzo, q);
    const url = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });
    if (!(await guardaImagen(url.slice(url.indexOf(",") + 1)))) return false;   // sin la migración
    localStorage.setItem(CLAVE, JSON.stringify({ id: yo.id, en: Date.now() }));
    return true;
  } catch (err) { console.warn("KIROKU: la imagen del enlace público", err); return false; } finally { haciendo = null; }
})();
