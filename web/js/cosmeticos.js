// Cosméticos del perfil: lo que se puede llevar y la clase CSS que lo pinta.
// Marcos y fondos, con la primera carta brillante del Gacha; título propio, con
// cinco (no se gastan). El banner de un título, con su carta despertada, y la
// minifoto de un personaje, con su carta brillante. Lo que manda
// es la base de datos (kiroku_cosmeticos): aquí solo se pinta, y un marco o un
// fondo que no esté en estas listas no pinta nada.
export const PIDE = { marco: 1, fondo: 1, emblema: 1, foto: 1, titulo: 5 };
export const MARCOS = [
  { id: "neon", nombre: "Neón", jp: "灯" }, { id: "aurora", nombre: "Aurora", jp: "極光" }, { id: "sakura", nombre: "Sakura", jp: "桜" },
  { id: "abismo", nombre: "Abismo", jp: "深淵" }, { id: "oro", nombre: "Oro", jp: "金" }, { id: "prisma", nombre: "Prisma", jp: "虹" },
  // 0.9.9 (Eric, 12-12: «nuevos marcos, uno oscuro mínimo»). La base de datos
  // acepta cualquier nombre de 2 a 16 letras: no hace falta migración
  { id: "sombra", nombre: "Sombra", jp: "影" }, { id: "tinta", nombre: "Tinta", jp: "墨" },
  { id: "carmesi", nombre: "Carmesí", jp: "紅" }, { id: "jade", nombre: "Jade", jp: "翡翠" },
  // 0.9.10, Navidad: no pide brillante sino completar el set Invierno del Gacha
  // (kiroku_cosmeticos). Se queda para siempre, también después del evento.
  { id: "nieve", nombre: "Nieve", jp: "雪", set: "invierno" },
];
// Los fondos de perfil se quitaron en la 0.9.2 (Eric, 3-12): solo queda el banner
const hay = (l, id) => l.some((x) => x.id === id);
export const claseMarco = (p) => p?.marco && hay(MARCOS, p.marco) ? `marco marco-${p.marco}` : "";
// El fondo «banner» es el de un título de AniList. La dirección la pudo
// escribir otro: solo vale la de un banner de AniList (la base de datos
// también lo exige).
const BANNER = /^https:\/\/s\d+\.anilist\.co\/file\/anilistcdn\/media\/(anime|manga)\/banner\/[\w.-]+$/;
export const bannerFiable = (u) => typeof u === "string" && u.length <= 200 && BANNER.test(u) ? u : null;
const bannerDe = (p) => p?.fondo === "banner" ? bannerFiable(p.banner) : null;
export const claseFondo = (p) => bannerDe(p) ? "fondo fondo-banner" : "";
export const estiloFondo = (p) => bannerDe(p) ? `style="--banner:url('${bannerDe(p)}')"` : "";
export const tituloPropio = (p) => typeof p?.titulo === "string" ? p.titulo.slice(0, 28) : "";
// Minifoto: un personaje de AniList, junto al avatar. La dirección la pudo
// escribir otro: solo vale la de un personaje de AniList.
const PERSONAJE = /^https:\/\/s\d+\.anilist\.co\/file\/anilistcdn\/character\/(large|medium)\/[\w.-]+$/;
// 25-12 (Eric: «el japonés solo decora»): las insignias llevan su nombre escrito en el
// perfil; donde no cabe (Gente y la cabecera) va solo el dibujo, y en Gente tocarlo
// dice cuál es (operadores.js)
const chapa = (id, jp, nombre, que) => `<span class="insignia insignia-${id}" title="${nombre}: ${que}" role="img" aria-label="${nombre}"><i aria-hidden="true">${jp}</i><b>${nombre}</b></span>`;
// Insignia de quien tiene una carta Eclipse (0.9.2): junto al nombre
export const insignia = (si) => si ? chapa("ecl", "蝕", "Eclipse", "tiene una carta Eclipse (1 de cada 1000)") : "";
// Insignia «Navidad 2026» (0.9.10): 10 casillas del adviento abiertas
// 1.0 (AC): los años en KIROKU, por la fecha de alta (el aniversario, en aniversario.js)
// Años cumplidos el día `hoy` con la fecha de alta `creado`
export function aniosDe(creado, hoy = new Date()) {
  const a = new Date(creado);
  if (!Number.isFinite(a.getTime())) return 0;
  let n = hoy.getFullYear() - a.getFullYear();
  if (hoy.getMonth() < a.getMonth() || (hoy.getMonth() === a.getMonth() && hoy.getDate() < a.getDate())) n--;
  return Math.max(0, n);
}
export const insigniaAnios = (n) => n >= 1 ? `<span class="insignia-an" title="${n} ${n === 1 ? "año" : "años"} en KIROKU" role="img" aria-label="${n} ${n === 1 ? "año" : "años"} en KIROKU">${n} ${n === 1 ? "año" : "años"}</span>` : "";

// 1.0 (Z): «Fundador», para quien tenía cuenta en la beta (creada hasta el día que
// salió la 1.0, el 21-12-2026, hora de Madrid). Sale de perfiles.creado, que nadie
// puede cambiar: no hace falta guardarla aparte.
export const CORTE_BETA = Date.parse("2026-12-22T00:00:00+01:00");
export const esFundador = (creado) => { const t = Date.parse(creado || ""); return Number.isFinite(t) && t < CORTE_BETA; };
export const insigniaFundador = (si) => si ? chapa("fu", "創", "Fundador", "tenía cuenta en la beta de KIROKU") : "";

export const insigniaNavidad = (si) => si ? chapa("nav", "冬", "Navidad 2026", "abrió 10 casillas del adviento") : "";
export const emblemaFiable = (u) => typeof u === "string" && u.length <= 200 && PERSONAJE.test(u) ? u : null;
export const emblema = (p) => emblemaFiable(p?.emblema) && (p?.avatar_url ?? p?.avatar) !== p?.emblema ? `<img class="emblema" src="${emblemaFiable(p.emblema)}" alt="" loading="lazy" decoding="async">` : "";
