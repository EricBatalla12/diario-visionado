// Rellenar el pozo del Gacha (1.0.3): desde el 24-12 la carta la sortea la base de
// datos, y para eso necesita tener allí los títulos que pueden salir (unos 6.000) y
// los sets. Los lee de AniList el navegador del admin y los guarda él: así no hace
// falta ninguna clave ni nada encendido. Va solo, de fondo, al entrar el admin:
//   · el pozo entero, una vez al mes (~35 peticiones, dos o tres minutos)
//   · los sets, cada semana, y los que falten (al cambiar de temporada, el suyo)
//   · lo que alguien haya terminado y no esté (para su Recuerdo del día)
// Si se corta, sigue por donde iba la próxima vez. Se ve en Admin → Uso.
import { gql } from "./anilist.js";
import * as G from "./gacha.js";
import { pozoEstado, pozoGuarda } from "./nube.js";

const MES = 30 * 864e5, SEMANA = 7 * 864e5, CLAVE = "kiroku:pozo", POR_VEZ = 4;
export let marcha = null;   // { que, n } mientras rellena
const di = (x) => { marcha = x; dispatchEvent(new CustomEvent("kiroku:pozo")); };
const pide = (q) => gql(q, {}, { fondo: true });
// La base no admite fichas de más de 3 KB: una rara no puede tumbar la tanda entera
const cabe = (m) => new Blob([JSON.stringify(m)]).size < 2700;
const fichas = (l) => l.filter((m) => m?.id).map(G.aCarta).filter(cabe);

const lee = () => { try { const v = JSON.parse(localStorage.getItem(CLAVE)); return v && Date.now() - v.desde < 2 * 864e5 ? v : null; } catch { return null; } };
const apunta = (v) => { try { v ? localStorage.setItem(CLAVE, JSON.stringify(v)) : localStorage.removeItem(CLAVE); } catch {} };

async function llenaPozo() {
  const v = lee() || { desde: Date.now(), n: 0, hechas: {} };
  for (const pozo of Object.keys(G.POZOS)) for (const r of G.RAREZAS) {
    const k = `${pozo}:${r.id}`;
    let pag = v.hechas[k] ?? 1;   // la siguiente página; 0 = acabada
    while (pag) {
      const d = await pide(`query { ${Array.from({ length: POR_VEZ }, (_, i) => G.consultaPozo(pozo, r.id, pag + i, `p${i}`)).join("\n")} }`);
      const ps = Array.from({ length: POR_VEZ }, (_, i) => d[`p${i}`]), l = fichas(ps.flatMap((p) => p.media));
      if (l.length) await pozoGuarda(pozo, l, { general: true });
      v.n += l.length;
      pag = ps.every((p) => p.pageInfo.hasNextPage) ? pag + POR_VEZ : 0;
      v.hechas[k] = pag; apunta(v);
      di({ que: "Rellenando las cartas", n: v.n });
    }
  }
  await pozoGuarda("anime", [], { fin: true });
  apunta(null);
}

async function llenaSets(cuales) {
  for (let i = 0; i < cuales.length; i += POR_VEZ) {
    di({ que: "Guardando los sets", n: i });
    const lote = cuales.slice(i, i + POR_VEZ), d = await pide(`query { ${lote.map((s, k) => G.consultaSet(s, "s" + k)).join("\n")} }`);
    for (const [k, s] of lote.entries()) {
      const l = fichas(G.listaSet(s, d["s" + k]));
      // Al empezar una temporada puede haber muy pocos estrenados: ya habrá más
      if (l.length >= 10) await pozoGuarda(G.SETS.anime.includes(s) ? "anime" : "manga", l, { set: s.id });
    }
  }
}

async function llenaFaltan(ids) {
  for (let i = 0; i < ids.length; i += 50) {
    const d = await pide(`query { Page(perPage: 50) { media(id_in: [${ids.slice(i, i + 50).map(Number).join(",")}], isAdult: false) { ${G.CAMPOS_CARTA} } } }`);
    for (const [pozo, tipo] of [["anime", "ANIME"], ["manga", "MANGA"]]) {
      const l = fichas(d.Page.media.filter((m) => m.type === tipo));
      if (l.length) await pozoGuarda(pozo, l);
    }
  }
}

const todos = [...G.SETS.anime, ...G.SETS.manga];
// `ya`: aunque no toque (el botón de Admin). Devuelve true si ha hecho algo.
export async function revisa({ ya = false } = {}) {
  if (marcha) return false;
  // Una pestaña cada vez
  const conCerrojo = navigator.locks ? (f) => navigator.locks.request("kiroku-pozo", { ifAvailable: true }, (c) => c ? f() : false) : (f) => f();
  return conCerrojo(async () => {
    const e = await pozoEstado();
    if (!e) return false;   // sin la migración
    const viejo = (t, dura) => ya || !t || Date.now() - Date.parse(t) > dura;
    const sets = todos.filter((s) => viejo(e.sets[s.id], SEMANA)), pozo = viejo(e.completo, MES);
    if (!sets.length && !pozo && !e.faltan.length) return false;
    try {
      if (pozo) await llenaPozo();
      if (sets.length) await llenaSets(sets);
      if (e.faltan.length) { di({ que: "Lo que falta", n: e.faltan.length }); await llenaFaltan(e.faltan); }
      return true;
    } finally { di(null); }
  });
}
