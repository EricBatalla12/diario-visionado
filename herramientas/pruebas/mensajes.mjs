// 1.0 (O): mensajes entre amigos. La pestaña Mensajes del Buzón (lista,
// conversación, escribir, leer lo nuevo con el sondeo, borrar, reportar), el
// número del buzón, «Escribir» en el perfil de un amigo (y no en el de quien no
// lo es), dejar de ser amigos, el aviso al llegar uno, el admin con un mensaje
// reportado, el aviso del admin y sin la migración. Las reglas de la base de
// datos, en pg_mensajes.sql; aquí, con la imitación.
import { ok, fin, abre, dbBase, espera, ERIC, KAI, MIO } from "./lib.mjs";
const S = process.env.S || "/tmp";
const hace = (min) => new Date(Date.now() - min * 60e3).toISOString();
const msj = (de, para, texto, min, leido = true) => ({ id: crypto.randomUUID(), de, para, texto, creado: hace(min), leido: leido ? hace(min - 1) : null });
const base = () => {
  const db = dbBase(20);
  db.amistades = [{ de: KAI, para: ERIC, creado: hace(9000), aceptada: hace(8000) }];
  db.mensajes = [
    msj(KAI, ERIC, "¿Empezaste Frieren?", 300), msj(ERIC, KAI, "Sí, voy por el 10", 290),
    msj(KAI, ERIC, "Mira esto: https://www.youtube.com/watch?v=abc123", 20, false), msj(KAI, ERIC, "Y dime qué te parece", 19, false),
  ];
  return db;
};
const texto = (p, sel) => p.evaluate((s) => document.querySelector(s)?.textContent ?? null, sel);
const avisos = (p) => p.evaluate(() => [...document.querySelectorAll(".aviso")].map((a) => a.textContent).join(" | "));

