// Copia local de tu archivo (IndexedDB), para abrir KIROKU sin conexión. Tiene
// dos partes: el archivo entero, que se rehace con calma, y los cambios que
// aún no han llegado a la base de datos, que se apuntan enseguida: así tampoco
// se pierden si cierras la pestaña antes de que se envíen.
const ULTIMO = "kiroku:ultimo";
let bd = null;
const abre = () => bd ||= new Promise((ok, ko) => {
  const r = indexedDB.open("kiroku", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("copia");
  r.onsuccess = () => ok(r.result);
  r.onerror = () => ko(r.error);
}).catch((err) => { bd = null; throw err; });

const haz = async (modo, fn) => {
  const d = await abre();
  return new Promise((ok, ko) => {
    const t = d.transaction("copia", modo), r = fn(t.objectStore("copia"));
    t.oncomplete = () => ok(r?.result);
    t.onerror = t.onabort = () => ko(t.error);
  });
};

export const ultimo = () => { try { return localStorage.getItem(ULTIMO); } catch { return null; } };
export const ponUltimo = (id) => { try { localStorage.setItem(ULTIMO, id); } catch {} };

// Nada de esto es imprescindible: si el navegador no deja (modo privado, sin
// espacio), la web sigue como si no existiera
export const guardaArchivo = (id, v) => haz("readwrite", (s) => s.put(v, "archivo:" + id)).catch(() => {});
export const guardaCola = (id, v) => haz("readwrite", (s) => v.length ? s.put(v, "cola:" + id) : s.delete("cola:" + id)).catch(() => {});
export const leeArchivo = (id) => haz("readonly", (s) => s.get("archivo:" + id)).catch(() => null);
export const leeCola = (id) => haz("readonly", (s) => s.get("cola:" + id)).then((v) => v || []).catch(() => []);
export async function borra(id) {
  try { localStorage.removeItem(ULTIMO); } catch {}
  await haz("readwrite", (s) => { s.delete("archivo:" + id); return s.delete("cola:" + id); }).catch(() => {});
}
