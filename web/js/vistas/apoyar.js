// APOYAR 応援 — el apartado de donaciones (0.9.6, Eric: «que cuando entres sea
// un apartado aparte con un mensajito chulo y todo kawaii», con un objetivo a
// la vista). Se abre desde ⋮ → Apoyar KIROKU y desde «♥ Apoyar» del pie.
//
// El enlace es DONAR de config.js (PayPal, Ko-fi, Buy Me a Coffee…: el botón
// dice cuál) y el objetivo, META_DONAR: qué y cuánto. Lo recaudado lo apunta
// solo el webhook de Ko-fi (worker/index.js → kiroku_kofi) y aquí se lee con
// kiroku_apoyo (13-12): lo que pase de la primera meta va a la segunda. Sin
// esa migración, o sin red, vale el `llevamos` de config.js.
import { esc, reducido } from "../ui.js";
import * as config from "../config.js";
import { apoyo } from "../nube.js";
import { estilos } from "../estilos.js";

await estilos();   // su CSS va en aparte.css

const enlace = () => (typeof config.DONAR === "string" && /^https:\/\//.test(config.DONAR) ? config.DONAR : null);
const SITIOS = [[/(^|\.)ko-fi\.com$/, "Ko-fi"], [/(^|\.)buymeacoffee\.com$/, "Buy Me a Coffee"], [/(^|\.)paypal\.(me|com)$/, "PayPal"]];
const sitio = (url) => { try { const h = new URL(url).hostname; return SITIOS.find(([r]) => r.test(h))?.[1] || h; } catch { return ""; } };
const euros = (n) => `${(+n || 0).toLocaleString("es-ES", { maximumFractionDigits: 2 })} €`;

// La mascota: una bolita naranja con la cinta de KIROKU
const MASCOTA = `<svg class="ap-masc" viewBox="0 0 120 120" aria-hidden="true">
  <ellipse cx="60" cy="112" rx="34" ry="5" fill="rgba(0,0,0,.45)"/>
  <path d="M60 14c29 0 46 21 46 49 0 27-18 43-46 43S14 90 14 63c0-28 17-49 46-49z" fill="url(#ap-g)"/>
  <defs><linearGradient id="ap-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb072"/><stop offset="1" stop-color="#ff6b1a"/></linearGradient></defs>
  <path d="M17 44c26-9 60-9 86 0l-2 11c-26-8-56-8-82 0z" fill="#16161f"/>
  <text x="60" y="53" text-anchor="middle" font-size="10" font-weight="800" fill="#ff8c42" font-family="Zen Kaku Gothic New, sans-serif">記録</text>
  <g class="ap-ojos"><ellipse cx="44" cy="70" rx="6.5" ry="8" fill="#16161f"/><ellipse cx="76" cy="70" rx="6.5" ry="8" fill="#16161f"/>
  <circle cx="46.5" cy="66.5" r="2.6" fill="#fff"/><circle cx="78.5" cy="66.5" r="2.6" fill="#fff"/><circle cx="42.5" cy="73" r="1.2" fill="#fff"/><circle cx="74.5" cy="73" r="1.2" fill="#fff"/></g>
  <ellipse cx="33" cy="82" rx="7" ry="4" fill="#ff4f9a" opacity=".55"/><ellipse cx="87" cy="82" rx="7" ry="4" fill="#ff4f9a" opacity=".55"/>
  <path d="M53 80q3.5 4 7 0q3.5 4 7 0" stroke="#16161f" stroke-width="2.4" fill="none" stroke-linecap="round"/>
</svg>`;

// La misma, en pequeño, corriendo por la barra del objetivo
const MINI = `<svg viewBox="0 0 40 36" aria-hidden="true"><path d="M20 3c10 0 16 7 16 16 0 9-6 14-16 14S4 28 4 19C4 10 10 3 20 3z" fill="#ff8c42"/><path d="M5 13c9-3 21-3 30 0l-1 4c-9-3-19-3-28 0z" fill="#16161f"/><circle cx="14" cy="21" r="2.6" fill="#16161f"/><circle cx="26" cy="21" r="2.6" fill="#16161f"/><ellipse cx="10" cy="26" rx="3" ry="1.6" fill="#ff4f9a" opacity=".6"/><ellipse cx="30" cy="26" rx="3" ry="1.6" fill="#ff4f9a" opacity=".6"/></svg>`;

export function pinta(raiz) {
  const url = enlace(), m = config.META_DONAR, meta = m && +m.meta > 0 ? m : null;
  const pct = meta ? Math.min(100, Math.round(((+meta.llevamos || 0) / meta.meta) * 100)) : 0;
  const m2 = config.META_DONAR_2, meta2 = m2 && +m2.meta > 0 ? m2 : null;
  const pct2 = meta2 ? Math.min(100, Math.round(((+meta2.llevamos || 0) / meta2.meta) * 100)) : 0;
  const donde = url ? sitio(url) : "";
  raiz.innerHTML = `
  <header class="vista-cab">
    <h1 class="vista-tit"><span>Apoya KIROKU</span><i>応援</i></h1>
  </header>
  <section class="ap">
    <div class="ap-escena" aria-hidden="true">${Array.from({ length: 14 }, (_, i) => `<i class="ap-petalo" style="--x:${(i * 37) % 100}%;--d:${6 + (i % 5) * 1.6}s;--r:${(i * 53) % 360}deg;--t:${-(i * 1.3).toFixed(1)}s">${i % 4 ? "✿" : "♡"}</i>`).join("")}</div>
    <div class="ap-hola">
      ${MASCOTA}
      <div class="ap-bocadillo">
        <p class="ap-saludo">¡Hola, operador! <span class="ap-kao">(｡•̀ᴗ-)✧</span></p>
        <p>KIROKU lo hace <b>una sola persona</b>, a ratos y con mucho cariño. No tiene anuncios y todo lo que ves es gratis para todos.</p>
        <p>Si te gusta y te sobra algo, un café ☕ ayuda a que siga creciendo. Y si no, ¡no pasa nada! Que lo uses y se lo enseñes a tus amigos ya es el mejor apoyo <span class="ap-cor">♡</span></p>
      </div>
    </div>
    ${meta ? `<article class="panel esquinas ap-meta" data-meta="1">
      <p class="ap-et">Objetivo ahora mismo</p>
      <h2>${esc(meta.que || "Objetivo")}</h2>
      ${meta.detalle ? `<p class="ap-det">${esc(meta.detalle)}</p>` : ""}
      <div class="ap-barra" role="progressbar" aria-valuemin="0" aria-valuemax="${+meta.meta}" aria-valuenow="${+meta.llevamos || 0}" aria-label="Llevamos ${esc(euros(meta.llevamos))} de ${esc(euros(meta.meta))}">
        <span style="--p:${pct}%"></span><b class="ap-corre" style="--p:${pct}%">${MINI}</b>
      </div>
      <p class="ap-cifra"><b>${esc(euros(meta.llevamos))}</b> de ${esc(euros(meta.meta))}<span>${pct >= 100 ? "¡Conseguido! Gracias, de verdad ♡" : `${pct} %`}</span></p>
    </article>` : ""}
    ${meta2 ? `<article class="panel ap-meta ap-meta-2" data-meta="2">
      <p class="ap-et">Y después</p>
      <h2>${esc(meta2.que || "Objetivo")}</h2>
      ${meta2.detalle ? `<p class="ap-det">${esc(meta2.detalle)}</p>` : ""}
      <div class="ap-barra" role="progressbar" aria-valuemin="0" aria-valuemax="${+meta2.meta}" aria-valuenow="${+meta2.llevamos || 0}" aria-label="Llevamos ${esc(euros(meta2.llevamos))} de ${esc(euros(meta2.meta))}">
        <span style="--p:${pct2}%"></span></div>
      <p class="ap-cifra"><b>${esc(euros(meta2.llevamos))}</b> de ${esc(euros(meta2.meta))}<span>${pct2 >= 100 ? "¡Conseguido! ♡" : `${pct2} %`}</span></p>
    </article>` : ""}
    ${url ? `<a class="btn primario ap-boton" href="${esc(url)}" target="_blank" rel="noopener">☕ Invítame a un café</a>
      <p class="ap-nota tenue">Se abre ${esc(donde)} en otra pestaña. Lo que pongas, lo eliges tú.</p>`
      : `<p class="ap-nota tenue">Aún no hay forma de donar. ¡Gracias por querer!</p>`}
    <div class="ap-dos">
      <section class="panel ap-caja">
        <h2 class="p-tit"><span>¿En qué se usa?</span><i>用途</i></h2>
        <ul class="ap-lista">
          <li><i>⌂</i><span><b>Una dirección propia</b> para KIROKU, más fácil de recordar y de compartir.</span></li>
          <li><i>⚡</i><span><b>Que aguante si llega más gente.</b> Hoy vive en planes gratis (Cloudflare y Supabase), y con muchos usuarios se quedan cortos.</span></li>
          <li><i>☕</i><span><b>Cafés</b> para las noches de programar parches nuevos.</span></li>
        </ul>
      </section>
      <section class="panel ap-caja">
        <h2 class="p-tit"><span>Gratis también se apoya</span><i>無料</i></h2>
        <ul class="ap-lista">
          <li><i>友</i><span><b>Invita a tus amigos</b> y comparad archivos, afinidad y cartas.</span></li>
          <li><i>推</i><span><b>Recomienda títulos</b> y cambia tus repetidas en el Gacha.</span></li>
          <li><i>⚑</i><span><b>Cuenta lo que falla</b> o lo que echas de menos: así salen los parches.</span></li>
        </ul>
      </section>
    </div>
    <p class="ap-gracias">Gracias por estar aquí <span class="ap-kao">(´｡• ᵕ •｡\`)</span> ♡</p>
  </section>`;
  raiz.querySelector(".ap")?.classList.toggle("quieto", reducido());
  // Lo de verdad, de la base de datos: primero la meta de ahora y lo que
  // sobre, a la siguiente. Si no llega, se queda lo de config.js
  if (meta) apoyo().then((d) => {
    if (!d || !raiz.isConnected) return;
    ponCifra(raiz.querySelector('[data-meta="1"]'), Math.min(d.total, meta.meta), meta.meta, "¡Conseguido! Gracias, de verdad ♡");
    ponCifra(raiz.querySelector('[data-meta="2"]'), Math.max(0, d.total - meta.meta), meta2?.meta, "¡Conseguido! ♡");
  }).catch(() => {});
}

function ponCifra(art, llevamos, meta, hecho) {
  if (!art || !(+meta > 0)) return;
  const pct = Math.min(100, Math.round((llevamos / meta) * 100));
  const barra = art.querySelector(".ap-barra");
  barra.setAttribute("aria-valuenow", llevamos);
  barra.setAttribute("aria-label", `Llevamos ${euros(llevamos)} de ${euros(meta)}`);
  barra.querySelectorAll("[style]").forEach((e) => e.style.setProperty("--p", `${pct}%`));
  art.querySelector(".ap-cifra").innerHTML = `<b>${esc(euros(llevamos))}</b> de ${esc(euros(meta))}<span>${pct >= 100 ? hecho : `${pct} %`}</span>`;
}
