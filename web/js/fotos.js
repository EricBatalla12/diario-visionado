// Fotos de eventos (0.9.3, punto 29): antes de subir una foto se reduce en el
// navegador. Así pesa poco (el cajón admite 600 KB por foto) y, al volver a
// dibujarla, se pierden los datos EXIF: ni GPS ni modelo de móvil viajan.
// WebP si el navegador sabe hacerlo; si no (algunos Safari), JPEG.
const LADO = 1600, PESO = 580 * 1024;

async function abreImagen(archivo) {
  // createImageBitmap ya gira la foto según su EXIF
  if ("createImageBitmap" in window) {
    try { return await createImageBitmap(archivo, { imageOrientation: "from-image" }); } catch { /* abajo, con <img> */ }
  }
  const url = URL.createObjectURL(archivo);
  try {
    const im = new Image();
    im.src = url;
    await im.decode();
    return im;
  } finally { URL.revokeObjectURL(url); }
}
const aBlob = (c, tipo, q) => new Promise((ok) => c.toBlob(ok, tipo, q));

export async function reduce(archivo) {
  if (!archivo || !/^image\//.test(archivo.type)) throw new Error("Eso no es una imagen.");
  if (archivo.size > 40 * 1024 * 1024) throw new Error("La imagen pesa más de 40 MB.");
  let im;
  try { im = await abreImagen(archivo); } catch { throw new Error("No se pudo leer la imagen (¿formato HEIC? Prueba a exportarla como JPEG)."); }
  const w0 = im.width || im.naturalWidth, h0 = im.height || im.naturalHeight;
  if (!w0 || !h0) throw new Error("No se pudo leer la imagen.");
  let k = Math.min(1, LADO / Math.max(w0, h0));
  for (let intento = 0; intento < 6; intento++) {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w0 * k)); c.height = Math.max(1, Math.round(h0 * k));
    const x = c.getContext("2d");
    x.fillStyle = "#000"; x.fillRect(0, 0, c.width, c.height);   // las transparencias, sobre negro (JPEG no tiene)
    x.drawImage(im, 0, 0, c.width, c.height);
    for (const q of [0.82, 0.7]) {
      let b = await aBlob(c, "image/webp", q);
      if (!b || b.type !== "image/webp") b = await aBlob(c, "image/jpeg", q + 0.03);
      if (b && b.size <= PESO) { im.close?.(); return { blob: b, ext: b.type === "image/webp" ? "webp" : "jpg", ancho: c.width, alto: c.height }; }
    }
    k *= 0.8;
  }
  im.close?.();
  throw new Error("No se pudo dejar la foto por debajo de 600 KB.");
}
