// El menú ⋮ por encima de todo (21-12: con la nieve de Navidad, la barra de pestañas y
// el pie lo tapaban en el ordenador) y, con la ventana baja, que se pueda bajar.
import { ok, fin, abre, espera } from "./lib.mjs";
for (const fecha of ["2026-12-22T12:00:00+01:00", "2027-02-10T12:00:00+01:00"]) {
  for (const [w, h, movil] of [[1300, 653, false], [1100, 560, false], [390, 700, true]]) {
    const tt = await abre({ w, h, movil, fecha }), { p } = tt, q = `${fecha.slice(0, 10)} ${w}×${h}`;
    await p.waitForSelector(".hoy"); await espera(800);
    await p.evaluate(() => document.querySelector("#btn-menu").click()); await espera(400);
    const v = await p.evaluate(() => {
      const m = document.querySelector("#menu"), b = m.getBoundingClientRect(), x = b.left + b.width / 2;
      const tapado = [b.top + 20, b.top + 60, (b.top + b.bottom) / 2, b.bottom - 8].map((y) => document.elementFromPoint(x, y)).filter((el) => !el?.closest("#menu")).map((el) => el?.className || el?.tagName);
      return { tapado, abajo: Math.round(b.bottom), alto: innerHeight, navidad: document.documentElement.hasAttribute("data-navidad"), baja: m.scrollHeight <= m.clientHeight || getComputedStyle(m).overflowY === "auto" };
    });
    ok(!v.tapado.length, `${q}: nada tapa el menú${v.navidad ? " (con la nieve)" : ""}`, JSON.stringify(v.tapado));
    ok(v.abajo <= v.alto && v.baja, `${q}: cabe en la ventana o se desliza`, JSON.stringify(v));
    ok(!tt.errores.length, `${q}: sin errores`, tt.errores.join("|"));
    await tt.cierra();
  }
}
fin();
