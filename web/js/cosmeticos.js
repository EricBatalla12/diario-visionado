// Cosméticos del perfil: lo que se puede llevar y la clase CSS que lo pinta.
// Marcos y fondos, con la primera carta brillante del Gacha; título propio, con
// cinco (no se gastan). El banner de un título, con su carta despertada, y la
// minifoto de un personaje, con su carta brillante. Lo que manda
// es la base de datos (kiroku_cosmeticos): aquí solo se pinta, y un marco o un
// fondo que no esté en estas listas no pinta nada.
export const PIDE = { marco: 1, fondo: 1, emblema: 1, titulo: 5 };
export const MARCOS = [
  { id: "neon", nombre: "Neón", jp: "灯" }, { id: "aurora", nombre: "Aurora", jp: "極光" }, { id: "sakura", nombre: "Sakura", jp: "桜" },
  { id: "abismo", nombre: "Abismo", jp: "深淵" }, { id: "oro", nombre: "Oro", jp: "金" }, { id: "prisma", nombre: "Prisma", jp: "虹" },
];
export const FONDOS = [
  { id: "horizonte", nombre: "Horizonte", jp: "地平" }, { id: "noche", nombre: "Noche estrellada", jp: "星夜" }, { id: "petalos", nombre: "Pétalos", jp: "花" },
  { id: "trama", nombre: "Trama de manga", jp: "網" }, { id: "boreal", nombre: "Boreal", jp: "北光" }, { id: "sol", nombre: "Sol naciente", jp: "旭" },
];
const hay = (l, id) => l.some((x) => x.id === id);
export const claseMarco = (p) => p?.marco && hay(MARCOS, p.marco) ? `marco marco-${p.marco}` : "";
// El fondo «banner» es el de un título de AniList. La dirección la pudo
// escribir otro: solo vale la de un banner de AniList (la base de datos
// también lo exige).
const BANNER = /^https:\/\/s\d+\.anilist\.co\/file\/anilistcdn\/media\/(anime|manga)\/banner\/[\w.-]+$/;
export const bannerFiable = (u) => typeof u === "string" && u.length <= 200 && BANNER.test(u) ? u : null;
const bannerDe = (p) => p?.fondo === "banner" ? bannerFiable(p.banner) : null;
export const claseFondo = (p) => bannerDe(p) ? "fondo fondo-banner" : p?.fondo && hay(FONDOS, p.fondo) ? `fondo fondo-${p.fondo}` : "";
export const estiloFondo = (p) => bannerDe(p) ? `style="--banner:url('${bannerDe(p)}')"` : "";
export const tituloPropio = (p) => typeof p?.titulo === "string" ? p.titulo.slice(0, 28) : "";
// Minifoto: un personaje de AniList, junto al avatar. La dirección la pudo
// escribir otro: solo vale la de un personaje de AniList.
const PERSONAJE = /^https:\/\/s\d+\.anilist\.co\/file\/anilistcdn\/character\/(large|medium)\/[\w.-]+$/;
export const emblemaFiable = (u) => typeof u === "string" && u.length <= 200 && PERSONAJE.test(u) ? u : null;
export const emblema = (p) => emblemaFiable(p?.emblema) ? `<img class="emblema" src="${emblemaFiable(p.emblema)}" alt="" loading="lazy" decoding="async">` : "";
