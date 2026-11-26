/* Vitrina del ejemplo: links a comparseros de muestra (uno al día, uno que debe, uno con comprobante en revisión) */
(async () => {
  const { $, esc, bs } = U;
  const st = Datos.estado(), r = Nucleo.resumen(st);
  const activos = st.miembros.filter((m) => !m.baja);
  const revisar = new Set(st.pagos.filter((p) => p.estado === "revisar").map((p) => p.miembro));
  const alDia = activos.find((m) => r.estados[m.id].alDia);
  const debe = activos.find((m) => !r.estados[m.id].alDia && !revisar.has(m.id));
  const enRev = activos.find((m) => revisar.has(m.id));
  const link = async (m) => `ejemplo/m/?id=${m.id}&c=${await Datos.firmarLink(m.id)}`;
  const casos = [];
  if (alDia) casos.push([alDia, "Al día", "btn-primario"]);
  if (debe) casos.push([debe, "Debe " + bs(r.estados[debe.id].deuda), "btn-borde"]);
  if (enRev) casos.push([enRev, "Pago en revisión", "btn-borde"]);
  const html = [];
  for (const [m, t, c] of casos) html.push(`<a class="btn ${c} btn-sm" href="${esc(await link(m))}">${esc(m.nombre.split(" ")[0])} · ${esc(t)}</a>`);
  $("#ejemplosMiembro").innerHTML = html.join("");
  if (debe) $("#nombreDebe").innerHTML = `<a href="${esc(await link(debe))}">${esc(debe.nombre)}</a> (debe ${bs(r.estados[debe.id].deuda)})`;
  $("#reiniciar").onclick = () => { if (confirm("¿Volver a los datos inventados del inicio?")) { Datos.reiniciar(); location.reload(); } };
})();
