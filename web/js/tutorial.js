// Tutorial guiado: un recorrido por las secciones que ilumina cada parte y
// explica para qué sirve. Sale solo la primera vez que alguien crea su
// cuenta y se puede repetir desde el menú ⋮. No guarda nada en la base de
// datos: basta con recordarlo en este navegador.

const CLAVE = "kiroku:tutorial";

// Por capítulos: cada uno tiene su sección (`ruta`) y el recorrido va a ella
// solo. Un paso cuyo `sel` no esté (archivo vacío, sección que no ha cargado)
// se cuenta igual, en el centro: a una cuenta nueva también le sirve.
const CAPITULOS = [
  { jp: "記録", nombre: "Bienvenida", pasos: [
    { titulo: "Bienvenido a KIROKU", jp: "記録",
      texto: "Tu archivo de anime, manga, manhwa y manhua. Te lo enseño por secciones en un par de minutos. Con los botones de arriba saltas a la que quieras, y puedes dejarlo cuando te apetezca." },
    { sel: "#btn-busca", titulo: "Buscar y añadir", jp: "検索",
      texto: "Busca cualquier anime o manga y añádelo como pendiente, viendo o visto. En el ordenador, la tecla / también abre el buscador." },
    { sel: "#btn-menu", titulo: "¿Ya tienes una lista?", jp: "輸入",
      texto: "En el menú ⋮ puedes traer tu lista de AniList con tu nombre de usuario, la de MyAnimeList con su archivo, o una lista de títulos escrita a mano." },
  ] },
  { jp: "今", nombre: "Hoy", ruta: "hoy", pasos: [
    { sel: ".hoy-viendo", titulo: "Lo que tienes a medias", jp: "視聴中",
      texto: "Lo primero que ves al entrar. Pulsa +1 para sumar un episodio o un capítulo; en el móvil también puedes deslizar la carta a la derecha. Al llegar al último, se marca como visto." },
    { sel: ".hoy-que-es", titulo: "Anime o manga", jp: "種",
      texto: "Para ver solo uno de los dos en «Viendo» y en «Esta semana». Se queda como lo dejes." },
    { sel: "#hoy-cal", titulo: "Los episodios de la semana", jp: "放送",
      texto: "Qué sale cada día de lo que sigues. Si un episodio ya ha salido y no lo has visto, te avisa al entrar." },
    { sel: "#hoy-que", titulo: "¿Qué veo hoy?", jp: "何見る",
      texto: "Dile cuánto tiempo tienes y qué te apetece, y elige uno de tus pendientes." },
    { sel: "#hoy-misiones", titulo: "Misiones", jp: "任務",
      texto: "Tres por semana. Cada una da 2 tickets para el Gacha y se cobran solas." },
  ] },
  { jp: "蔵", nombre: "Archivo", ruta: "archivo", pasos: [
    { sel: ".filtros", titulo: "Tu archivo", jp: "蔵",
      texto: "Todo lo que registras, agrupado por el mes en que lo viste. Filtra por estado, tipo, año o género, o busca dentro. «Sagas» junta las temporadas en una sola carta." },
    { sel: "#coleccion .carta, #coleccion .fila", titulo: "La ficha", jp: "札",
      texto: "Toca una carta para abrir su ficha: estado, nota (arrastra la barra o escríbela), por qué episodio vas, cuándo lo viste y un comentario. Debajo tienes sus temporadas, dónde verlo, recomendarlo o meterlo en una lista." },
    { sel: "#coleccion .carta", titulo: "Mantener pulsado", jp: "移",
      texto: "Mantén pulsada una carta y se levanta: suéltala en una de las cajas para cambiarle el estado sin abrir la ficha." },
    { titulo: "Nada se pierde", jp: "戻",
      texto: "Cada cambio sale con un botón Deshacer, y KIROKU se abre también sin conexión: lo que cambies se guarda en el dispositivo y se envía al volver." },
  ] },
  { jp: "人", nombre: "Perfil", ruta: "perfil", pasos: [
    { sel: ".id-op", titulo: "Tu nivel", jp: "級",
      texto: "Subes viendo episodios, terminando títulos, puntuando y comentando. Cada nivel da 2 tickets para el Gacha." },
    { ruta: "perfil/editar-aspecto", sel: "#ajustes-aspecto", titulo: "Editar perfil: aspecto", jp: "装飾",
      texto: "Marcos, fondos, banners, la minifoto de un personaje y un título propio. Se desbloquean con cartas del Gacha: la primera brillante abre casi todo y cada carta despertada da su banner." },
    { ruta: "perfil/editar-privacidad", sel: "#privacidad", titulo: "Quién te ve", jp: "鍵",
      texto: "Deja tu archivo abierto a todos los operadores o elige quién puede entrar. En las otras pestañas decides quién puede recomendarte y si quieres un enlace público." },
    { sel: ".escaparate", titulo: "Tu escaparate", jp: "陳列",
      texto: "Lo que enseñas en tu perfil: favoritos, cartas, las que buscas, una reseña, una lista… Se elige y se ordena en Editar perfil." },
    { sel: ".paneles", titulo: "Tus estadísticas", jp: "統計",
      texto: "Cómo puntúas frente a AniList, tus géneros, tus estudios y tu actividad mes a mes." },
    { sel: ".p-logros", titulo: "Logros", jp: "実績",
      texto: "Se consiguen usando KIROKU, dan experiencia y no se pierden." },
  ] },
  { jp: "格", nombre: "Tier y Explorar", pasos: [
    { ruta: "tier", sel: ".tiers", titulo: "Tier list", jp: "格付け",
      texto: "Sale sola de tus notas. Fíltrala por año o por tipo, o junta cada saga en una portada." },
    { ruta: "temporada", sel: ".ex-esta", titulo: "Explorar", jp: "探索",
      texto: "Todo AniList con filtros, y con «Esta temporada» lo que se emite ahora (y lo de otras temporadas). Arriba, lo que continúa algo que ya viste y los pendientes que acaban de terminar." },
  ] },
  { jp: "運", nombre: "Gacha", ruta: "gacha", pasos: [
    { sel: "#altar", titulo: "Invocar", jp: "召喚",
      texto: "Cartas coleccionables de anime y manga, para descubrir títulos. Se invocan con tickets, que ganas subiendo de nivel, terminando títulos, con las misiones y completando sets." },
    { sel: ".btn.diaria", titulo: "El Recuerdo del día", jp: "記憶",
      texto: "Gratis, uno al día: la carta de algo que ya has terminado. Si no lo has usado, la pestaña del Gacha lleva una exclamación." },
    { sel: ".banners", titulo: "Los sets de la semana", jp: "組",
      texto: "Colecciones con un tema. Invocar en un set hace que salgan más las cartas que te faltan, y completarlo da tickets. Cambian cada lunes." },
    { sel: "[data-modo=album]", titulo: "El álbum", jp: "図鑑",
      texto: "Todas tus cartas. Si terminas un título del que tienes carta, despierta 覚醒: su banner es tuyo y 1 de cada 5 sale brillante ✦. Las repetidas dan fragmentos y se pueden regalar al recomendar o cambiar con otros." },
  ] },
  { jp: "友", nombre: "Los demás", ruta: "operadores", pasos: [
    { sel: ".ops-lista", titulo: "Gente", jp: "友",
      texto: "Los demás que usan KIROKU, con vuestra afinidad. Entra en uno para ver su archivo y comparar lo que habéis visto los dos." },
    { sel: "#btn-buzon", titulo: "Buzón", jp: "受",
      texto: "Las recomendaciones y los intercambios que te proponen. Tú recomiendas desde la ficha de cualquier título." },
    { sel: "#btn-menu", titulo: "Y lo demás, aquí", jp: "⋮",
      texto: "Copias de seguridad, tus listas, las novedades, las animaciones… y volver a ver este tutorial. Que lo disfrutes." },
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
