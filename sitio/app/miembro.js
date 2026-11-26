/* =========================================================
   PÁGINA DEL COMPARSERO (link personal) · Tesorero digital
   Ve cuánto pagó y cuánto debe, el QR para pagar, sube su comprobante
   y, si está al día, su credencial con QR para la puerta.
   ========================================================= */
(() => {
  const { $, esc, bs, fecha, fechaLarga, cuando, aviso, reducir, qrSvg, whatsapp } = U;
  const q = new URLSearchParams(location.search);
  const id = (q.get("id") || "").toLowerCase(), c = q.get("c") || "";
  const P = window.MIEMBRO || {};
  let datos = null, enviando = false;

  async function cargar() {
    try { datos = await Datos.miembro(id, c); } catch { datos = { ok: false, error: "red" }; }
    pintar();
  }

  function pintar() {
    const app = $("#app");
    if (!datos.ok) {
      $("#grupoNombre").textContent = "Tesorería";
      app.innerHTML = `<section class="panel centro"><h2>${datos.error === "red" ? "Sin conexión" : "Este link no es válido"}</h2>
        <p class="gris" style="margin:0">${datos.error === "red" ? "Revisa tu internet y vuelve a abrir el link." : datos.error === "baja" ? "Ya no estás en la lista. Habla con el tesorero." : "Ábrelo tal cual te llegó por WhatsApp, sin cambiarle nada. Si sigue sin abrir, pídele tu link al tesorero."}</p>
        ${P.vitrina ? `<a class="btn btn-borde" href="${esc(P.vitrina)}">Volver al ejemplo</a>` : ""}</section>`;
      return;
    }
    const { grupo: g, miembro: m, estado: e, pagos, credencial } = datos;
    const T = Nucleo.TERMINOS[g.tipo] || Nucleo.TERMINOS.comparsa;
    document.title = `${m.nombre.split(" ")[0]} · ${g.nombre}`;
    $("#grupoNombre").textContent = g.nombre;
    $("#grupoSub").textContent = g.gestion || "";
    if (g.ejemplo) $("#cinta").hidden = false;
    const primer = m.nombre.split(" ")[0];
    const sugerido = e.deuda || (e.proxima ? e.proxima.falta : 0);
    const enRev = pagos.filter((p) => p.estado === "revisar");
    const rech = pagos.find((p) => p.estado === "rechazado" && p.motivo && p.motivo !== "Anulado por el tesorero");
    const ev = (g.eventos || []).filter((x) => x.fecha >= Nucleo.hoyISO()).sort((a, b) => a.fecha.localeCompare(b.fecha))[0];
    const chip = { pagada: `<span class="chip ok">Pagada</span>`, vencida: `<span class="chip mal">Vencida</span>`, parcial: `<span class="chip parcial">A medias</span>`, pendiente: `<span class="chip pend">Próxima</span>` };
    const chipPago = { aprobado: `<span class="chip ok">Aprobado</span>`, revisar: `<span class="chip rev">En revisión</span>`, rechazado: `<span class="chip mal">Rechazado</span>` };

    app.innerHTML = `
      <h2 style="font-size:1.4rem">Hola, ${esc(primer)} 👋</h2>
      <div class="estado-grande ${e.alDia ? "ok" : "mal"}">
        ${e.alDia
          ? `<div class="grande">Estás al día ✓</div><div>${e.hasta ? `Hasta el ${fechaLarga(e.hasta)}` : "Pagaste toda la gestión. ¡Gracias!"}</div>
             ${e.proxima ? `<div class="chico">Próxima: ${esc(e.proxima.cuota.concepto)} · ${bs(e.proxima.falta)} · vence ${fecha(e.proxima.cuota.vence)}</div>` : ""}`
          : `<div>Tienes pendiente</div><div class="grande">${bs(e.deuda)}</div><div class="gris">${e.cuotasVencidas} cuota${e.cuotasVencidas === 1 ? "" : "s"} vencida${e.cuotasVencidas === 1 ? "" : "s"}</div>`}
        ${enRev.length ? `<div class="chico">${bs(e.enRevision)} en revisión: el tesorero está confirmando tu pago.</div>` : ""}
      </div>
      ${rech && !enRev.length && !e.alDia ? `<section class="panel" style="border:2px solid var(--rojo)"><strong>Tu comprobante de ${bs(rech.monto)} no se aprobó</strong><span class="gris">${esc(rech.motivo)}. Puedes subirlo de nuevo abajo.</span></section>` : ""}

      <section class="panel" id="credencialCaja">
        <h2>🎭 Tu ${T.credencial}${ev ? ` para el ${esc(ev.nombre)}` : ""}</h2>
        ${credencial ? `<div class="credencial">
            <small style="letter-spacing:.14em;text-transform:uppercase;font-weight:700">${esc(g.nombre)}</small>
            <div class="nombre">${esc(m.nombre)}</div>
            <div class="qr">${qrSvg(credencial.qr)}</div>
            <div>Al día hasta el <strong>${fecha(credencial.hasta)}</strong></div>
            <code>${esc(credencial.codigo)}</code>
            <small>Muéstrala en la puerta. Sácale captura: funciona sin internet.</small>
          </div>
          ${ev ? `<p class="gris chico centro" style="margin:0">${esc(ev.nombre)}: ${fechaLarga(ev.fecha)}${ev.lugar ? " · " + esc(ev.lugar) : ""}${ev.fecha > credencial.hasta ? ` · <strong style="color:var(--rojo)">Para ese día tu credencial ya habrá vencido: paga la próxima cuota antes.</strong>` : ""}</p>` : ""}`
        : `<div class="bloqueada"><div style="font-size:2rem">🔒</div><strong>Ponte al día para tener tu ${T.credencial}</strong>
            <span>Cuando el tesorero apruebe tu pago, tu ${T.credencial} con QR aparece aquí. ${ev ? `Para entrar al ${esc(ev.nombre)} (${fecha(ev.fecha)}) hay que estar al día.` : ""}</span></div>`}
      </section>

      <section class="panel">
        <h2>💳 Pagar con QR</h2>
        <div class="qr-pago">
          ${g.pago.qr ? `<img src="${esc(g.pago.qr)}" alt="QR de cobro de ${esc(g.pago.titular || g.nombre)}">`
            : `${qrSvg("EJEMPLO - ESTE QR NO SIRVE PARA PAGAR - Tesorero digital")}<strong style="color:var(--rojo)">QR de ejemplo · no sirve para pagar</strong>`}
          <div><strong>${esc(g.pago.titular || g.nombre)}</strong>${g.pago.banco ? `<br><span class="gris">${esc(g.pago.banco)}</span>` : ""}</div>
          ${sugerido ? `<div>Monto a pagar: <strong>${bs(sugerido)}</strong></div>` : ""}
        </div>
        <ol class="pasos gris chico">
          <li>Guarda el QR en tu galería (mantén apretada la imagen o saca captura).</li>
          <li>En la app de tu banco: <strong>Pagar con QR → subir desde la galería</strong>.</li>
          <li>Paga y saca captura del comprobante.</li>
          <li>Súbelo aquí abajo. El tesorero lo revisa y queda anotado.</li>
        </ol>
        ${g.pago.qr ? `<a class="btn btn-borde" href="${esc(g.pago.qr)}" download="qr-${esc(g.id)}.jpg">Descargar el QR</a>` : ""}
      </section>

      <section class="panel" id="subir">
        <h2>🧾 Ya pagué: subir comprobante</h2>
        <form id="formComprobante" class="dos">
          <label class="campo">Monto que pagaste (Bs)<input name="monto" type="number" inputmode="decimal" min="1" step="0.5" required value="${sugerido || ""}"></label>
          <label class="campo">Captura del comprobante<input name="foto" type="file" accept="image/*" required></label>
          <label class="campo" style="grid-column:1/-1">Mensaje para el tesorero (opcional)<input name="nota" maxlength="200" placeholder="Ej.: es la cuota 2"></label>
          <img id="vistaPrevia" alt="" hidden style="grid-column:1/-1;max-height:220px;width:auto;justify-self:center;border-radius:12px;border:1px solid var(--linea)">
          <button class="btn btn-primario" style="grid-column:1/-1" id="btnSubir">Enviar comprobante</button>
        </form>
      </section>

      <section class="panel">
        <h2>Tus cuotas</h2>
        <ul class="lista">${e.detalle.map((d) => `<li><span class="t">${esc(d.cuota.concepto)}</span><span class="d">${chip[d.estado]}<small>${d.falta > 0 && d.pagado ? `faltan ${bs(d.falta)}` : bs(d.monto)}</small></span>
          <span class="s">${d.vencida ? "Venció" : "Vence"} ${fecha(d.cuota.vence)}</span></li>`).join("")}</ul>
        <p class="gris chico" style="margin:0">Pagaste en total <strong>${bs(e.pagado)}</strong>${e.porPagarTotal ? ` · te falta ${bs(e.porPagarTotal)} para toda la gestión` : ""}.</p>
      </section>

      ${pagos.length ? `<section class="panel"><h2>Tus pagos</h2><ul class="lista">${pagos.map((p) => `<li><span class="t">${bs(p.monto)}</span><span class="d">${chipPago[p.estado] || ""}</span>
        <span class="s">${fecha(p.fecha)} · ${p.via === "qr" ? "QR" : p.via === "efectivo" ? "Efectivo" : "Transferencia"}${p.motivo ? " · " + esc(p.motivo) : ""}</span></li>`).join("")}</ul></section>` : ""}

      <div class="fila-btn">
        <a class="btn btn-borde" href="${esc(P.cuentas || "../cuentas/")}">📊 Cuentas claras del grupo</a>
        <a class="btn btn-wa" target="_blank" rel="noopener" href="${esc(whatsapp(g.ejemplo ? "" : g.celTesorero, `Hola ${g.tesorero || ""}, soy ${m.nombre} de ${g.nombre}. Tengo una consulta sobre mis cuotas:`, g.pais))}">Escribir al tesorero</a>
      </div>
      ${P.vitrina ? `<a class="btn btn-borde btn-ancho" href="${esc(P.vitrina)}">← Volver al ejemplo</a>` : ""}`;

    const f = $("#formComprobante"), vista = $("#vistaPrevia");
    let imagen = null;
    f.foto.onchange = async () => {
      imagen = null; vista.hidden = true;
      try { imagen = await reducir(f.foto.files[0]); vista.src = imagen; vista.hidden = false; } catch { aviso("Esa imagen no se pudo leer. Prueba con una captura.", "mal"); }
    };
    f.onsubmit = async (ev2) => {
      ev2.preventDefault();
      if (enviando) return;
      if (!imagen) return aviso("Elige la captura del comprobante.", "mal");
      enviando = true; $("#btnSubir").disabled = true; $("#btnSubir").textContent = "Enviando…";
      let res;
      try { res = await Datos.subirComprobante(id, c, { monto: f.monto.value, imagen, nota: f.nota.value }); } catch { res = { ok: false, error: "red" }; }
      enviando = false;
      if (!res.ok) {
        $("#btnSubir").disabled = false; $("#btnSubir").textContent = "Enviar comprobante";
        return aviso({ red: "Sin conexión. Intenta de nuevo.", monto: "Revisa el monto.", muchos: "Ya tienes comprobantes esperando revisión.", lleno: "No hay espacio para más fotos en este ejemplo.", imagen: "Esa imagen no sirve." }[res.error] || "No se pudo enviar.", "mal");
      }
      aviso("¡Listo! El tesorero va a revisar tu pago.");
      await cargar(); scrollTo({ top: 0, behavior: "smooth" });
    };
  }

  addEventListener("storage", cargar); // en el ejemplo: el tesorero aprobó en otra pestaña
  cargar();
})();
