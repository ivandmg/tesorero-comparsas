/* =========================================================
   PUERTA DEL PRECARNAVALERO · Tesorero digital
   (basada en la puerta con QR de Invitarte)
   - El portero escanea la credencial del comparsero. La firma y la fecha
     "al día hasta" se revisan EN EL CELULAR: funciona sin internet.
   - Además usa la última copia de "quién está al día" (si un pago se anuló
     después de sacar la credencial, la puerta lo sabe).
   - Anota quién entró a cada precarnavalero, para que nadie entre dos veces
     con la misma credencial.
   ========================================================= */
(async () => {
  const { $, esc, fecha, hora } = U;
  const P = window.PUERTA || {};
  const cfg = Datos.config();
  const hoy = Nucleo.hoyISO();
  const CLAVE = "tesorero-puerta-" + cfg.grupo;
  let reg; try { reg = JSON.parse(localStorage.getItem(CLAVE)) || {}; } catch { reg = {}; }
  reg.ingresos = reg.ingresos || {};
  const guardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(reg)); } catch {} };

  // Lista de quién está al día: se descarga cada 20 segundos y queda guardada para usarla sin señal
  let copia = reg.copia || null;
  async function actualizarCopia() {
    try { const c = await Datos.copiaPuerta(); if (c && c.ok) { copia = c; reg.copia = c; guardar(); } } catch { /* sin señal: sigue la copia guardada */ }
    const el = $("#conexion");
    const vieja = copia && Date.now() - copia.t > 60000;
    el.textContent = copia ? `Lista de quién está al día: ${hora(copia.t)}${vieja ? " (sin señal, se usa la última)" : ""} · valida sin internet` : "Sin lista descargada · valida solo con la credencial";
    el.className = "conexion" + (copia && !vieja ? "" : " off");
  }
  await actualizarCopia();
  const g = (copia && copia.grupo) || cfg.info || { nombre: "Puerta", eventos: [] };
  $("#grupoNombre").textContent = g.nombre;
  if (g.ejemplo) $("#cinta").hidden = false;

  /* Precarnavalero de hoy (o el próximo) */
  const eventos = (g.eventos || []).slice().sort((a, b) => a.fecha.localeCompare(b.fecha));
  const sel = $("#evento");
  sel.innerHTML = eventos.map((e) => `<option value="${e.id}">${esc(e.nombre)} · ${fecha(e.fecha)}</option>`).join("") || `<option value="general">Ingreso general</option>`;
  const elegido = eventos.find((e) => e.fecha >= hoy) || eventos[eventos.length - 1];
  if (elegido) sel.value = elegido.id;
  if (reg.evento && eventos.some((e) => e.id === reg.evento)) sel.value = reg.evento;
  sel.onchange = () => { reg.evento = sel.value; guardar(); contador(); };
  const evento = () => eventos.find((e) => e.id === sel.value) || { id: "general", nombre: "Ingreso general", fecha: hoy };
  const ingresos = () => (reg.ingresos[evento().id] = reg.ingresos[evento().id] || {});

  function contador() {
    const l = Object.values(ingresos()).sort((a, b) => b.t - a.t);
    $("#cuenta").innerHTML = `<strong>${l.length}</strong> ${l.length === 1 ? "persona entró" : "personas entraron"} al ${esc(evento().nombre)} por este celular`;
    $("#historial").innerHTML = l.slice(0, 60).map((x) => `<li><span class="t">${esc(x.nombre)}</span><span class="d">${hora(x.t)}</span></li>`).join("") || `<li class="vacio" style="display:block">Todavía no entró nadie.</li>`;
  }

  /* ---------- Resultado ---------- */
  async function procesar(texto) {
    pausar();
    let d = Firma.leerQr(texto), ok = false, escrito = false;
    if (d) ok = d.grupo === cfg.grupo && (await Firma.verificarCredencial(P.secreto || cfg.secreto, d));
    else {
      const k = Firma.leerCodigo(texto);
      if (k) {
        escrito = true;
        ok = await Firma.verificarCodigo(P.secreto || cfg.secreto, cfg.grupo, k);
        const c = copia && copia.estados[k.id];
        d = { ...k, grupo: cfg.grupo, nombre: (c && c.nombre) || `Credencial ${k.id.toUpperCase()}` };
      } else escrito = !String(texto).startsWith("TESORERO1|");
    }
    if (!ok) {
      return mostrar("mal", `<div class="estado">✕ ${escrito ? "CÓDIGO NO VÁLIDO" : "CREDENCIAL NO VÁLIDA"}</div>
        <p>${d && d.grupo && d.grupo !== cfg.grupo ? "Es de otra comparsa." : escrito ? "Revisa el código: se ve así J01A-261215-3FA9C2D1 (está debajo del QR)." : "No es una credencial de esta comparsa o fue modificada."}</p>`);
    }
    const ev = evento(), c = copia && copia.estados[d.id];
    if (c && c.baja) return mostrar("mal", `<div class="estado">✕ NO ESTÁ EN LA LISTA</div><p class="nombre">${esc(d.nombre)}</p><p>Ya no figura en la comparsa. Que hable con el tesorero.</p>`);
    // La credencial dice "al día hasta"; la lista descargada dice cómo está hoy (manda la más estricta)
    const hastaHoy = c ? (c.alDia ? c.hasta : null) : d.hasta;
    const vigente = d.hasta >= ev.fecha && (!c || (c.alDia && (!c.hasta || c.hasta >= ev.fecha)));
    if (!vigente) {
      return mostrar("mal", `<div class="estado">✕ NO ESTÁ AL DÍA</div><p class="nombre">${esc(d.nombre)}</p>
        <p>${c && !c.alDia ? "Según la tesorería, hoy tiene cuotas vencidas." : `Su credencial era válida hasta el ${fecha(d.hasta)}.`} Que pague con el QR de su link y suba el comprobante; cuando el tesorero lo apruebe, le aparece la credencial nueva.</p>`);
    }
    const ya = ingresos()[d.id];
    if (ya) return mostrar("ya", `<div class="estado">⚠ YA ENTRÓ</div><p class="nombre">${esc(d.nombre)}</p><p>Entró a las ${hora(ya.t)} · la credencial es personal: una entrada por ${esc(ev.nombre)}.</p>`);
    mostrar("bien", `<div class="estado">✓ AL DÍA · PUEDE PASAR</div><p class="nombre">${esc(d.nombre)}</p>
      <p>Al día hasta el ${fecha(hastaHoy || d.hasta)}</p><button class="btn btn-primario btn-ancho" id="registrar" style="background:#1f9d55">Registrar ingreso</button>`);
    $("#registrar").onclick = () => {
      ingresos()[d.id] = { nombre: d.nombre, t: Date.now() }; guardar(); contador();
      mostrar("bien", `<div class="estado">✓ INGRESO REGISTRADO</div><p class="nombre">${esc(d.nombre)}</p>`);
      setTimeout(escanear, 1600);
    };
  }
  function mostrar(tipo, html) {
    const el = $("#resultado");
    el.className = "resultado " + tipo; el.hidden = false;
    el.innerHTML = html + `<button class="btn btn-borde btn-ancho" id="siguiente">Escanear siguiente</button>`;
    $("#siguiente").onclick = escanear;
    if (navigator.vibrate) navigator.vibrate(tipo === "bien" ? 80 : [120, 60, 120]);
    el.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  /* ---------- Cámara ---------- */
  const video = $("#video"), lienzo = document.createElement("canvas"), ctx = lienzo.getContext("2d", { willReadFrequently: true });
  let activo = false, ultimo = 0, camara = false;
  async function encender() {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      video.srcObject = s; await video.play(); camara = true; $("#sinCamara").hidden = true; escanear();
    } catch {
      $("#sinCamara").hidden = false; $("#sinCamara").textContent = "No se pudo usar la cámara. Revisa el permiso del navegador o escribe el código abajo.";
    }
  }
  function escanear() { $("#resultado").hidden = true; activo = camara; if (activo) requestAnimationFrame(cuadro); }
  function pausar() { activo = false; }
  function cuadro(t) {
    if (!activo) return;
    if (t - ultimo > 140 && video.readyState >= 2) {
      ultimo = t;
      const w = 480, h = Math.round((video.videoHeight / video.videoWidth) * w) || 360;
      lienzo.width = w; lienzo.height = h; ctx.drawImage(video, 0, 0, w, h);
      const res = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: "dontInvert" });
      if (res && res.data) { procesar(res.data); return; }
    }
    requestAnimationFrame(cuadro);
  }
  $("#iniciar").onclick = () => { $("#iniciar").hidden = true; encender(); };
  $("#manualForm").onsubmit = (e) => { e.preventDefault(); const v = $("#manual").value.trim(); if (v) procesar(v); };

  /* ---------- Ejemplo: probar sin un segundo celular ---------- */
  if (g.ejemplo && copia) {
    (async () => {
      const ids = Object.keys(copia.estados);
      const alDia = ids.find((i) => copia.estados[i].alDia && copia.estados[i].hasta >= evento().fecha);
      const debe = ids.find((i) => !copia.estados[i].alDia && !copia.estados[i].baja);
      const pruebas = [];
      if (alDia) pruebas.push(["✓ Credencial de alguien al día", (await Firma.credencial(cfg.secreto, cfg.grupo, alDia, copia.estados[alDia].hasta, copia.estados[alDia].nombre)).qr]);
      if (debe) pruebas.push(["✕ Credencial vieja de alguien que dejó de pagar", (await Firma.credencial(cfg.secreto, cfg.grupo, debe, Nucleo.sumarDias(hoy, -12), copia.estados[debe].nombre)).qr]);
      pruebas.push(["✕ QR falsificado", `TESORERO1|${cfg.grupo}|j99z|2030-12-31|abcdef123456|Persona Inventada`]);
      $("#pruebas").hidden = false;
      $("#pruebasBtns").innerHTML = pruebas.map(([t], i) => `<button class="btn btn-borde btn-sm" data-i="${i}">${t}</button>`).join("");
      $("#pruebasBtns").onclick = (e) => { const b = e.target.closest("[data-i]"); if (b) procesar(pruebas[b.dataset.i][1]); };
    })();
  }

  addEventListener("storage", actualizarCopia);
  setInterval(() => { if (!document.hidden) actualizarCopia(); }, 20000);
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
  contador();
})();
