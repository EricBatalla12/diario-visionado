// Tutorial guiado: un recorrido por las secciones que ilumina cada parte y
// explica para qué sirve. Sale solo la primera vez que alguien crea su
// cuenta y se puede repetir desde el menú ⋮. No guarda nada en la base de
// datos: basta con recordarlo en este navegador.

const CLAVE = "kiroku:tutorial";

// Por capítulos: cada uno tiene su sección (`ruta`) y el recorrido va a ella
// solo. Un paso cuyo `sel` no esté (archivo vacío, sección que no ha cargado)
// se cuenta igual, en el centro: a una cuenta nueva también le sirve.
// 22-12 (Eric: «tutorial más corto»): cuatro pasos. Lo demás lo enseña cada
// sitio la primera vez, con sus pistas (`pista()` en ui.js).
const CAPITULOS = [
  { jp: "記録", nombre: "Apuntar", pasos: [
    { sel: "#btn-busca", titulo: "Bienvenido a KIROKU", jp: "記録",
      texto: "Tu archivo de anime y manga. Busca cualquier título aquí y apúntalo como pendiente, viendo o visto. ¿Ya tienes una lista? En ⋮ → Tus datos la traes de AniList o MyAnimeList." },
  ] },
  { jp: "今", nombre: "Hoy", ruta: "hoy", pasos: [
    { sel: ".hoy-viendo", titulo: "Lo que tienes a medias", jp: "視聴中",
      texto: "Pulsa +1 al ver un episodio (o desliza la carta). Al llegar al último, se marca como visto. Debajo, lo que sale esta semana." },
  ] },
  { jp: "人", nombre: "Perfil", ruta: "perfil", pasos: [
    { sel: ".id-op", titulo: "Tu perfil", jp: "人",
      texto: "Tu nivel, tu escaparate, tus estadísticas y tus logros. Con el lápiz ✎ cambias cada caja del escaparate." },
  ] },
  { jp: "友", nombre: "Gente", ruta: "operadores", pasos: [
    { sel: ".ops", titulo: "Gente", jp: "友",
      texto: "Lo que van viendo tus amigos, y quién más usa KIROKU, por afinidad contigo. Y en ⋮, lo demás: ajustes, tus datos y este tutorial. Que lo disfrutes." },
  ] },
];
const PASOS = CAPITULOS.flatMap((c, k) => c.pasos.map((p) => ({ ...p, cap: k, ruta: p.ruta || c.ruta })));

export const visto = () => { try { return localStorage.getItem(CLAVE) === "1"; } catch { return true; } };
const marca = () => { try { localStorage.setItem(CLAVE, "1"); } catch {} };

let activo = null;

