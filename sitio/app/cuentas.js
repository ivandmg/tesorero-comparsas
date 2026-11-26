/* =========================================================
   CUENTAS CLARAS · Tesorero digital
   Página para todo el grupo: cuánto se recaudó, en qué se gastó y
   cuánto hay en caja. No muestra cuánto debe cada persona.
   ========================================================= */
(async () => {
  const { $, esc, bs, fecha, hora } = U;
  const P = window.CUENTAS || {};
  let d;
  try { d = await Datos.cuentas(); } catch { d = { ok: false }; }
  if (!d.ok) { $("#app").innerHTML = `<section class="panel centro"><h2>Sin conexión</h2><p class="gris">Vuelve a intentar en un rato.</p></section>`; return; }
  const { grupo: g, resumen: r, gastos } = d;
  const T = Nucleo.TERMINOS[g.tipo] || Nucleo.TERMINOS.comparsa;
  document.title = "Cuentas claras · " + g.nombre;
  $("#grupoNombre").textContent = g.nombre;
  $("#grupoSub").textContent = `Cuentas claras · ${g.gestion || ""}`;
  if (g.ejemplo) $("#cinta").hidden = false;
  const pct = r.miembros ? Math.round((r.alDia / r.miembros) * 100) : 0;
  const maxG = Math.max(1, ...gastos.map((x) => x.monto));

  $("#app").innerHTML = `
    <div class="kpis">
      <div class="kpi verde"><small>Recaudado</small><strong>${bs(r.recaudado)}</strong></div>
      <div class="kpi"><small>Gastado</small><strong>${bs(r.gastado)}</strong></div>
      <div class="kpi verde"><small>En caja</small><strong>${bs(r.caja)}</strong></div>
      <div class="kpi"><small>Al día</small><strong>${pct}%</strong><span class="nota">${r.alDia} de ${r.miembros} ${T.miembros}</span></div>
    </div>
    <section class="panel">
      <h2>Cuotas</h2>
      ${r.porCuota.map((x) => {
        const p = x.esperado ? Math.min(100, (x.cobrado / x.esperado) * 100) : 0;
        return `<div style="display:grid;gap:5px">
          <div class="panel-head"><strong>${esc(x.concepto)}</strong><span class="gris chico">${x.vencida ? "venció" : "vence"} ${fecha(x.vence)}</span></div>
          <div class="barra"><span style="width:${p}%"></span></div>
          <span class="gris chico">${x.completos} de ${x.miembros} pagaron · ${bs(x.cobrado)} de ${bs(x.esperado)}</span></div>`;
      }).join("")}
    </section>
    <section class="panel">
      <h2>En qué se gastó</h2>
      <ul class="lista">${gastos.map((x) => `<li style="grid-template-columns:1fr auto"><span class="t">${esc(x.concepto)}</span><span class="d">${bs(x.monto)}</span>
        <span class="s">${fecha(x.fecha)}${x.detalle ? " · " + esc(x.detalle) : ""}${x.foto ? " · 🧾 con factura" : ""}</span>
        <span class="barra" style="grid-column:1/-1;height:6px"><span style="width:${(x.monto / maxG) * 100}%;background:var(--acento)"></span></span></li>`).join("") || `<li class="vacio" style="display:block">Todavía no hay gastos.</li>`}</ul>
    </section>
    <p class="gris chico centro" style="margin:0">Datos de la tesorería, actualizados ${fecha(new Date(d.t).toISOString().slice(0, 10))} a las ${hora(d.t)}. Lo recaudado cuenta solo los pagos ya revisados por el tesorero. Por respeto, esta página no muestra cuánto debe cada persona: eso lo ve cada uno en su link.</p>
    ${P.vitrina ? `<a class="btn btn-borde btn-ancho" href="${esc(P.vitrina)}">← Volver al ejemplo</a>` : ""}`;
})();
