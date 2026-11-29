/* Prueba de punta a punta de una comparsa real contra el simulador de Google.
   1) node pruebas/simulador-google.js privado/<carpeta>/servidor.gs 8790
   2) python3 herramientas/cliente.py paginas <carpeta> --base http://localhost:8790/
   3) (cd sitio && python3 -m http.server 8765)
   4) node pruebas/de-punta-a-punta.js <carpeta>
   Al terminar, vuelve a generar las páginas sin --base. */
const { chromium, devices } = require("playwright");
const fs = require("fs"), path = require("path");
const carpeta = process.argv[2] || "prueba";
const A = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "privado", carpeta, "acceso.json"), "utf8"));
const SITIO = "http://localhost:8765/c/" + carpeta + "/", SRV = "http://localhost:8790/";
const IMG = path.join(__dirname, "..", "sitio", "img");
const hoja = async (n) => (await (await fetch(`${SRV}?accion=__hoja&nombre=${n}`)).json());
let fallas = 0;
const esperar = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 300)); } return false; };
const ok = (c, t) => { console.log((c ? "✓ " : "✗ ") + t); if (!c) fallas++; };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices["Pixel 7"], deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  const errores = [];
  p.on("pageerror", (e) => errores.push(e.message));
  p.on("dialog", (d) => d.accept());
  const esperarNube = async () => { await p.waitForFunction(() => /Guardado/.test(document.querySelector("#nube")?.textContent || ""), null, { timeout: 15000 }); };

  // 1. Panel con contraseña
  await p.goto(SITIO + A.carpeta_tesorero + "/");
  await p.fill("#candadoClave", "MALA-CLAVE"); await p.click("#candado button");
  await p.waitForSelector("#candadoError:has-text('incorrecta')"); ok(true, "contraseña equivocada rechazada");
  await p.fill("#candadoClave", A.contrasena_tesorero.toLowerCase()); await p.click("#candado button");
  await p.waitForSelector(".kpi", { timeout: 20000 }); ok(true, "panel abre con la contraseña (en minúsculas también)");

  // 2. Pegar lista
  await p.click('.nav button[data-v="miembros"]'); await p.click('[data-acc="pegar"]');
  await p.fill("#pegarTexto", "Nombre\tCelular\tBloque\nAna Prueba\t76000001\tBailarines\nBeto Prueba\t76000002\tBanda\nCarla Prueba\t76000003\nDaniel Prueba\t76000004");
  await p.click("#pegarOk");
  ok(await esperar(async () => (await hoja("Miembros")).length === 5), "4 comparseros guardados en la hoja Miembros");

  // 3. Ajustes: QR de cobro y nombre del tesorero
  await p.click('.nav button[data-v="resumen"]'); await p.click('[data-acc="ajustes"]');
  await p.setInputFiles("#qrArchivo", path.join(IMG, "compartir.jpg")); await p.waitForTimeout(600);
  await p.click('[data-acc="ajustes"]').catch(() => {});
  await p.waitForSelector('.hoja form[data-form="ajustes"]');
  await p.fill('.hoja input[name="tesorero"]', "Iván"); await p.click('.hoja form[data-form="ajustes"] button.btn-primario');
  await esperarNube();

  // 4. Link personal de Ana (debe la cuota de prueba ya vencida)
  await p.click('.nav button[data-v="miembros"]'); await p.click('.filtros [data-f="todos"]');
  await p.click("#listaMiembros li.tocable >> nth=0");
  await p.waitForSelector('.hoja a:has-text("Ver su página")');
  const linkAna = await p.$eval('.hoja a:has-text("Ver su página")', (a) => a.href);
  const waHref = await p.$eval('.hoja a.btn-wa', (a) => a.href);
  ok(/wa\.me\/59176000001\?text=/.test(waHref) && decodeURIComponent(waHref).includes(linkAna), "botón de WhatsApp: número real y link personal en el mensaje");
  await p.click(".hoja-x");

  // 5. El comparsero abre su link, ve la deuda y el QR, y sube el comprobante
  const m = await ctx.newPage(); m.on("pageerror", (e) => errores.push(e.message));
  await m.goto(linkAna); await m.waitForSelector(".estado-grande", { timeout: 15000 });
  ok((await m.textContent(".estado-grande")).includes("Bs 10"), "Ana ve que debe Bs 10");
  ok(!!(await m.$('.qr-pago img[src^="data:image"]')), "Ana ve el QR de cobro que subió el tesorero");
  ok(!!(await m.$(".bloqueada")), "sin credencial mientras debe");
  await m.setInputFiles("input[name=foto]", path.join(IMG, "debe.jpg")); await m.waitForSelector("#vistaPrevia:not([hidden])");
  await m.click("#btnSubir"); await m.waitForFunction(() => /en revisión/.test(document.querySelector(".estado-grande").textContent), null, { timeout: 15000 });
  ok(true, "comprobante enviado: queda «en revisión»");
  const pagos = await hoja("Pagos");
  ok(pagos.length === 2 && pagos[1][5] === "revisar" && pagos[1][9], "pago «revisar» en la hoja con su archivo en Drive");

  // 6. El tesorero lo ve (sin recargar: el panel consulta al volver a la pestaña) y aprueba
  await p.bringToFront(); await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await p.waitForFunction(() => document.querySelector("#badgeRevisar") && !document.querySelector("#badgeRevisar").hidden, null, { timeout: 15000 });
  await p.click('.nav button[data-v="revisar"]');
  await p.waitForFunction(() => { const i = document.querySelector(".comprobante img"); return i && i.src.startsWith("data:image/jpeg"); }, null, { timeout: 15000 });
  ok(true, "el comprobante privado se ve en el panel");
  await p.fill(".comprobante input", "160"); // pagó la cuota de prueba y la inscripción
  await p.click('[data-acc="aprobar"]');
  ok(await esperar(async () => { const h = await hoja("Pagos"); return h[1][5] === "aprobado" && Number(h[1][3]) === 160; }), "aprobado en la hoja con el monto corregido (Bs 160)");

  // 7. Ana ya está al día y tiene credencial
  await m.reload(); await m.waitForSelector(".credencial", { timeout: 15000 });
  const codigo = await m.$eval(".credencial code", (c) => c.textContent);
  ok(true, "Ana: al día con credencial " + codigo);

  // 8. Puerta con su propia contraseña; luego sin internet
  const q = await ctx.newPage(); q.on("pageerror", (e) => errores.push(e.message));
  await q.goto(SITIO + A.carpeta_puerta + "/");
  await q.fill("#candadoClave", A.contrasena_tesorero); await q.click("#candado button");
  await q.waitForSelector("#candadoError:has-text('incorrecta')"); ok(true, "la contraseña del tesorero no abre la puerta");
  await q.fill("#candadoClave", A.contrasena_puerta); await q.click("#candado button");
  await q.waitForFunction(() => /Lista de quién está al día/.test(document.querySelector("#conexion")?.textContent || ""), null, { timeout: 15000 });
  await q.fill("#manual", codigo); await q.click("#manualForm button"); await q.waitForSelector("#resultado .estado");
  ok((await q.textContent("#resultado .estado")).includes("PUEDE PASAR"), "puerta: Ana puede pasar → " + (await q.textContent("#resultado")).slice(0, 120));
  await q.click("#registrar"); await q.waitForTimeout(200);
  await ctx.setOffline(true);
  await q.fill("#manual", codigo); await q.click("#manualForm button"); await q.waitForTimeout(300);
  ok((await q.textContent("#resultado .estado")).includes("YA ENTRÓ"), "sin internet: avisa que ya entró");
  await q.fill("#manual", codigo.replace(/.$/, (c) => (c === "A" ? "B" : "A"))); await q.click("#manualForm button"); await q.waitForTimeout(300);
  ok((await q.textContent("#resultado .estado")).includes("NO VÁLIDO"), "sin internet: código alterado rechazado");
  await ctx.setOffline(false);

  // 9. Efectivo, gasto con foto, cuentas claras
  await p.bringToFront(); await p.click('.nav button[data-v="miembros"]'); await p.click("#listaMiembros li.tocable >> nth=1");
  await p.waitForSelector('.hoja form[data-form="pago"]'); await p.fill('.hoja input[name="monto"]', "160");
  await p.click('.hoja form[data-form="pago"] button'); await p.click(".hoja-x"); await esperarNube();
  await p.click('.nav button[data-v="gastos"]'); await p.click('[data-acc="gasto"]');
  await p.fill('.hoja input[name=concepto]', "Adelanto banda"); await p.fill('.hoja input[name=monto]', "50");
  await p.setInputFiles('.hoja input[name=foto]', path.join(IMG, "cuentas.jpg")); await p.click(".hoja button.btn-primario"); await esperarNube();
  ok(await esperar(async () => (await hoja("Pagos")).length === 3), "pago en efectivo de Beto en la hoja");
  ok(await esperar(async () => { const g = await hoja("Gastos"); return g.length === 2 && g[1][5]; }), "gasto guardado con foto en Drive");
  await p.click('[data-acc="verGasto"]'); await p.waitForSelector(".img-grande[src^='data:image']", { timeout: 15000 }); ok(true, "foto del gasto se abre"); await p.click(".hoja-x");
  const c = await ctx.newPage(); await c.goto(SITIO + "cuentas/"); await c.waitForSelector(".kpi");
  const kp = await c.$$eval(".kpi strong", (x) => x.map((e) => e.textContent));
  ok(kp[0] === "Bs 320" && kp[1] === "Bs 50" && kp[2] === "Bs 270", "cuentas claras: recaudado 320, gastado 50, caja 270 → " + kp.join(" · "));

  // 10. Otro celular abre el mismo panel y ve todo
  const ctx2 = await b.newContext({ ...devices["Pixel 7"], deviceScaleFactor: 1 }); const p2 = await ctx2.newPage(); p2.on("dialog", (d) => d.accept());
  await p2.goto(SITIO + A.carpeta_tesorero + "/"); await p2.fill("#candadoClave", A.contrasena_tesorero); await p2.click("#candado button");
  await p2.waitForSelector(".kpi"); const rec = await p2.$eval(".kpi strong", (e) => e.textContent);
  ok(rec === "Bs 320", "otro celular ve lo mismo (recaudado " + rec + ")");
  await p2.click('.nav button[data-v="cuotas"]'); await p2.click('[data-acc="cuota"][data-c="c1"]');
  await p2.click('.hoja [data-acc="borrarCuota"]');
  ok(await esperar(async () => (await hoja("Cuotas")).length === 6), "borrar la cuota de prueba desde el segundo celular");

  // 11. Link alterado y servidor
  await m.goto(linkAna.replace(/c=[0-9a-f]+/, "c=123456abcdef")); await m.waitForSelector("#app h2");
  ok((await m.textContent("#app h2")).includes("no es válido"), "link alterado: no muestra nada");
  const ajeno = await (await fetch(SRV, { method: "POST", body: JSON.stringify({ accion: "estado", clave: "x" }) })).json();
  ok(ajeno.ok === false && ajeno.error === "clave", "el servidor no entrega datos sin la clave del tesorero");

  ok(!errores.length, "sin errores en las páginas" + (errores.length ? ": " + errores.join(" | ") : ""));
  await b.close();
  console.log(fallas ? `\n${fallas} FALLA(S)` : "\nTODO BIEN");
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error("ERROR:", e.message.split("\n")[0]); process.exit(1); });
