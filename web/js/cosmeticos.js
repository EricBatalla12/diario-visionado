// Cosméticos del perfil: lo que se puede llevar y la clase CSS que lo pinta.
// Se desbloquean con cartas brillantes del Gacha (no se gastan). Lo que manda
// es la base de datos (kiroku_cosmeticos): aquí solo se pinta, y un marco o un
// fondo que no esté en estas listas no pinta nada.
export const PIDE = { marco: 1, fondo: 3, titulo: 5 };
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
export const claseFondo = (p) => p?.fondo && hay(FONDOS, p.fondo) ? `fondo fondo-${p.fondo}` : "";
export const tituloPropio = (p) => typeof p?.titulo === "string" ? p.titulo.slice(0, 28) : "";
