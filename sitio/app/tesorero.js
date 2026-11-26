/* =========================================================
   PANEL DEL TESORERO · Tesorero digital
   Miembros (pegados desde Excel), links personales por WhatsApp,
   comprobantes por revisar, cuotas, gastos y recordatorios a morosos.
   Datos: window.Datos (ejemplo.js en la demostración; el servidor de
   Google en la versión real, con la misma forma).
   ========================================================= */
(async () => {
  const { $, esc, bs, fecha, cuando, aviso, hoja, verImagen, reducir, whatsapp } = U;
  const N = Nucleo, D = window.Datos, P = window.PANEL || (window.SERVIDOR && window.SERVIDOR.panel) || {};
  if (D.iniciar) {
    $("#vista").innerHTML = `<p class="vacio">Cargando la tesorería…</p>`;
    try { await D.iniciar(); }
    catch { $("#vista").innerHTML = `<section class="panel centro"><h2>Sin conexión</h2><p class="gris" style="margin:0">No se pudo abrir la tesorería. Revisa tu internet y vuelve a cargar la página.</p><button class="btn btn-primario" id="reintentar">Reintentar</button></section>`; $("#reintentar").onclick = () => location.reload(); return; }
  }
  let st = D.estado();
  const T = N.TERMINOS[st.grupo.tipo] || N.TERMINOS.comparsa;
  const hoy = N.hoyISO();
  let r, vista = ["resumen", "miembros", "revisar", "cuotas", "gastos"].includes(location.hash.slice(1)) ? location.hash.slice(1) : "resumen";
  let filtro = "todos", busca = "";
  const links = {};
  const baseMiembro = new URL(P.miembro || "../m/", location.href).href;
  const nuevoId = (p = "") => p + Math.random().toString(36).slice(2, 7);
  const mayus = (t) => String(t || "").charAt(0).toUpperCase() + String(t || "").slice(1);

  /* ---------- Datos ---------- */
  const calcular = () => (r = N.resumen(st, hoy));
  function guardar(msg) {
    try { D.escribir(st); } catch { aviso("No hay espacio en este navegador para guardar más fotos.", "mal"); }
    calcular(); pintar(); if (abierta) abierta.repintar();
    if (msg) aviso(msg);
  }
  const activos = () => st.miembros.filter((m) => !m.baja);
  const miembro = (id) => st.miembros.find((m) => m.id === id);
  const proximoEvento = () => (st.grupo.eventos || []).filter((e) => e.fecha >= hoy).sort((a, b) => a.fecha.localeCompare(b.fecha))[0] || null;
  async function firmarLinks() {
    for (const m of st.miembros) if (!links[m.id]) links[m.id] = `${baseMiembro}?id=${m.id}&c=${await D.firmarLink(m.id)}`;
  }
  const cel = (m) => (st.grupo.ejemplo ? "" : m.cel); // en el ejemplo, WhatsApp pregunta a quién enviar

  /* ---------- Mensajes ---------- */
  function datosMensaje(m) {
    const e = r.estados[m.id], ev = proximoEvento();
    const vencidas = e ? e.detalle.filter((d) => d.vencida && d.falta > 0).map((d) => d.cuota.concepto + (d.pagado ? ` (faltan ${bs(d.falta)})` : "")) : [];
    return { nombre: m.nombre.split(" ")[0], grupo: st.grupo.nombre, tesorero: st.grupo.tesorero || "el tesorero", deuda: bs(e ? e.deuda : 0),
      detalle: vencidas.join(", ") || "sin cuotas vencidas", link: links[m.id] || "", evento: ev ? `${ev.nombre} (${fecha(ev.fecha)})` : T.evento };
  }
  const mensajeLink = (m) => N.plantilla(st.grupo.mensajes.link, datosMensaje(m));
  const mensajeRecordatorio = (m) => N.plantilla(st.grupo.mensajes.recordatorio, datosMensaje(m));

  /* ---------- Pantalla ---------- */
  function cabecera() {
    $("#grupoNombre").textContent = st.grupo.nombre;
    $("#grupoSub").innerHTML = `${esc(st.grupo.gestion || "")} · Tesorería${D.real ? ` · <span id="nube">✓ Guardado</span>` : ""}`;
    document.title = "Tesorería · " + st.grupo.nombre;
  }
  cabecera();
  if (D.alEstadoNube) D.alEstadoNube((e) => {
    const el = $("#nube"); if (!el) return;
    el.textContent = { ok: "✓ Guardado en la nube", guardando: "Guardando…", error: "⚠ Sin conexión: se guardará al volver internet", vencido: "⚠ El servicio venció: ya no se guardan cambios" }[e] || "";
  });
  if (st.grupo.ejemplo) $("#cinta").hidden = false;

  function pintar() {
    document.querySelectorAll(".nav button").forEach((b) => b.classList.toggle("on", b.dataset.v === vista));
    const badge = $("#badgeRevisar"); badge.textContent = r.porRevisar; badge.hidden = !r.porRevisar;
    $("#vista").innerHTML = { resumen: vResumen, miembros: vMiembros, revisar: vRevisar, cuotas: vCuotas, gastos: vGastos }[vista]();
    if (vista === "miembros") { const b = $("#buscar"); b.value = busca; }
  }
  function ir(v) { vista = v; history.replaceState(null, "", "#" + v); pintar(); scrollTo({ top: 0 }); }
  document.querySelectorAll(".nav button").forEach((b) => (b.onclick = () => ir(b.dataset.v)));

  /* ---------- Resumen ---------- */
  function vResumen() {
    const ev = proximoEvento();
    const sinEnviar = activos().filter((m) => !m.enviado).length;
    const pueden = ev ? activos().filter((m) => { const e = r.estados[m.id]; return e.alDia && (!e.hasta || e.hasta >= ev.fecha); }).length : 0;
    return `
    <div class="kpis">
      <div class="kpi verde"><small>Recaudado</small><strong>${bs(r.recaudado)}</strong><span class="nota">pagos aprobados</span></div>
      <div class="kpi"><small>En caja</small><strong>${bs(r.caja)}</strong><span class="nota">menos ${bs(r.gastado)} de gastos</span></div>
      <div class="kpi rojo"><small>Por cobrar</small><strong>${bs(r.porCobrar)}</strong><span class="nota">${r.deben} ${r.deben === 1 ? "persona debe" : "personas deben"}</span></div>
      <div class="kpi"><small>Al día</small><strong>${r.alDia} de ${r.miembros}</strong><span class="nota">${r.miembros ? Math.round((r.alDia / r.miembros) * 100) : 0}% del grupo</span></div>
    </div>
    <section class="panel">
      <h2>Lo que toca hacer</h2>
      <div class="fila-btn">
        ${r.porRevisar ? `<button class="btn btn-primario" data-acc="ir" data-v="revisar">🧾 Revisar ${r.porRevisar} comprobante${r.porRevisar > 1 ? "s" : ""}</button>` : ""}
        ${r.deben ? `<button class="btn btn-wa" data-acc="recordarTodos">📣 Recordar a los que deben (${r.deben})</button>` : ""}
        ${sinEnviar ? `<button class="btn btn-borde" data-acc="enviarLinks">🔗 Enviar links (${sinEnviar} sin enviar)</button>` : ""}
        ${!r.porRevisar && !r.deben && !sinEnviar ? `<p class="gris" style="margin:0">Todo en orden: nadie debe y no hay comprobantes por revisar. 🎉</p>` : ""}
      </div>
    </section>
    ${ev ? `<section class="panel">
      <div class="panel-head"><h2>🎭 ${esc(ev.nombre)}</h2><span class="chip pend">${esc(mayus(cuando(ev.fecha)))} · ${fecha(ev.fecha)}</span></div>
      <p style="margin:0"><strong>${pueden}</strong> de ${r.miembros} pueden entrar hoy con su credencial. Los demás tienen que ponerse al día.</p>
      <div class="barra"><span style="width:${r.miembros ? (pueden / r.miembros) * 100 : 0}%"></span></div>
      <div class="fila-btn"><a class="btn btn-borde btn-sm" href="${esc(P.puerta || "../puerta/")}">Abrir la puerta (control con QR)</a></div>
    </section>` : ""}
    <section class="panel">
      <div class="panel-head"><h2>Cuotas</h2><button class="btn btn-sm btn-borde" data-acc="ir" data-v="cuotas">Ver todas</button></div>
      ${r.porCuota.map((x) => barraCuota(x)).join("") || `<p class="vacio">Todavía no hay cuotas.</p>`}
    </section>
    <section class="panel">
      <h2>Cuentas claras para el grupo</h2>
      <p class="gris" style="margin:0">Una página con lo recaudado y en qué se gastó. No muestra cuánto debe cada uno.</p>
      <div class="fila-btn">
        <a class="btn btn-borde btn-sm" href="${esc(P.cuentas || "../cuentas/")}">Ver la página</a>
        <a class="btn btn-wa btn-sm" target="_blank" rel="noopener" href="${esc(whatsapp("", `📊 Cuentas claras de *${st.grupo.nombre}*: lo recaudado y en qué se gastó, actualizado al día 👇\n${new URL(P.cuentas || "../cuentas/", location.href).href}`))}">Compartir en el grupo</a>
      </div>
    </section>
    <button class="btn btn-borde btn-ancho" data-acc="ajustes">⚙️ Ajustes: QR de cobro, mensajes y precarnavaleros</button>`;
  }
  function barraCuota(x) {
    const pct = x.esperado ? Math.min(100, (x.cobrado / x.esperado) * 100) : 0;
    return `<div style="display:grid;gap:5px">
      <div class="panel-head"><span><strong>${esc(x.cuota.concepto)}</strong> · ${bs(x.cuota.monto)}</span>
      <span class="gris chico">${x.vencida ? "venció" : "vence"} ${fecha(x.cuota.vence)}</span></div>
      <div class="barra ${x.vencida && pct < 100 ? "alerta" : ""}"><span style="width:${pct}%"></span></div>
      <span class="gris chico">${x.completos} de ${x.miembros} pagaron · ${bs(x.cobrado)} de ${bs(x.esperado)}</span>
    </div>`;
  }

  /* ---------- Miembros ---------- */
  const enRevision = (id) => st.pagos.some((p) => p.miembro === id && p.estado === "revisar");
  function filtrados() {
    const q = busca.trim().toLowerCase();
    let l = activos().filter((m) => !q || (m.nombre + " " + m.cel + " " + (m.extra || "")).toLowerCase().includes(q));
    if (filtro === "deben") l = l.filter((m) => !r.estados[m.id].alDia).sort((a, b) => r.estados[b.id].deuda - r.estados[a.id].deuda);
    else if (filtro === "aldia") l = l.filter((m) => r.estados[m.id].alDia);
    else if (filtro === "revisar") l = l.filter((m) => enRevision(m.id));
    else if (filtro === "sinlink") l = l.filter((m) => !m.enviado);
    if (filtro !== "deben") l = l.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
    return l;
  }
  function chipEstado(m) {
    const e = r.estados[m.id];
    if (enRevision(m.id) && !e.alDia) return `<span class="chip rev">En revisión</span>`;
    return e.alDia ? `<span class="chip ok">Al día</span>` : `<span class="chip mal">Debe</span>`;
  }
  function vMiembros() {
    const a = activos(), cuenta = (f) => a.filter(f).length;
    const fs = [["todos", "Todos", a.length], ["deben", "Deben", r.deben], ["aldia", "Al día", r.alDia],
      ["revisar", "Por revisar", cuenta((m) => enRevision(m.id))], ["sinlink", "Sin link", cuenta((m) => !m.enviado)]];
    const l = filtrados();
    return `<section class="panel">
      <div class="panel-head"><h2>${mayus(T.miembros)} (${a.length})</h2>
        <div class="fila-btn"><button class="btn btn-sm btn-borde" data-acc="exportar">⬇️ Descargar Excel</button><button class="btn btn-sm btn-borde" data-acc="pegar">📋 Pegar desde Excel</button><button class="btn btn-sm btn-primario" data-acc="agregar">+ Agregar</button></div></div>
      <input type="search" class="buscar" id="buscar" placeholder="Buscar por nombre o celular…" aria-label="Buscar">
      <div class="filtros">${fs.map(([k, t, n]) => `<button data-acc="filtro" data-f="${k}" class="${filtro === k ? "on" : ""}">${t} · ${n}</button>`).join("")}</div>
      ${filtro === "deben" && l.length ? `<button class="btn btn-wa btn-sm" data-acc="recordarTodos">📣 Recordar a los ${l.length}</button>` : ""}
      <ul class="lista" id="listaMiembros">${l.map(filaMiembro).join("") || `<li class="vacio" style="display:block">${a.length ? "Nadie en este filtro." : "Todavía no hay " + T.miembros + ". Toca <strong>Pegar desde Excel</strong>."}</li>`}</ul>
    </section>`;
  }
  function filaMiembro(m) {
    const e = r.estados[m.id];
    const sub = [m.extra, e.alDia ? (e.hasta ? `al día hasta ${fecha(e.hasta)}` : "pagó todo") : `${e.cuotasVencidas} cuota${e.cuotasVencidas === 1 ? "" : "s"} vencida${e.cuotasVencidas === 1 ? "" : "s"}`, m.enviado ? "" : "link sin enviar"].filter(Boolean).join(" · ");
    return `<li class="tocable" data-acc="ver" data-id="${m.id}"><span class="t">${esc(m.nombre)}</span>
      <span class="d">${chipEstado(m)}${!e.alDia ? `<small>${bs(e.deuda)}</small>` : ""}</span><span class="s">${esc(sub)}</span></li>`;
  }

  /* ---------- Detalle de un miembro ---------- */
  let abierta = null;
  function verMiembro(id) {
    const h = hoja("", { alCerrar: () => (abierta = null) });
    abierta = { id, h, repintar: () => { if (!miembro(id) || miembro(id).baja) { h.cerrar(); return; } h.el.innerHTML = htmlMiembro(id); } };
    abierta.repintar();
    h.el.addEventListener("click", accion);
    h.el.addEventListener("submit", enviarForm);
  }
  function htmlMiembro(id) {
    const m = miembro(id), e = r.estados[id];
    const pagos = st.pagos.filter((p) => p.miembro === id).sort((a, b) => b.fecha.localeCompare(a.fecha) || b.t - a.t);
    const chipCuota = { pagada: `<span class="chip ok">Pagada</span>`, vencida: `<span class="chip mal">Vencida</span>`, parcial: `<span class="chip parcial">A medias</span>`, pendiente: `<span class="chip pend">Próxima</span>` };
    const chipPago = { aprobado: `<span class="chip ok">Aprobado</span>`, revisar: `<span class="chip rev">Por revisar</span>`, rechazado: `<span class="chip mal">Rechazado</span>` };
    return `<h2>${esc(m.nombre)}</h2>
      <p class="gris" style="margin:-6px 0 0">${esc([m.cel && (st.grupo.ejemplo ? m.cel + " (inventado)" : m.cel), m.extra].filter(Boolean).join(" · ") || "Sin celular")}</p>
      <div class="estado-grande ${e.alDia ? "ok" : "mal"}">
        ${e.alDia ? `<div class="grande">Al día ✓</div><div>${e.hasta ? `Hasta el ${fecha(e.hasta)}${e.proxima ? ` · próxima: ${esc(e.proxima.cuota.concepto)} ${bs(e.proxima.falta)}` : ""}` : "Pagó toda la gestión"}</div>`
        : `<div>Debe</div><div class="grande">${bs(e.deuda)}</div><div class="gris">${e.cuotasVencidas} cuota${e.cuotasVencidas === 1 ? "" : "s"} vencida${e.cuotasVencidas === 1 ? "" : "s"}</div>`}
        ${e.enRevision ? `<div class="chico">${bs(e.enRevision)} en comprobantes por revisar</div>` : ""}
      </div>
      <div class="fila-btn">
        <a class="btn btn-wa" target="_blank" rel="noopener" data-acc="marcarEnviado" data-id="${id}" href="${esc(whatsapp(cel(m), mensajeLink(m), st.grupo.pais))}">${m.enviado ? "Reenviar link" : "Enviar su link"}</a>
        ${!e.alDia ? `<a class="btn btn-wa" target="_blank" rel="noopener" data-acc="marcarRecordado" data-id="${id}" href="${esc(whatsapp(cel(m), mensajeRecordatorio(m), st.grupo.pais))}">📣 Recordarle</a>` : ""}
        <button class="btn btn-borde" data-acc="copiar" data-id="${id}">Copiar link</button>
        <a class="btn btn-borde" href="${esc(links[id] || "#")}">Ver su página</a>
      </div>
      ${st.recordados[id] ? `<p class="gris chico" style="margin:0">Último recordatorio: ${cuando(st.recordados[id].slice(0, 10))}.</p>` : ""}
      <section class="panel"><h2>Cuotas</h2><ul class="lista">${e.detalle.map((d) => `<li>
        <span class="t">${esc(d.cuota.concepto)}</span><span class="d">${chipCuota[d.estado]}<small>${d.falta > 0 ? (d.pagado ? `faltan ${bs(d.falta)}` : bs(d.monto)) : bs(d.monto)}</small></span>
        <span class="s">${d.vencida ? "Venció" : "Vence"} ${fecha(d.cuota.vence)}${d.falta > 0 ? ` · <button class="btn btn-sm btn-borde" data-acc="marcarCuota" data-id="${id}" data-c="${d.cuota.id}" style="min-height:30px;padding:3px 10px;margin-left:4px">Marcar pagada</button>` : ""}</span></li>`).join("")}</ul></section>
      <section class="panel"><h2>Registrar un pago</h2>
        <form class="dos" data-form="pago" data-id="${id}">
          <label class="campo">Monto (Bs)<input name="monto" type="number" inputmode="decimal" min="1" step="0.5" required value="${e.deuda || (e.proxima ? e.proxima.falta : "")}"></label>
          <label class="campo">Cómo pagó<select name="via"><option value="efectivo">Efectivo</option><option value="qr">QR</option><option value="transferencia">Transferencia</option></select></label>
          <label class="campo" style="grid-column:1/-1">Nota (opcional)<input name="nota" maxlength="120" placeholder="Ej.: pagó en el ensayo"></label>
          <button class="btn btn-primario" style="grid-column:1/-1">Guardar pago</button>
        </form></section>
      <section class="panel"><h2>Pagos (${pagos.length})</h2><ul class="lista">${pagos.map((p) => `<li>
        <span class="t">${bs(p.monto)} <span class="gris chico">· ${p.via === "qr" ? "QR" : p.via === "efectivo" ? "Efectivo" : "Transferencia"}</span></span><span class="d">${chipPago[p.estado] || ""}</span>
        <span class="s">${fecha(p.fecha)}${p.nota ? " · " + esc(p.nota) : ""}${p.motivo ? " · " + esc(p.motivo) : ""}
          ${p.comprobante ? ` · <a href="#" data-acc="verComprobante" data-p="${p.id}">ver comprobante</a>` : ""}
          ${p.estado === "aprobado" ? ` · <a href="#" data-acc="anular" data-p="${p.id}">anular</a>` : ""}
          ${p.estado === "revisar" ? ` · <a href="#" data-acc="ir" data-v="revisar">revisar</a>` : ""}</span></li>`).join("") || `<li class="vacio" style="display:block">Todavía no pagó nada.</li>`}</ul></section>
      <section class="panel"><h2>Datos</h2>
        <form class="dos" data-form="editar" data-id="${id}">
          <label class="campo" style="grid-column:1/-1">Nombre<input name="nombre" required maxlength="80" value="${esc(m.nombre)}"></label>
          <label class="campo">Celular<input name="cel" inputmode="tel" maxlength="20" value="${esc(m.cel)}"></label>
          <label class="campo">Grupo o bloque<input name="extra" maxlength="60" value="${esc(m.extra || "")}"></label>
          <button class="btn btn-borde">Guardar datos</button>
          <button type="button" class="btn btn-rojo" data-acc="quitar" data-id="${id}">Quitar de la lista</button>
        </form></section>`;
  }

  /* ---------- Comprobantes por revisar ---------- */
  function vRevisar() {
    const l = st.pagos.filter((p) => p.estado === "revisar" && miembro(p.miembro) && !miembro(p.miembro).baja).sort((a, b) => a.t - b.t);
    return `<section class="panel">
      <h2>Comprobantes por revisar (${l.length})</h2>
      <p class="gris chico" style="margin:0">Revisa en la app de tu banco que el dinero llegó y recién aprueba. Si el monto es otro, corrígelo antes de aprobar.</p>
      <div>${l.map((p) => {
        const m = miembro(p.miembro), e = r.estados[m.id], img = D.imagenComprobante(p, st);
        return `<div class="comprobante">
          ${img ? `<img src="${esc(img)}" alt="Comprobante de ${esc(m.nombre)}" data-acc="verComprobante" data-p="${p.id}">` : `<div class="bloqueada chico">Sin foto</div>`}
          <div style="min-width:0">
            <strong>${esc(m.nombre)}</strong>
            <div class="gris chico">Subido ${cuando(p.fecha)} · debía ${bs(e.deuda)}${p.nota ? `<br>“${esc(p.nota)}”` : ""}</div>
            <div class="acciones">
              <label class="chico gris" style="display:grid;gap:3px">Monto que llegó (Bs)<input type="number" inputmode="decimal" min="1" step="0.5" value="${p.monto}" id="monto-${p.id}"></label>
            </div>
            <div class="acciones">
              <button class="btn btn-sm btn-primario" data-acc="aprobar" data-p="${p.id}">✓ Aprobar</button>
              <button class="btn btn-sm btn-rojo" data-acc="rechazar" data-p="${p.id}">✕ Rechazar</button>
              <button class="btn btn-sm btn-borde" data-acc="ver" data-id="${m.id}">Ver cuenta</button>
            </div>
          </div></div>`;
      }).join("") || `<p class="vacio">No hay comprobantes por revisar. Cuando un ${T.miembro} suba uno desde su link, aparece aquí.</p>`}</div>
    </section>`;
  }

  /* ---------- Cuotas ---------- */
  function vCuotas() {
    return `<section class="panel">
      <div class="panel-head"><h2>${mayus(T.cuotas)} de la gestión</h2><button class="btn btn-sm btn-primario" data-acc="cuota">+ Nueva</button></div>
      <p class="gris chico" style="margin:0">Total por ${T.miembro}: <strong>${bs(N.suma(st.cuotas, (c) => c.monto))}</strong>. Los pagos se aplican a la cuota más antigua primero.</p>
      ${r.porCuota.map((x) => `<div class="tocable" data-acc="cuota" data-c="${x.cuota.id}" style="cursor:pointer">${barraCuota(x)}</div>`).join("<hr style='border:0;border-top:1px solid var(--linea);margin:0'>") || `<p class="vacio">Todavía no hay cuotas. Toca <strong>+ Nueva</strong>.</p>`}
    </section>`;
  }
  function formCuota(cid) {
    const c = st.cuotas.find((x) => x.id === cid) || { concepto: "", monto: "", vence: N.sumarDias(hoy, 15) };
    const h = hoja(`<h2>${cid ? "Editar cuota" : "Nueva cuota"}</h2>
      <form class="dos" data-form="cuota" data-c="${cid || ""}">
        <label class="campo" style="grid-column:1/-1">Concepto<input name="concepto" required maxlength="60" value="${esc(c.concepto)}" placeholder="Ej.: Cuota 3, Polera, Banda"></label>
        <label class="campo">Monto (Bs)<input name="monto" type="number" inputmode="decimal" min="1" step="0.5" required value="${c.monto}"></label>
        <label class="campo">Vence<input name="vence" type="date" required value="${c.vence}"></label>
        <button class="btn btn-primario" style="grid-column:1/-1">Guardar</button>
        ${cid ? `<button type="button" class="btn btn-rojo" style="grid-column:1/-1" data-acc="borrarCuota" data-c="${cid}">Borrar esta cuota</button>` : ""}
      </form>`);
    h.el.addEventListener("submit", (e) => { enviarForm(e); h.cerrar(); });
    h.el.addEventListener("click", (e) => { if (e.target.closest("[data-acc]")) { accion(e); h.cerrar(); } });
  }

  /* ---------- Gastos ---------- */
  function vGastos() {
    const l = (st.gastos || []).slice().sort((a, b) => b.fecha.localeCompare(a.fecha));
    return `<div class="kpis"><div class="kpi"><small>Gastado</small><strong>${bs(r.gastado)}</strong></div><div class="kpi verde"><small>En caja</small><strong>${bs(r.caja)}</strong></div></div>
    <section class="panel">
      <div class="panel-head"><h2>Gastos (${l.length})</h2><button class="btn btn-sm btn-primario" data-acc="gasto">+ Nuevo gasto</button></div>
      <p class="gris chico" style="margin:0">Todo lo que anotes aquí aparece en la página de cuentas claras del grupo.</p>
      <ul class="lista">${l.map((g) => `<li><span class="t">${esc(g.concepto)}</span><span class="d">${bs(g.monto)}</span>
        <span class="s">${fecha(g.fecha)}${g.detalle ? " · " + esc(g.detalle) : ""}${g.foto ? ` · <a href="#" data-acc="verGasto" data-g="${g.id}">ver foto</a>` : ""} · <a href="#" data-acc="borrarGasto" data-g="${g.id}">borrar</a></span></li>`).join("") || `<li class="vacio" style="display:block">Todavía no hay gastos.</li>`}</ul>
    </section>`;
  }
  function formGasto() {
    const h = hoja(`<h2>Nuevo gasto</h2>
      <form class="dos" data-form="gasto">
        <label class="campo" style="grid-column:1/-1">Concepto<input name="concepto" required maxlength="80" placeholder="Ej.: Adelanto de la banda"></label>
        <label class="campo">Monto (Bs)<input name="monto" type="number" inputmode="decimal" min="1" step="0.5" required></label>
        <label class="campo">Fecha<input name="fecha" type="date" required value="${hoy}"></label>
        <label class="campo" style="grid-column:1/-1">Detalle (opcional)<input name="detalle" maxlength="140"></label>
        <label class="campo" style="grid-column:1/-1">Foto de la factura o recibo (opcional)<input name="foto" type="file" accept="image/*"></label>
        <button class="btn btn-primario" style="grid-column:1/-1">Guardar gasto</button>
      </form>`);
    h.el.addEventListener("submit", async (e) => { await enviarForm(e); h.cerrar(); });
  }

  /* ---------- Recordatorios y envío de links (uno por uno: WhatsApp no deja enviar a todos de una vez) ---------- */
  function listaWhatsApp(tipo) {
    const l = tipo === "recordar"
      ? activos().filter((m) => !r.estados[m.id].alDia).sort((a, b) => r.estados[b.id].deuda - r.estados[a.id].deuda)
      : activos().filter((m) => !m.enviado).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
    const general = `📣 Recordatorio de *${st.grupo.nombre}*: ya vencieron cuotas. Cada uno puede ver lo suyo, pagar con QR y subir su comprobante en su link personal. Para entrar al próximo ${T.evento} hay que estar al día 🎭`;
    const h = hoja(`<h2>${tipo === "recordar" ? `Recordar a los que deben (${l.length})` : `Enviar links (${l.length})`}</h2>
      <p class="gris chico" style="margin:0">El mensaje ya va escrito${tipo === "recordar" ? " con lo que debe cada uno" : " con su link personal"}. Toca <strong>Enviar</strong> en cada uno, mándalo en WhatsApp y vuelve aquí.${st.grupo.ejemplo ? " <strong>En este ejemplo los números son inventados: WhatsApp te deja elegir a quién mandarlo.</strong>" : ""}</p>
      <ul class="lista" id="listaWa">${l.map((m) => {
        const hecho = tipo === "recordar" ? st.recordados[m.id] && st.recordados[m.id].slice(0, 10) === hoy : m.enviado;
        return `<li><span class="t">${hecho ? "✓ " : ""}${esc(m.nombre)}</span>
          <span class="d"><a class="btn btn-sm ${hecho ? "btn-borde" : "btn-wa"}" target="_blank" rel="noopener" data-acc="${tipo === "recordar" ? "marcarRecordado" : "marcarEnviado"}" data-id="${m.id}"
          href="${esc(whatsapp(cel(m), tipo === "recordar" ? mensajeRecordatorio(m) : mensajeLink(m), st.grupo.pais))}">${hecho ? "Otra vez" : "Enviar ▸"}</a></span>
          <span class="s">${tipo === "recordar" ? `Debe ${bs(r.estados[m.id].deuda)}` : esc(m.cel || "sin celular")}</span></li>`;
      }).join("") || `<li class="vacio" style="display:block">${tipo === "recordar" ? "¡Nadie debe! 🎉" : "Ya enviaste todos los links."}</li>`}</ul>
      ${tipo === "recordar" && l.length ? `<section class="panel"><h2>O un aviso general para el grupo</h2><p class="gris chico" style="margin:0">Sin nombres ni montos, para no exponer a nadie.</p>
        <a class="btn btn-borde" target="_blank" rel="noopener" href="${esc(whatsapp("", general))}">Compartir aviso general</a></section>` : ""}`);
    h.el.addEventListener("click", (e) => {
      const a = e.target.closest("[data-acc]"); if (!a) return;
      marcar(a.dataset.acc, a.dataset.id);
      a.className = "btn btn-sm btn-borde"; a.textContent = "Otra vez";
      const t = a.closest("li").querySelector(".t"); if (!t.textContent.startsWith("✓")) t.textContent = "✓ " + t.textContent;
    });
  }
  function marcar(acc, id) {
    const m = miembro(id); if (!m) return;
    if (acc === "marcarEnviado") m.enviado = true;
    if (acc === "marcarRecordado") st.recordados[id] = new Date().toISOString();
    try { D.escribir(st); } catch { /* sin espacio */ } calcular(); pintar(); if (abierta) abierta.repintar();
  }

  /* ---------- Pegar desde Excel ---------- */
  function pegar() {
    const h = hoja(`<h2>Pegar desde Excel</h2>
      <p class="gris" style="margin:0">Copia las columnas de tu Excel, Google Sheets o lista de WhatsApp y pégalas aquí. Una fila por ${T.miembro}: <strong>Nombre · Celular</strong> y, si quieres, el bloque o grupo. El orden de las columnas no importa.</p>
      <label class="campo">Lista<textarea id="pegarTexto" rows="8" placeholder="Juan Pérez	76543210	Bloque banda&#10;María López	71234567"></textarea></label>
      <p class="gris chico" id="pegarVista" style="margin:0"></p>
      <button class="btn btn-primario" id="pegarOk" disabled>Agregar</button>`);
    const ta = $("#pegarTexto", h.el), previa = $("#pegarVista", h.el), ok = $("#pegarOk", h.el);
    let nuevos = [];
    ta.oninput = () => {
      const existe = (x) => st.miembros.some((m) => !m.baja && ((x.cel && m.cel.replace(/\D/g, "") === x.cel) || m.nombre.toLowerCase() === x.nombre.toLowerCase()));
      const filas = N.leerPegado(ta.value);
      nuevos = filas.filter((x) => !existe(x));
      const rep = filas.length - nuevos.length, sinCel = nuevos.filter((x) => !x.cel).length;
      previa.innerHTML = filas.length ? `Se van a agregar <strong>${nuevos.length}</strong>${rep ? ` · ${rep} ya estaban en la lista` : ""}${sinCel ? ` · ${sinCel} sin celular` : ""}.<br>${nuevos.slice(0, 6).map((x) => esc(x.nombre)).join(", ")}${nuevos.length > 6 ? "…" : ""}` : "";
      ok.disabled = !nuevos.length; ok.textContent = nuevos.length ? `Agregar ${nuevos.length}` : "Agregar";
    };
    ok.onclick = async () => {
      nuevos.forEach((x) => st.miembros.push({ id: nuevoId("m"), nombre: x.nombre.slice(0, 80), cel: x.cel.slice(0, 20), extra: x.extra.slice(0, 60), enviado: false, alta: hoy }));
      await firmarLinks(); h.cerrar(); filtro = "sinlink"; vista = "miembros"; history.replaceState(null, "", "#miembros");
      guardar(`Se agregaron ${nuevos.length}. Ahora envíales su link.`);
    };
    ta.focus();
  }
  function agregar() {
    const h = hoja(`<h2>Agregar ${T.miembro}</h2>
      <form class="dos" data-form="nuevo">
        <label class="campo" style="grid-column:1/-1">Nombre<input name="nombre" required maxlength="80"></label>
        <label class="campo">Celular<input name="cel" inputmode="tel" maxlength="20"></label>
        <label class="campo">Grupo o bloque<input name="extra" maxlength="60"></label>
        <button class="btn btn-primario" style="grid-column:1/-1">Agregar</button>
      </form>`);
    h.el.addEventListener("submit", async (e) => { await enviarForm(e); h.cerrar(); });
  }

  /* ---------- Descargar la lista (CSV que abre Excel) ---------- */
  function exportar() {
    const celda = (t) => { const v = String(t ?? ""); return /[";\n]/.test(v) || /^[=+\-@]/.test(v) ? '"' + (/^[=+\-@]/.test(v) ? "'" : "") + v.replace(/"/g, '""') + '"' : v; };
    const filas = [["Nombre", "Celular", "Grupo o bloque", "Estado", "Debe (Bs)", "Pagado (Bs)", "Al día hasta", "En revisión (Bs)"]];
    activos().slice().sort((a, b) => a.nombre.localeCompare(b.nombre, "es")).forEach((m) => {
      const e = r.estados[m.id];
      filas.push([m.nombre, m.cel, m.extra || "", e.alDia ? "Al día" : "Debe", e.deuda, e.pagado, e.alDia ? e.hasta || "toda la gestión" : "", e.enRevision]);
    });
    const csv = "\ufeff" + filas.map((f) => f.map(celda).join(";")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `${st.grupo.nombre.replace(/[^\p{L}\d]+/gu, "-")}-${hoy}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    aviso("Lista descargada");
  }

  /* ---------- Ajustes ---------- */
  function ajustes() {
    const g = st.grupo;
    const h = hoja(`<h2>Ajustes</h2>
      <section class="panel"><h2>QR de cobro</h2>
        <p class="gris chico" style="margin:0">Saca una captura del QR de cobro de tu banco (el que no tiene monto fijo) y súbela. Es el que ve cada ${T.miembro} en su link.</p>
        ${g.pago.qr ? `<img src="${esc(g.pago.qr)}" alt="QR de cobro" style="max-width:200px;border-radius:12px;border:1px solid var(--linea)">` : `<p class="chico" style="margin:0">${g.ejemplo ? "Ahora se muestra un QR de ejemplo que no sirve para pagar." : "Todavía no subiste el QR."}</p>`}
        <div class="fila-btn"><label class="btn btn-borde btn-sm">Subir QR<input type="file" accept="image/*" id="qrArchivo" hidden></label>${g.pago.qr ? `<button class="btn btn-sm btn-rojo" id="qrQuitar">Quitar</button>` : ""}</div>
      </section>
      <form class="panel" data-form="ajustes">
        <h2>Datos</h2>
        <div class="dos">
          <label class="campo" style="grid-column:1/-1">Nombre de la ${T.grupo}<input name="nombre" required maxlength="80" value="${esc(g.nombre || "")}"></label>
          <label class="campo">Gestión<input name="gestion" maxlength="40" value="${esc(g.gestion || "")}"></label>
          <label class="campo">Nombre del tesorero<input name="tesorero" maxlength="40" value="${esc(g.tesorero || "")}"></label>
          <label class="campo">Celular del tesorero<input name="celTesorero" inputmode="tel" maxlength="20" value="${esc(g.celTesorero || "")}"></label>
          <label class="campo">Titular de la cuenta<input name="titular" maxlength="80" value="${esc(g.pago.titular || "")}"></label>
          <label class="campo">Banco<input name="banco" maxlength="40" value="${esc(g.pago.banco || "")}"></label>
          <label class="campo">Código de país<input name="pais" inputmode="numeric" maxlength="4" value="${esc(g.pais || "591")}"></label>
          <label class="campo">Fin de la gestión<input name="fin" type="date" value="${esc(g.fin || "")}"></label>
        </div>
        <label class="campo">Mensaje con el link personal<textarea name="mLink" rows="6">${esc(g.mensajes.link)}</textarea></label>
        <label class="campo">Mensaje de recordatorio<textarea name="mRec" rows="7">${esc(g.mensajes.recordatorio)}</textarea>
          <small>Puedes usar: {nombre} · {deuda} · {detalle} (cuotas vencidas) · {link} · {evento} (próximo ${T.evento}) · {grupo} · {tesorero}</small></label>
        <h2>${mayus(T.evento)}s</h2>
        <p class="gris chico" style="margin:0">Uno por línea: <strong>AAAA-MM-DD Nombre</strong>. La puerta usa el del día.</p>
        <label class="campo"><textarea name="eventos" rows="4">${esc((g.eventos || []).map((e) => `${e.fecha} ${e.nombre}`).join("\n"))}</textarea></label>
        <button class="btn btn-primario">Guardar ajustes</button>
      </form>
      ${g.ejemplo ? `<button class="btn btn-rojo" id="reiniciar">Reiniciar el ejemplo (vuelve a los datos inventados)</button>` : ""}`);
    $("#qrArchivo", h.el).onchange = async (e) => {
      try { g.pago.qr = await reducir(e.target.files[0], 700, 0.9); guardar("QR de cobro guardado"); h.cerrar(); ajustes(); } catch { aviso("Esa imagen no se pudo leer.", "mal"); }
    };
    if ($("#qrQuitar", h.el)) $("#qrQuitar", h.el).onclick = () => { g.pago.qr = null; guardar("QR quitado"); h.cerrar(); ajustes(); };
    if ($("#reiniciar", h.el)) $("#reiniciar", h.el).onclick = () => { if (confirm("¿Volver a los datos inventados del ejemplo? Se borra lo que cambiaste.")) { D.reiniciar(); location.reload(); } };
    h.el.addEventListener("submit", (e) => { enviarForm(e); h.cerrar(); });
  }

  /* ---------- Acciones (clics) ---------- */
  async function accion(e) {
    const a = e.target.closest("[data-acc]"); if (!a) return;
    const acc = a.dataset.acc, id = a.dataset.id;
    if (a.tagName === "A" && a.target === "_blank") { if (acc.startsWith("marcar")) setTimeout(() => marcar(acc, id), 300); return; }
    if (a.tagName === "A" && a.getAttribute("href") === "#") e.preventDefault();
    const pago = a.dataset.p && st.pagos.find((p) => p.id === a.dataset.p);
    switch (acc) {
      case "ir": if (abierta) abierta.h.cerrar(); ir(a.dataset.v); break;
      case "filtro": filtro = a.dataset.f; pintar(); break;
      case "ver": verMiembro(id); break;
      case "pegar": pegar(); break;
      case "agregar": agregar(); break;
      case "ajustes": ajustes(); break;
      case "exportar": exportar(); break;
      case "recordarTodos": listaWhatsApp("recordar"); break;
      case "enviarLinks": listaWhatsApp("links"); break;
      case "cuota": formCuota(a.dataset.c); break;
      case "gasto": formGasto(); break;
      case "copiar":
        try { await navigator.clipboard.writeText(links[id]); aviso("Link copiado"); } catch { prompt("Copia el link:", links[id]); }
        break;
      case "verComprobante": {
        const src = D.real ? await D.imagenAsync(pago.comprobante) : D.imagenComprobante(pago, st);
        if (src) verImagen(src, "Comprobante · " + bs(pago.monto)); else aviso("No se pudo abrir el comprobante.", "mal");
        break;
      }
      case "verGasto": {
        const g = st.gastos.find((x) => x.id === a.dataset.g); if (!g || !g.foto) break;
        const src = D.real ? await D.imagenAsync(g.foto) : g.foto;
        if (src) verImagen(src, g.concepto); else aviso("No se pudo abrir la foto.", "mal");
        break;
      }
      case "borrarGasto":
        if (confirm("¿Borrar este gasto? También sale de la página de cuentas claras.")) { st.gastos = st.gastos.filter((x) => x.id !== a.dataset.g); guardar("Gasto borrado"); }
        break;
      case "borrarCuota":
        if (confirm("¿Borrar esta cuota? Los pagos ya hechos quedan y se aplican a las otras cuotas.")) { st.cuotas = st.cuotas.filter((x) => x.id !== a.dataset.c); guardar("Cuota borrada"); }
        break;
      case "marcarCuota": {
        const d = r.estados[id].detalle.find((x) => x.cuota.id === a.dataset.c);
        if (d && d.falta > 0) { st.pagos.push({ id: nuevoId("p"), miembro: id, monto: d.falta, fecha: hoy, estado: "aprobado", via: "efectivo", nota: "Marcado como pagado por el tesorero", comprobante: null, t: Date.now() }); guardar(`${d.cuota.concepto}: pagada`); }
        break;
      }
      case "aprobar": {
        const v = N.r2($("#monto-" + pago.id).value);
        if (!(v > 0)) { aviso("Escribe el monto que llegó.", "mal"); break; }
        pago.monto = v; pago.estado = "aprobado"; pago.revisado = Date.now();
        calcular();
        const m = miembro(pago.miembro), e2 = r.estados[m.id];
        guardar(`${m.nombre.split(" ")[0]}: ${bs(v)} aprobado · ${e2.alDia ? "queda al día ✓" : "todavía debe " + bs(e2.deuda)}`);
        break;
      }
      case "rechazar": rechazar(pago); break;
      case "anular":
        if (confirm(`¿Anular este pago de ${bs(pago.monto)}? Deja de contar y la deuda vuelve.`)) { pago.estado = "rechazado"; pago.motivo = "Anulado por el tesorero"; guardar("Pago anulado"); }
        break;
      case "quitar":
        if (confirm(`¿Quitar a ${miembro(id).nombre} de la lista? Sus pagos siguen contando en lo recaudado.`)) { miembro(id).baja = true; guardar("Quitado de la lista"); }
        break;
    }
  }
  function rechazar(pago) {
    const m = miembro(pago.miembro);
    const motivos = ["El dinero no llegó a la cuenta", "No se ve bien el comprobante", "Comprobante repetido", "El monto no coincide"];
    const h = hoja(`<h2>Rechazar comprobante</h2><p class="gris" style="margin:0">${esc(m.nombre)} · ${bs(pago.monto)}</p>
      <div class="filtros" style="flex-wrap:wrap">${motivos.map((x) => `<button type="button" data-m="${esc(x)}">${esc(x)}</button>`).join("")}</div>
      <label class="campo">Motivo (lo ve ${esc(m.nombre.split(" ")[0])} en su link)<input id="motivo" maxlength="120" value="${esc(motivos[0])}"></label>
      <button class="btn btn-rojo" id="rechazarOk">Rechazar</button>
      <a class="btn btn-wa" id="rechazarWa" target="_blank" rel="noopener">Rechazar y avisarle por WhatsApp</a>`);
    const mot = $("#motivo", h.el);
    const texto = () => `Hola ${m.nombre.split(" ")[0]}, revisé tu comprobante de ${bs(pago.monto)} y no lo pude aprobar: ${mot.value}. Puedes subirlo de nuevo en tu link: ${links[m.id]}`;
    const wa = $("#rechazarWa", h.el), act = () => (wa.href = whatsapp(cel(m), texto(), st.grupo.pais));
    h.el.querySelectorAll("[data-m]").forEach((b) => (b.onclick = () => { mot.value = b.dataset.m; act(); }));
    mot.oninput = act; act();
    const hecho = () => { pago.estado = "rechazado"; pago.motivo = mot.value.trim() || "Rechazado"; pago.revisado = Date.now(); h.cerrar(); guardar("Comprobante rechazado"); };
    $("#rechazarOk", h.el).onclick = hecho;
    wa.onclick = () => setTimeout(hecho, 300);
  }

  /* ---------- Formularios ---------- */
  async function enviarForm(e) {
    const f = e.target.closest("form[data-form]"); if (!f) return;
    e.preventDefault();
    const v = Object.fromEntries(new FormData(f));
    const tipo = f.dataset.form, id = f.dataset.id;
    if (tipo === "pago") {
      const monto = N.r2(v.monto); if (!(monto > 0)) return aviso("Escribe el monto.", "mal");
      st.pagos.push({ id: nuevoId("p"), miembro: id, monto, fecha: hoy, estado: "aprobado", via: v.via, nota: String(v.nota || "").slice(0, 120), comprobante: null, t: Date.now() });
      const e2 = N.estadoMiembro(miembro(id), st.cuotas, st.pagos, hoy, st.grupo.fin);
      guardar(`Pago de ${bs(monto)} guardado · ${e2.alDia ? "queda al día ✓" : "todavía debe " + bs(e2.deuda)}`);
    } else if (tipo === "editar") {
      Object.assign(miembro(id), { nombre: v.nombre.trim().slice(0, 80), cel: v.cel.trim().slice(0, 20), extra: v.extra.trim().slice(0, 60) });
      guardar("Datos guardados");
    } else if (tipo === "nuevo") {
      const id2 = nuevoId("m");
      st.miembros.push({ id: id2, nombre: v.nombre.trim().slice(0, 80), cel: v.cel.replace(/[^\d+]/g, "").slice(0, 20), extra: v.extra.trim().slice(0, 60), enviado: false, alta: hoy });
      await firmarLinks(); guardar("Agregado"); verMiembro(id2);
    } else if (tipo === "cuota") {
      const datos = { concepto: v.concepto.trim().slice(0, 60), monto: N.r2(v.monto), vence: v.vence };
      if (!(datos.monto > 0) || !datos.vence) return aviso("Revisa el monto y la fecha.", "mal");
      const c = st.cuotas.find((x) => x.id === f.dataset.c);
      if (c) Object.assign(c, datos); else st.cuotas.push({ id: nuevoId("c"), ...datos });
      guardar("Cuota guardada");
    } else if (tipo === "gasto") {
      const g = { id: nuevoId("g"), concepto: v.concepto.trim().slice(0, 80), monto: N.r2(v.monto), fecha: v.fecha, detalle: String(v.detalle || "").trim().slice(0, 140), foto: null };
      if (!(g.monto > 0)) return aviso("Escribe el monto.", "mal");
      if (v.foto && v.foto.size) { try { g.foto = await reducir(v.foto, 1000, 0.7); } catch { aviso("La foto no se pudo leer; se guarda sin foto.", "mal"); } }
      st.gastos.push(g); guardar("Gasto guardado");
    } else if (tipo === "ajustes") {
      const g = st.grupo;
      Object.assign(g, { nombre: v.nombre.trim() || g.nombre, gestion: v.gestion.trim(), tesorero: v.tesorero.trim(), celTesorero: v.celTesorero.trim(), pais: v.pais.replace(/\D/g, "") || "591", fin: v.fin || g.fin });
      Object.assign(g.pago, { titular: v.titular.trim(), banco: v.banco.trim() });
      g.mensajes = { link: v.mLink, recordatorio: v.mRec };
      g.eventos = String(v.eventos).split("\n").map((l) => l.trim().match(/^(\d{4}-\d{2}-\d{2})\s+(.+)$/)).filter(Boolean)
        .map((m, i) => ({ id: "e" + (i + 1), fecha: m[1], nombre: m[2].slice(0, 60) }));
      cabecera(); guardar("Ajustes guardados");
    }
  }

  $("#vista").addEventListener("click", accion);
  $("#vista").addEventListener("input", (e) => {
    if (e.target.id !== "buscar") return;
    busca = e.target.value;
    $("#listaMiembros").innerHTML = filtrados().map(filaMiembro).join("") || `<li class="vacio" style="display:block">Nadie con ese nombre.</li>`;
  });
  // Cambios que llegan de afuera: un comparsero subió un comprobante (servidor) o se cambió algo en otra pestaña (ejemplo)
  const recargar = () => { st = D.estado(); calcular(); cabecera(); pintar(); if (abierta) abierta.repintar(); firmarLinks().then(() => { if (abierta) abierta.repintar(); }); };
  if (D.alCambiar) D.alCambiar(recargar); else addEventListener("storage", recargar);

  calcular(); pintar();
  firmarLinks().then(() => { if (abierta) abierta.repintar(); });
})();