export function arranca() {
  if (activo) return;
  // Al acabar se vuelve a donde estabas
  const origen = /^#\/[a-z]/.test(location.hash) ? location.hash : "#/hoy";
  let i = 0, turno = 0;

  const capa = document.createElement("div");
  capa.className = "tuto";
  capa.innerHTML = `<div class="tuto-foco"></div>
    <div class="tuto-burbuja" role="dialog" aria-modal="true" aria-labelledby="tuto-t" aria-describedby="tuto-x">
      <div class="tuto-caps" role="group" aria-label="Capítulos">${CAPITULOS.map((c, k) => `<button data-cap="${k}" title="${c.nombre}" aria-label="${c.nombre}"><i aria-hidden="true">${c.jp[0]}</i></button>`).join("")}</div>
      <div class="tuto-cab"><i aria-hidden="true"></i><h2 id="tuto-t"></h2><small></small></div>
      <p id="tuto-x"></p>
      <div class="tuto-acc">
        <button class="enlace" data-tuto="salta">Saltar</button>
        <span class="hueco"></span>
        <button class="btn" data-tuto="atras">◀</button>
        <button class="btn primario" data-tuto="sigue"></button>
      </div>
    </div>`;
  document.body.append(capa);
  const foco = capa.querySelector(".tuto-foco"), burbuja = capa.querySelector(".tuto-burbuja");

  const cierra = () => {
    marca();
    turno++;
    if (location.hash !== origen) location.hash = origen;
    removeEventListener("resize", coloca); removeEventListener("scroll", coloca, true);
    document.removeEventListener("keydown", tecla, true);
    capa.classList.add("fuera");
    setTimeout(() => capa.remove(), 250);
    activo = null;
  };
  const muestra = async (n) => {
    i = Math.max(0, Math.min(PASOS.length - 1, n));
    const p = PASOS[i], mio = ++turno, cap = CAPITULOS[p.cap];
    burbuja.querySelector(".tuto-cab i").textContent = p.jp;
    burbuja.querySelector("h2").textContent = p.titulo;
    burbuja.querySelector("small").textContent = `${cap.nombre} · ${i + 1}/${PASOS.length}`;
    burbuja.querySelector("p").textContent = p.texto;
    burbuja.querySelector("[data-tuto=atras]").hidden = i === 0;
    burbuja.querySelector("[data-tuto=sigue]").textContent = i === PASOS.length - 1 ? "Empezar" : "Siguiente ▶";
    capa.querySelectorAll("[data-cap]").forEach((b, k) => { b.classList.toggle("on", k === p.cap); b.classList.toggle("pasado", k < p.cap); if (k === p.cap) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current"); });
    burbuja.querySelector("[data-tuto=sigue]").focus({ preventScroll: true });
    // Su sección, si no es esta; y se espera un poco a que pinte lo que se enseña
    if (p.ruta && location.hash !== `#/${p.ruta}`) { coloca(); location.hash = `#/${p.ruta}`; await pausa(120); }
    for (let k = 0; p.sel && !objetivo(p) && k < 20 && mio === turno; k++) await pausa(100);
    if (mio !== turno) return;
    const el = objetivo(p);
    // Lo que no cabe entero se enseña desde arriba, dejando sitio a la cabecera fija
    if (el) {
      const r = el.getBoundingClientRect(), techo = document.querySelector(".cab")?.getBoundingClientRect().bottom || 0, fijo = getComputedStyle(el.closest(".cab, .nav") || el).position === "fixed" || el.closest(".cab, .nav");
      if (!fijo) {
        if (r.height > innerHeight * 0.45) scrollTo({ top: Math.max(0, scrollY + r.top - Math.max(16, Math.min(techo, 70)) - 16), behavior: "instant" });
        else el.scrollIntoView({ block: "center", behavior: "instant" });
      } else if (el.closest(".cab") && r.top < 0) scrollTo({ top: 0, behavior: "instant" });
    }
    coloca();
    // Las secciones cargan cosas a la vez (portadas, lo de AniList): se recoloca
    setTimeout(() => mio === turno && coloca(), 380);
    setTimeout(() => mio === turno && coloca(), 1200);
  };
  function coloca() {
    const el = objetivo(PASOS[i]);
    const m = 8, vw = innerWidth, vh = innerHeight;
    if (!el) {
      foco.style.cssText = `left:${vw / 2}px;top:${vh / 2}px;width:0;height:0`;
      capa.classList.add("centro");
      burbuja.style.cssText = "";
      return;
    }
    capa.classList.remove("centro");
    const r = el.getBoundingClientRect();
    const top = Math.max(4, r.top - m), bottom = Math.min(vh - 4, r.bottom + m);
    foco.style.cssText = `left:${r.left - m}px;top:${top}px;width:${r.width + m * 2}px;height:${bottom - top}px`;
    // La burbuja va debajo si cabe; si no, encima
    const b = burbuja.getBoundingClientRect();
    const ancho = Math.min(380, vw - 24);
    const x = Math.max(12, Math.min(vw - ancho - 12, r.left + r.width / 2 - ancho / 2));
    const debajo = bottom + 12 + b.height < vh;
    // Si no cabe ni debajo ni encima (algo alto), abajo del todo, por encima de lo enseñado
    const suelo = Math.min(vh, document.querySelector("#nav")?.getBoundingClientRect().top > vh / 2 && !el.closest("#nav") ? document.querySelector("#nav").getBoundingClientRect().top : vh);
    const y = debajo && bottom + 12 + b.height < suelo ? bottom + 12 : top - 12 - b.height >= 8 ? top - 12 - b.height : Math.max(12, suelo - b.height - 12);
    burbuja.style.cssText = `left:${x}px;top:${y}px;width:${ancho}px`;
  }
  function tecla(ev) {
    if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); cierra(); }
    else if (ev.key === "ArrowRight") { ev.preventDefault(); ev.stopPropagation(); i === PASOS.length - 1 ? cierra() : muestra(i + 1); }
    else if (ev.key === "ArrowLeft") { ev.preventDefault(); ev.stopPropagation(); muestra(i - 1); }
  }
  capa.addEventListener("click", (ev) => {
    const c = ev.target.closest("[data-cap]");
    if (c) return muestra(PASOS.findIndex((p) => p.cap === +c.dataset.cap));
    const b = ev.target.closest("[data-tuto]");
    if (!b) return;
    const acc = b.dataset.tuto;
    if (acc === "salta") cierra();
    if (acc === "atras") muestra(i - 1);
    if (acc === "sigue") i === PASOS.length - 1 ? cierra() : muestra(i + 1);
  });
  addEventListener("resize", coloca);
  addEventListener("scroll", coloca, true);
  document.addEventListener("keydown", tecla, true);
  activo = capa;
  muestra(0);
}

const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
function objetivo(p) {
  if (!p.sel) return null;
  return [...document.querySelectorAll(p.sel)].find((el) => el.getClientRects().length) || null;
}
