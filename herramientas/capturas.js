/* Capturas del ejemplo para la página principal (sitio/img/).
   Uso: (cd sitio && python3 -m http.server 8765) y en otra terminal: node herramientas/capturas.js
   Necesita Playwright. Vuelve a correrlo si cambias el diseño del ejemplo. */
const { chromium } = require("playwright");
const path = require("path");
const B = process.env.BASE || "http://localhost:8765/";
const SALIDA = path.join(__dirname, "..", "sitio", "img");

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "es-BO" });
  const p = await ctx.newPage();
  const foto = (n) => p.screenshot({ path: path.join(SALIDA, n + ".jpg"), type: "jpeg", quality: 78 });
  const subir = (sel, margen = 12) => p.$eval(sel, (el, m) => scrollTo(0, el.getBoundingClientRect().top + scrollY - m), margen);
  await p.goto(B + "ejemplo/"); await p.waitForSelector("#ejemplosMiembro a");
  const links = await p.$$eval("#ejemplosMiembro a", (as) => as.map((a) => a.href));

  await p.goto(B + "ejemplo/tesorero/"); await p.waitForSelector(".kpi"); await p.waitForTimeout(400);
  await foto("panel");
  await p.click('.nav button[data-v="revisar"]'); await p.waitForTimeout(300);
  await foto("revisar");
  await p.click('.nav button[data-v="resumen"]'); await p.click('[data-acc="recordarTodos"]'); await p.waitForTimeout(400);
  await foto("recordar");

  await p.goto(links[0]); await p.waitForSelector(".credencial"); await p.waitForTimeout(300);
  await subir("#credencialCaja", 70); await foto("credencial");
  await p.goto(links[1]); await p.waitForSelector(".qr-pago"); await p.waitForTimeout(300);
  await foto("debe");

  await p.goto(B + "ejemplo/cuentas/"); await p.waitForSelector(".kpi"); await p.waitForTimeout(300);
  await foto("cuentas");

  await p.goto(B + "ejemplo/puerta/"); await p.waitForSelector("#pruebasBtns button");
  await p.click("#pruebasBtns button"); await p.waitForTimeout(500);
  await subir(".camara", 10); await p.evaluate(() => (document.querySelector(".camara").style.display = "none")); await subir("#resultado", 60);
  await foto("puerta");
  await b.close();
  console.log("Listo:", SALIDA);
})();
