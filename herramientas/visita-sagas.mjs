// Las sagas de los títulos de la visita (fase 5): se piden una vez a AniList y se
// guardan en dos sitios: visita-sagas.json, que visita.py --datos mete en datos.json (la
// posición de cada título), y web/visita/sagas.json (las cadenas enteras, que es lo que
// mira «Siguientes temporadas»). Sin esto, cada visitante las pedía al entrar: unas 20
// consultas, y minutos si AniList limita.
//
//     node herramientas/visita-sagas.mjs && python3 herramientas/visita.py --datos
//
// Hace falta repetirlo si cambian los títulos de ejemplo, y de vez en cuando: lo «por estrenar» envejece.
import { readFileSync, writeFileSync } from "node:fs";
const guardado = new Map();
globalThis.localStorage = { getItem: (k) => guardado.get(k) ?? null, setItem: (k, v) => guardado.set(k, String(v)), removeItem: (k) => guardado.delete(k), key: (i) => [...guardado.keys()][i] ?? null, get length() { return guardado.size; } };
globalThis.addEventListener ??= () => {};
globalThis.document ??= { addEventListener() {}, visibilityState: "visible" };
const { sagas, marcaSaga } = await import("../web/js/anilist.js");
const d = JSON.parse(readFileSync(new URL("../web/visita/datos.json", import.meta.url)));
const ids = [...new Set(d.entradas.map((e) => e.media_id).filter(Boolean))];
const s = await sagas(ids), out = {};
for (const id of ids) { if (!s.has(id)) throw new Error(`AniList no ha dado la saga de ${id}: repítelo en un minuto`); out[id] = marcaSaga(s.get(id)); }
writeFileSync(new URL("./visita-sagas.json", import.meta.url), JSON.stringify(out, null, 0).replace(/,"(\d+)":/g, ',\n"$1":') + "\n");
// Las cadenas, sin el próximo episodio: caducaría y volverían a pedirse
const nodos = new Map([...s.values()].flatMap((x) => x.cadena).map((n) => [n.id, { ...n, nextAiringEpisode: null }]));
writeFileSync(new URL("../web/visita/sagas.json", import.meta.url), "[" + [...nodos.values()].map((n) => JSON.stringify(n)).join(",\n") + "]\n");
console.log(`${nodos.size} en las cadenas`);
console.log(`${ids.length} títulos, ${Object.values(out).filter(Boolean).length} con saga`);
process.exit();
