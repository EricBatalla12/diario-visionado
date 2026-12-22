// «¿La siguiente?» (22-12, Eric): al terminar un título con una continuación
// que aún no tienes, el aviso la ofrece con «＋ Pendiente». Antes había que ir
// a su saga o a Explorar a buscarla.
//
// Se mira cada vez que se recalculan las estadísticas (app.js): lo que ahora
// está terminado y en la vuelta anterior no lo estaba. La primera vuelta solo
// toma nota (al arrancar no se avisa de lo de siempre). Un aviso como mucho
// por vuelta, y cada título una sola vez por sesión.
import { aviso, tituloApi, tipoDe } from "./ui.js";
import { propias, porMedia, anade, aplicaFichas, esPropio } from "./almacen.js";
import { sagas, papeles, refrescar } from "./anilist.js";

const HECHO = new Set(["visto", "revisto"]);
// Lo que se puede empezar ya o pronto (lo cancelado no)
const SIRVE = new Set(["FINISHED", "RELEASING", "NOT_YET_RELEASED", "HIATUS"]);
let antes = null;
const avisados = new Set();

export function revisa() {
  if (!esPropio()) return;
  const ahora = new Set(propias().filter((e) => e.mediaId && HECHO.has(e.estado)).map((e) => e.mediaId));
  if (!antes) { antes = ahora; return; }
  const nuevos = [...ahora].filter((id) => !antes.has(id) && !avisados.has(id));
  antes = ahora;
  // Importar o un lote grande no es «acabo de terminar algo»
  if (!nuevos.length || nuevos.length > 3) return;
  const id = nuevos.at(-1);
  avisados.add(id);
  busca(id).catch(() => {});
}

// La siguiente que cuenta (canon: ni especiales ni versiones alternativas) y
// que no está en tu archivo
export async function siguienteDe(id) {
  const x = (await sagas([id])).get(id);
  if (!x?.cadena?.length) return null;
  const i = x.cadena.findIndex((n) => n.id === id);
  if (i < 0) return null;
  const pp = papeles(x.cadena);
  return x.cadena.slice(i + 1).find((n) => pp.get(n.id)?.p === "c" && n.format !== "MUSIC" && SIRVE.has(n.status) && !porMedia(n.id)) || null;
}

async function busca(id) {
  const n = await siguienteDe(id);
  if (!n || porMedia(n.id)) return;
  aviso(`Sigue con «${tituloApi(n)}»`, {
    cabecera: "¿La siguiente?", img: n.coverImage?.medium || n.coverImage?.large || null, accion: "＋ Pendiente", dura: 9000,
    alPulsar: () => {
      if (porMedia(n.id)) return;
      const e = anade({ mediaId: n.id, media: n, titulo: tituloApi(n), tipo: tipoDe(n), estado: "pendiente" });
      // El nodo de la saga es una ficha corta: se completa por detrás
      refrescar([n.id]).then((l) => aplicaFichas(l, { marca: false })).catch(() => {});
      aviso(`«${e.titulo}» a pendientes.`);
    },
  });
}