for (const [w, h, movil] of [[1300, 900, false], [390, 844, true]]) {
  const tt = await abre({ db: base(), w, h, movil }), { p } = tt;
  p.on("dialog", (d) => d.accept());
  await p.waitForSelector(".hoy");
  await p.waitForFunction(() => document.querySelector("#btn-buzon")?.getAttribute("href") === "#/buzon/mensajes", { timeout: 8000 }).catch(() => {});
  // 22-12 (Eric: «junta el mensaje y buzón»): un solo botón; su número cuenta también los mensajes y, con
  // alguno sin leer, abre Mensajes
  const cab = await p.evaluate(() => ({ msj: !!document.querySelector("#btn-msj"), href: document.querySelector("#btn-buzon").getAttribute("href"),
    buzon: document.querySelector("#btn-buzon .buzon-n").textContent, ancho: document.documentElement.scrollWidth }));
  ok(!cab.msj && cab.href === "#/buzon/mensajes" && +cab.buzon >= 2 && cab.ancho <= w, `${w}: el buzón cuenta los 2 sin leer y lleva a Mensajes`, JSON.stringify(cab));
  await p.screenshot({ path: `${S}/mensajes-cabecera-${w}.png`, clip: { x: 0, y: 0, width: w, height: 80 } });
  await p.evaluate(() => document.querySelector("#btn-buzon").click());
  await p.waitForFunction(() => location.hash.startsWith("#/buzon/mensajes") && document.querySelector("#btn-buzon.on") && document.querySelector('#vista .chips[role="tablist"] [data-pestana]'), { timeout: 8000 }).catch(() => {});
  const ab = await p.evaluate(() => ({ h: location.hash, on: !!document.querySelector("#btn-buzon.on"), primera: document.querySelector('#vista .chips[role="tablist"] [data-pestana]')?.dataset.pestana }));
  ok(ab.h.startsWith("#/buzon/mensajes") && ab.on && ab.primera === "mensajes", `${w}: tocarlo abre los mensajes, la primera pestaña del Buzón`, JSON.stringify(ab));
  await p.waitForSelector(".msj-conv", { timeout: 8000 });
  let v = await p.evaluate(() => ({ chip: document.querySelector('[data-pestana="mensajes"]')?.textContent, fila: document.querySelector(".msj-conv")?.textContent.replace(/\s+/g, " "),
    nuevo: document.querySelector(".msj-conv")?.classList.contains("nuevo"), aviso: document.querySelector(".msj-aviso")?.textContent, ancho: document.documentElement.scrollWidth }));
  ok(/Mensajes\s*2/.test(v.chip), `${w}: pestaña «Mensajes 2»`, v.chip);
  ok(/Kai/.test(v.fila) && /Y dime qué te parece/.test(v.fila) && /2/.test(v.fila) && v.nuevo, `${w}: la conversación con Kai, con lo último y 2 sin leer`, v.fila);
  ok(/no van cifrados/.test(v.aviso) && v.ancho <= w, `${w}: avisa de que no van cifrados; no desborda`, v.ancho);
  if (w === 1300) await p.screenshot({ path: `${S}/mensajes-lista-${w}.png` });

  // Abrir la conversación: se marcan leídos
  await p.evaluate(() => document.querySelector(".msj-conv").click());
  await p.waitForSelector(".msj-m", { timeout: 8000 });
  await espera(400);
  v = await p.evaluate(() => ({ n: document.querySelectorAll(".msj-m").length, mios: document.querySelectorAll(".msj-m.mio").length, hash: location.hash,
    enlace: document.querySelector(".msj-t a")?.outerHTML, chip: document.querySelector('[data-pestana="mensajes"] small')?.textContent,
    abajo: (() => { const h = document.querySelector(".msj-hilo"); return h.scrollHeight - h.scrollTop - h.clientHeight < 5; })(),
    form: document.querySelector(".msj-form")?.getBoundingClientRect().bottom, alto: innerHeight, ancho: document.documentElement.scrollWidth }));
  ok(v.n === 4 && v.mios === 1 && v.hash === "#/buzon/mensajes/kai", `${w}: la conversación: 4 mensajes (1 tuyo) y la dirección con @kai`, JSON.stringify(v));
  ok(/target="_blank"/.test(v.enlace) && /noopener/.test(v.enlace) && /youtube\.com\/watch\?v=abc123"/.test(v.enlace), `${w}: los enlaces se pueden pulsar (en otra pestaña)`, v.enlace);
  ok(v.abajo, `${w}: empieza abajo del todo`);
  ok(v.form <= v.alto && v.ancho <= w, `${w}: el campo de escribir se ve sin bajar y no desborda`, `${v.form} de ${v.alto}`);
  let db = await p.evaluate(() => window.__fakeDb());
  ok(db.mensajes.filter((m) => m.para === ERIC).every((m) => m.leido), `${w}: al abrirla, lo de Kai queda leído`);
  await p.waitForFunction(() => !document.querySelector('[data-pestana="mensajes"] small')?.textContent, { timeout: 4000 }).catch(() => {});
  ok(!(await texto(p, '[data-pestana="mensajes"] small')), `${w}: la pestaña ya no dice que hay sin leer`, await texto(p, '[data-pestana="mensajes"] small'));

  // Escribir (en el ordenador, con Intro; en el móvil, con el botón)
  await p.evaluate(() => document.querySelector(".msj-form textarea").focus());
  await p.keyboard.type("¡Qué pasada de tráiler!");
  if (movil) await p.evaluate(() => document.querySelector('.msj-form [type="submit"]').click());
  else await p.keyboard.press("Enter");
  await p.waitForFunction(() => document.querySelectorAll(".msj-m.mio").length === 2, { timeout: 5000 }).catch(() => {});
  db = await p.evaluate(() => window.__fakeDb());
  ok(db.mensajes.some((m) => m.de === ERIC && m.texto === "¡Qué pasada de tráiler!") && (await p.evaluate(() => document.querySelector(".msj-form textarea").value)) === "", `${w}: escribir: se manda y el campo se vacía`);
  if (!movil) {
    await p.keyboard.down("Shift"); await p.keyboard.press("Enter"); await p.keyboard.up("Shift");
    ok((await p.evaluate(() => document.querySelector(".msj-form textarea").value)) === "\n", `${w}: Mayús+Intro salta de línea sin mandar`);
    await p.evaluate(() => { document.querySelector(".msj-form textarea").value = ""; });
  }
  // Kai contesta (otro dispositivo): llega con el sondeo de la conversación (6 s), sin aviso
  await p.evaluate((KAI, ERIC) => { const d = window.__fakeDb(); d.mensajes.push({ id: crypto.randomUUID(), de: KAI, para: ERIC, texto: "Te lo dije 😎", creado: new Date().toISOString(), leido: null }); window.__fakeReset(d); }, KAI, ERIC);
  await p.waitForFunction(() => [...document.querySelectorAll(".msj-m.suyo")].some((m) => /Te lo dije/.test(m.textContent)), { timeout: 9000 }).catch(() => {});
  ok(await p.evaluate(() => [...document.querySelectorAll(".msj-m.suyo")].some((m) => /Te lo dije/.test(m.textContent))), `${w}: lo que contesta Kai llega solo, con la conversación abierta`);
  await p.evaluate(async () => (await import("/js/recos.js")).lee()); await espera(800);
  ok(!/te ha escrito/.test(await avisos(p)), `${w}: con su conversación abierta, no avisa`, await avisos(p));
  db = await p.evaluate(() => window.__fakeDb());
  ok(db.mensajes.find((m) => m.texto === "Te lo dije 😎")?.leido, `${w}: y queda leído`);
  ok(await p.evaluate(() => { const y = (s) => document.querySelector(s).getBoundingClientRect(); return y(".msj-form").top >= y(".msj-hilo").bottom - 1; }), "se escribe debajo de la conversación (25-12)");
  await p.screenshot({ path: `${S}/mensajes-chat-${w}.png` });

  // Borrar uno tuyo y reportar uno suyo
  const n0 = await p.evaluate(() => document.querySelectorAll(".msj-m").length);
  await p.evaluate(() => [...document.querySelectorAll(".msj-m.mio")].at(-1).querySelector("[data-borra]").click());
  await p.waitForFunction((n) => document.querySelectorAll(".msj-m").length === n - 1, { timeout: 5000 }, n0).catch(() => {});
  db = await p.evaluate(() => window.__fakeDb());
  ok(!db.mensajes.some((m) => m.texto === "¡Qué pasada de tráiler!"), `${w}: borrar uno tuyo (para los dos)`);
  ok(await p.evaluate(() => !document.querySelector(".msj-m.suyo [data-borra]") && !document.querySelector(".msj-m.mio [data-reporta]")), `${w}: no se borra lo del otro ni se reporta lo tuyo`);
  await p.evaluate(() => document.querySelector(".msj-m.suyo [data-reporta]").click());
  await espera(600);
  db = await p.evaluate(() => window.__fakeDb());
  ok(db.reportes_msj?.length === 1 && db.reportes_msj[0].autor === KAI && /Reportado/.test(await avisos(p)), `${w}: reportar uno de Kai`, JSON.stringify(db.reportes_msj));

  // Volver a la lista
  await p.evaluate(() => document.querySelector("[data-atras]").click());
  await p.waitForSelector(".msj-conv", { timeout: 4000 });
  ok((await p.evaluate(() => location.hash)) === "#/buzon/mensajes" && /Kai/.test(await texto(p, ".msj-conv")), `${w}: ‹ vuelve a las conversaciones`);

  // En otra vista, llega uno nuevo: aviso con «Leer»
  await p.evaluate(() => { location.hash = "#/archivo"; }); await espera(500);
  await p.evaluate((KAI, ERIC) => { const d = window.__fakeDb(); d.mensajes.push({ id: crypto.randomUUID(), de: KAI, para: ERIC, texto: "¿Sigues ahí?", creado: new Date().toISOString(), leido: null }); window.__fakeReset(d); }, KAI, ERIC);
  await p.evaluate(async () => (await import("/js/recos.js")).lee());
  await p.waitForFunction(() => /Kai te ha escrito/.test([...document.querySelectorAll(".aviso")].map((a) => a.textContent).join()), { timeout: 5000 }).catch(() => {});
  ok(/Kai te ha escrito/.test(await avisos(p)), `${w}: fuera del buzón, «Kai te ha escrito»`, await avisos(p));
  await p.evaluate(() => [...document.querySelectorAll(".aviso button")].find((b) => /Leer/.test(b.textContent))?.click());
  await p.waitForFunction(() => [...document.querySelectorAll(".msj-m")].some((m) => /Sigues ahí/.test(m.textContent)), { timeout: 6000 }).catch(() => {});
  ok(await p.evaluate(() => [...document.querySelectorAll(".msj-m")].some((m) => /Sigues ahí/.test(m.textContent))), `${w}: «Leer» abre la conversación`, await p.evaluate(() => location.hash));
  ok(!tt.errores.length, `${w}: sin errores`, tt.errores.join("|"));
  await tt.cierra();
}

// «Escribir» en el perfil de un amigo, y no en el de quien no lo es
{
  const db = base(); db.mensajes = [];
  const tt = await abre({ db }), { p } = tt;
  await p.waitForSelector(".hoy");
  await p.evaluate(() => { location.hash = "#/@kai"; });
  await p.waitForSelector("[data-escribe]", { timeout: 8000 }).catch(() => {});
  ok(await p.evaluate(() => Boolean(document.querySelector("[data-escribe]"))), "en el perfil de Kai (amigo), «Escribir»");
  await p.evaluate(() => document.querySelector("[data-escribe]").click());
  await p.waitForSelector(".msj-vacio", { timeout: 6000 }).catch(() => {});
  ok(/Aún no os habéis escrito/.test(await texto(p, ".msj-hilo")) && (await p.evaluate(() => location.hash)) === "#/buzon/mensajes/kai", "abre una conversación vacía con él");
  await p.evaluate(() => { location.hash = "#/@mio"; });
  await p.waitForSelector(".id-acc", { timeout: 8000 }); await espera(800);
  ok(await p.evaluate(() => !document.querySelector("[data-escribe]")), "en el de Mio (no es amiga), no");
  // En la lista de amigos del buzón también
  await p.evaluate(() => { location.hash = "#/buzon/amigos"; });
  await p.waitForSelector(".am-fila", { timeout: 6000 });
  ok(await p.evaluate(() => Boolean(document.querySelector(".am-fila [data-escribe]"))), "y en Buzón → Amigos, «Escribir»");
  // Sin conversaciones: la lista ofrece escribir a los amigos
  await p.evaluate(() => document.querySelector('[data-pestana="mensajes"]').click());
  await p.waitForSelector(".msj-amigos .chip", { timeout: 4000 }).catch(() => {});
  ok(/Aún no le has escrito a nadie/.test(await texto(p, "#buzon-lista")) && /Kai/.test(await texto(p, ".msj-amigos")), "sin conversaciones: «Escribir a… Kai»");
  ok(!tt.errores.length, "sin errores", tt.errores.join("|"));
  await tt.cierra();
}

// Si dejáis de ser amigos: se lee, no se escribe; y sin amigos, lo explica
{
  const db = base(); db.amistades = [];
  const tt = await abre({ db }), { p } = tt;
  await p.waitForSelector(".hoy");
  await p.evaluate(() => { location.hash = "#/buzon/mensajes/kai"; });
  await p.waitForSelector(".msj-m", { timeout: 8000 }).catch(() => {});
  const v = await p.evaluate(() => ({ n: document.querySelectorAll(".msj-m").length, form: document.querySelector(".msj-form")?.hidden, motivo: document.querySelector(".msj-motivo")?.textContent }));
  ok(v.n === 4 && v.form === true && /Ya no sois amigos/.test(v.motivo), "ya no amigos: se lee lo de antes, sin poder escribir", JSON.stringify(v));
  await tt.cierra();
  const db2 = base(); db2.amistades = []; db2.mensajes = [];
  const t2 = await abre({ db: db2 }); await t2.p.waitForSelector(".hoy");
  await t2.p.evaluate(() => { location.hash = "#/buzon/mensajes"; }); await t2.p.waitForSelector("#buzon-lista .vacio", { timeout: 6000 }).catch(() => {});
  ok(/solo entre amigos/i.test(await texto(t2.p, "#buzon-lista")) && await t2.p.evaluate(() => !!document.querySelector('#buzon-lista a[href="#/operadores"]')), "sin amigos ni conversaciones: «Solo entre amigos» y el botón a Gente");
  await t2.cierra();
}

// El admin: un mensaje reportado (y nada más de la conversación)
{
  const db = base(); db.admins = [{ usuario: ERIC }];
  const malo = msj(MIO, KAI, "Eres lo peor", 30);
  db.mensajes.push(malo);
  db.reportes_msj = [{ id: crypto.randomUUID(), mensaje: malo.id, autor: MIO, reporta: KAI, texto: malo.texto, creado: hace(10) }];
  const tt = await abre({ db }), { p } = tt;
  p.on("dialog", (d) => d.accept(d.type() === "prompt" ? d.defaultValue() : undefined));
  await p.waitForSelector(".hoy");
  await p.evaluate(() => { location.hash = "#/admin"; });
  await p.waitForSelector("[data-msj]", { timeout: 8000 }).catch(() => {});
  const v = await p.evaluate(() => ({ t: document.querySelector("[data-msj]")?.textContent.replace(/\s+/g, " "), chip: document.querySelector('[data-adm-p="reportes"]')?.textContent }));
  ok(/Mensajes reportados/.test(await texto(p, "#adm")) && /Eres lo peor/.test(v.t) && /@mio/.test(v.t) && /@kai/.test(v.t) && /no la conversación/.test(v.t), "el admin ve el mensaje reportado, de quién y quién lo reporta", v.t);
  await p.evaluate(() => document.querySelector('[data-acc-m="avisa"]').click());
  await p.waitForFunction(() => !document.querySelector("[data-msj]"), { timeout: 5000 }).catch(() => {});
  const d = await p.evaluate(() => window.__fakeDb());
  ok(!d.mensajes.some((m) => m.id === "x" || m.texto === "Eres lo peor") && !d.reportes_msj.length && d.avisos.some((a) => a.para === "33333333-3333-4333-8333-333333333333" && a.tipo === "mensaje"), "«Borrar y avisar»: se borra, se cierra y a Mio le llega el aviso");
  await tt.cierra();
  // El aviso, como lo ve Mio al entrar
  const d2 = base(); d2.avisos = [{ id: crypto.randomUUID(), para: MIO, tipo: "mensaje", texto: "Sin insultos", titulo: "", hasta: null, creado: hace(1) }];
  const t2 = await abre({ db: d2, ses: MIO });
  await t2.p.waitForSelector(".avisos-admin", { timeout: 8000 }).catch(() => {});
  ok(/Se ha borrado un mensaje que mandaste/.test(await texto(t2.p, ".avisos-admin")) && /Sin insultos/.test(await texto(t2.p, ".avisos-admin")), "Mio ve el aviso del admin por el mensaje", await texto(t2.p, ".avisos-admin"));
  await t2.cierra();
}

// Sin la migración: ni pestaña ni «Escribir», y sin errores
{
  const tt = await abre({ db: base(), ls: { "fake-sinmensajes": "1" } }), { p } = tt;
  await p.waitForSelector(".hoy");
  await p.evaluate(() => { location.hash = "#/buzon/amigos"; }); await p.waitForSelector(".am-fila", { timeout: 8000 }); await espera(1200);
  ok(await p.evaluate(() => !document.querySelector('[data-pestana="mensajes"]') && !document.querySelector("[data-escribe]")), "sin la migración: ni «Mensajes» ni «Escribir»");
  await p.evaluate(() => { location.hash = "#/@kai"; }); await p.waitForSelector(".id-acc", { timeout: 8000 }); await espera(600);
  ok(await p.evaluate(() => !document.querySelector("[data-escribe]")), "ni en el perfil");
  await p.evaluate(() => { location.hash = "#/buzon/mensajes"; }); await espera(1500);
  ok(await p.evaluate(() => document.querySelector('[data-pestana="recibidas"]')?.classList.contains("on")), "#/buzon/mensajes sin la migración: Recibidas");
  ok(!tt.errores.length, "sin errores", tt.errores.join("|"));
  await tt.cierra();
}
fin();
