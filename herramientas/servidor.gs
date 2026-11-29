/**
 * SERVIDOR DE LA COMPARSA · Tesorero digital (Google Apps Script, gratis)
 * ------------------------------------------------------------------
 * Guarda miembros, cuotas, pagos y gastos en esta hoja de Google, y los
 * comprobantes en una carpeta privada de tu Google Drive. Un servidor por comparsa.
 *
 * INSTALACIÓN (5 minutos, una vez por comparsa):
 *  1. Entra a sheets.new con la cuenta de Google donde quieras guardar todo.
 *     Ponle a la hoja el nombre de la comparsa.
 *  2. Menú Extensiones → Apps Script. Borra lo que aparece, pega TODO este archivo y guarda (💾).
 *  3. Botón Implementar → Nueva implementación → ⚙️ tipo "Aplicación web".
 *       Ejecutar como: Yo   ·   Quién tiene acceso: Cualquier persona
 *     Toca Implementar y acepta los permisos (Google pide acceso a Hojas de cálculo y Drive;
 *     si dice "Google no verificó esta app": Configuración avanzada → Ir a … (no seguro) → Permitir).
 *  4. Copia la "URL de la aplicación web" (termina en /exec) y conéctala con:
 *       python3 herramientas/conectar_servidor.py <carpeta> <url>
 *
 * Si después cambias este código: Implementar → Administrar implementaciones → ✏️ → Versión: Nueva → Implementar
 * (así la URL sigue siendo la misma).
 *
 * LA HOJA ES DE SEGUIMIENTO: todo se maneja desde el panel del tesorero. No edites las pestañas a mano.
 */

/* @@CONFIG@@ */

/* ---------------- Núcleo (el mismo cálculo que usa la página) ---------------- */
/* @@NUCLEO@@ */
const N = globalThis.Nucleo;

/* ---------------- Hojas ---------------- */
const HOJAS = {
  Miembros: ["ID", "Nombre", "Celular", "Grupo o bloque", "Factor", "Link enviado", "Baja", "Alta"],
  Cuotas: ["ID", "Concepto", "Monto", "Vence", "Solo para (IDs)"],
  Pagos: ["ID", "Miembro (ID)", "Nombre", "Monto", "Fecha", "Estado", "Vía", "Nota", "Motivo", "Comprobante (Drive)", "Creado", "Revisado"],
  Gastos: ["ID", "Concepto", "Monto", "Fecha", "Detalle", "Foto (Drive)"],
};
const ID_OK = /^[a-z0-9]{2,12}$/;
const FECHA_OK = /^\d{4}-\d{2}-\d{2}$/;

function libro() { return SpreadsheetApp.getActiveSpreadsheet(); }
function hoja(nombre) {
  const l = libro();
  let h = l.getSheetByName(nombre);
  if (!h) {
    const vacia = l.getSheets().length === 1 && l.getSheets()[0].getLastRow() === 0 && !l.getSheetByName("Miembros");
    h = vacia ? l.getSheets()[0].setName(nombre) : l.insertSheet(nombre);
    const cols = HOJAS[nombre];
    h.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight("bold").setBackground("#00843d").setFontColor("#ffffff");
    h.setFrozenRows(1);
    h.getRange("A:Z").setNumberFormat("@"); // todo como texto: Sheets no convierte fechas ni celulares
    const p = h.protect().setDescription("Esta hoja se maneja desde el panel del tesorero");
    p.setWarningOnly(true);
  }
  return h;
}
function filas(nombre) {
  const h = hoja(nombre), n = h.getLastRow();
  return n < 2 ? [] : h.getRange(2, 1, n - 1, HOJAS[nombre].length).getValues();
}
function celda(t, max) {
  const v = String(t == null ? "" : t).slice(0, max || 300);
  return /^[=+\-@\t\r]/.test(v) ? "'" + v : v;
}
const txt = (v) => String(v == null ? "" : v).replace(/^'/, "");
// Sheets convierte "2026-12-05" en fecha y "76000001" en número: aquí se vuelve a texto
function fechaTxt(v) {
  if (v instanceof Date && !isNaN(v)) return Utilities.formatDate(v, libro().getSpreadsheetTimeZone(), "yyyy-MM-dd");
  const t = txt(v).trim(), m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); // por si alguien la escribió a mano (dd/mm/aaaa)
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : t.slice(0, 10);
}
const num = (v) => N.r2(Number(String(v).replace(",", ".")) || 0);
const si = (v) => v === true || v === "Sí" || v === "TRUE";

/* Filas ↔ objetos */
const aMiembro = (f) => ({ id: txt(f[0]), nombre: txt(f[1]), cel: txt(f[2]), extra: txt(f[3]), factor: f[4] === "" ? 1 : num(f[4]) || 1, enviado: si(f[5]), baja: si(f[6]), alta: fechaTxt(f[7]) });
const deMiembro = (m) => [m.id, celda(m.nombre, 80), celda(m.cel, 20), celda(m.extra, 60), String(m.factor == null ? 1 : m.factor), m.enviado ? "Sí" : "No", m.baja ? "Sí" : "No", m.alta || ""];
const aCuota = (f) => ({ id: txt(f[0]), concepto: txt(f[1]), monto: num(f[2]), vence: fechaTxt(f[3]), para: txt(f[4]) ? txt(f[4]).split(/[\s,]+/).filter(Boolean) : undefined });
const deCuota = (c) => [c.id, celda(c.concepto, 60), String(c.monto), c.vence, (c.para || []).join(" ")];
const aPago = (f) => ({ id: txt(f[0]), miembro: txt(f[1]), monto: num(f[3]), fecha: fechaTxt(f[4]), estado: txt(f[5]), via: txt(f[6]), nota: txt(f[7]), motivo: txt(f[8]), comprobante: txt(f[9]) || null, t: Number(f[10]) || 0, revisado: Number(f[11]) || 0 });
const dePago = (p, nombre) => [p.id, p.miembro, celda(nombre, 80), String(p.monto), p.fecha, p.estado, p.via, celda(p.nota, 200), celda(p.motivo, 120), p.comprobante || "", String(p.t || Date.now()), p.revisado ? String(p.revisado) : ""];
const aGasto = (f) => ({ id: txt(f[0]), concepto: txt(f[1]), monto: num(f[2]), fecha: fechaTxt(f[3]), detalle: txt(f[4]), foto: txt(f[5]) || null });
const deGasto = (g) => [g.id, celda(g.concepto, 80), String(g.monto), g.fecha, celda(g.detalle, 140), g.foto || ""];

function guardarFila(nombre, id, valores) {
  const h = hoja(nombre), n = h.getLastRow();
  if (n >= 2) {
    const ids = h.getRange(2, 1, n - 1, 1).getValues();
    for (let i = 0; i < ids.length; i++) if (txt(ids[i][0]) === id) { h.getRange(i + 2, 1, 1, valores.length).setValues([valores]); return; }
  }
  h.appendRow(valores);
}
function borrarFila(nombre, id) {
  const h = hoja(nombre), n = h.getLastRow();
  if (n < 2) return null;
  const v = h.getRange(2, 1, n - 1, HOJAS[nombre].length).getValues();
  for (let i = 0; i < v.length; i++) if (txt(v[i][0]) === id) { h.deleteRow(i + 2); return v[i]; }
  return null;
}

/* ---------------- Ajustes de la comparsa (propiedades del script) ---------------- */
const props = () => PropertiesService.getScriptProperties();
function grupo() {
  let g = null;
  try { g = JSON.parse(props().getProperty("grupo") || "null"); } catch (e) {}
  return g || JSON.parse(JSON.stringify(INICIAL.grupo));
}
function recordados() { try { return JSON.parse(props().getProperty("recordados") || "{}"); } catch (e) { return {}; } }

/* Primera vez: crea las pestañas con las cuotas iniciales */
function preparar() {
  if (props().getProperty("listo")) return;
  hoja("Miembros"); hoja("Cuotas"); hoja("Pagos"); hoja("Gastos");
  if (!filas("Cuotas").length) INICIAL.cuotas.forEach((c) => hoja("Cuotas").appendRow(deCuota(c)));
  INICIAL.miembros.forEach((m) => hoja("Miembros").appendRow(deMiembro(m)));
  props().setProperty("grupo", JSON.stringify(INICIAL.grupo));
  props().setProperty("listo", "1");
}
function leer() {
  preparar();
  return { grupo: grupo(), miembros: filas("Miembros").map(aMiembro).filter((m) => m.id), cuotas: filas("Cuotas").map(aCuota).filter((c) => c.id && FECHA_OK.test(c.vence)),
    pagos: filas("Pagos").map(aPago).filter((p) => p.id), gastos: filas("Gastos").map(aGasto).filter((g) => g.id), recordados: recordados() };
}

/* ---------------- Drive: carpeta privada de comprobantes ---------------- */
function carpeta() {
  const id = props().getProperty("carpeta");
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  const c = DriveApp.createFolder("Comprobantes · " + grupo().nombre);
  props().setProperty("carpeta", c.getId());
  return c;
}
function esImagen(b) {
  const u = (i) => (b[i] + 256) % 256;
  if (b.length < 12) return false;
  if (u(0) === 0xFF && u(1) === 0xD8 && u(2) === 0xFF) return true;
  if (u(0) === 0x89 && u(1) === 0x50 && u(2) === 0x4E && u(3) === 0x47) return true;
  return u(0) === 0x52 && u(1) === 0x49 && u(2) === 0x46 && u(3) === 0x46 && u(8) === 0x57 && u(9) === 0x45 && u(10) === 0x42 && u(11) === 0x50;
}
function guardarImagen(dataUrl, nombre) {
  const m = String(dataUrl || "").match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
  if (!m) return null;
  const bytes = Utilities.base64Decode(m[2]);
  if (bytes.length > 6 * 1024 * 1024 || !esImagen(bytes)) return null;
  return carpeta().createFile(Utilities.newBlob(bytes, m[1], nombre)).getId(); // privado: solo tu cuenta lo ve
}
function leerImagen(id) {
  if (!id) return null;
  try {
    const f = DriveApp.getFileById(id);
    const padres = f.getParents(); let dentro = false;
    while (padres.hasNext()) if (padres.next().getId() === carpeta().getId()) dentro = true;
    if (!dentro) return null;
    const b = f.getBlob();
    return "data:" + b.getContentType() + ";base64," + Utilities.base64Encode(b.getBytes());
  } catch (e) { return null; }
}
const nombreArchivo = (quien, que) => `${String(quien || "").replace(/[\\/:*?"<>|]/g, " ").slice(0, 50)} · ${que} · ${Utilities.formatDate(new Date(), "America/La_Paz", "yyyy-MM-dd HH.mm.ss")}.jpg`;

/* ---------------- Firmas (iguales a app/firma.js) ---------------- */
function hmacHex(texto, bytes) {
  return Utilities.computeHmacSha256Signature(texto, SECRETO, Utilities.Charset.UTF_8).slice(0, bytes)
    .map((b) => ((b + 256) % 256).toString(16).padStart(2, "0")).join("");
}
const limpiarF = (t) => String(t == null ? "" : t).replace(/\|/g, "/").replace(/\s+/g, " ").trim();
const normF = (t) => String(t == null ? "" : t).toUpperCase().replace(/[^A-Z0-9]/g, "");
const linkValido = (id, c) => ID_OK.test(String(id || "")) && hmacHex(["link", GRUPO, id].join("|"), 6) === String(c || "").toLowerCase();
function credencial(id, hasta, nombre) {
  const c = hmacHex(["cred", GRUPO, id, hasta, limpiarF(nombre)].join("|"), 6);
  const k = hmacHex(["credcorto", GRUPO, normF(id), hasta.replace(/-/g, "").slice(2)].join("|"), 4).toUpperCase();
  return { hasta, qr: ["TESORERO1", GRUPO, id, hasta, c, limpiarF(nombre)].join("|"), codigo: [normF(id), hasta.replace(/-/g, "").slice(2), k].join("-") };
}

/* ---------------- Respuestas ---------------- */
function json(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
const hoyBo = () => Utilities.formatDate(new Date(), "America/La_Paz", "yyyy-MM-dd");
const vencido = () => VENCE && hoyBo() > VENCE;
function publico(g, conQr) {
  return { id: GRUPO, nombre: g.nombre, gestion: g.gestion, tipo: g.tipo, tesorero: g.tesorero, celTesorero: g.celTesorero, pais: g.pais,
    pago: { titular: g.pago.titular, banco: g.pago.banco, qr: conQr && g.pago.qrArchivo ? leerImagen(g.pago.qrArchivo) : null }, eventos: g.eventos, fin: g.fin };
}
function paraPanel(st) {
  const g = JSON.parse(JSON.stringify(st.grupo));
  g.id = GRUPO;
  g.pago.qr = g.pago.qrArchivo ? leerImagen(g.pago.qrArchivo) : null;
  delete g.pago.qrArchivo;
  return { v: 1, grupo: g, miembros: st.miembros, cuotas: st.cuotas, pagos: st.pagos, gastos: st.gastos, recordados: st.recordados, t: Date.now(), vence: VENCE };
}

/* ---------------- Cambios del panel del tesorero ---------------- */
function aplicar(ops) {
  const st = leer();
  const nombreDe = (id) => { const m = st.miembros.find((x) => x.id === id); return m ? m.nombre : ""; };
  (ops || []).slice(0, 500).forEach((o) => {
    const d = o.d || {};
    if (o.tipo === "miembro" && ID_OK.test(d.id) && String(d.nombre || "").trim()) {
      const m = { id: d.id, nombre: String(d.nombre).trim(), cel: String(d.cel || ""), extra: String(d.extra || ""), factor: num(d.factor == null ? 1 : d.factor) || 1, enviado: !!d.enviado, baja: !!d.baja, alta: FECHA_OK.test(d.alta) ? d.alta : hoyBo() };
      guardarFila("Miembros", m.id, deMiembro(m));
      const i = st.miembros.findIndex((x) => x.id === m.id); if (i >= 0) st.miembros[i] = m; else st.miembros.push(m);
    } else if (o.tipo === "cuota" && ID_OK.test(d.id) && FECHA_OK.test(d.vence) && num(d.monto) > 0) {
      guardarFila("Cuotas", d.id, deCuota({ id: d.id, concepto: String(d.concepto || "Cuota"), monto: num(d.monto), vence: d.vence, para: Array.isArray(d.para) ? d.para.filter((x) => ID_OK.test(x)) : [] }));
    } else if (o.tipo === "borrarCuota" && ID_OK.test(o.id)) {
      borrarFila("Cuotas", o.id);
    } else if (o.tipo === "pago" && ID_OK.test(d.id) && ID_OK.test(d.miembro) && num(d.monto) > 0) {
      const previo = st.pagos.find((x) => x.id === d.id);
      const p = { id: d.id, miembro: d.miembro, monto: num(d.monto), fecha: FECHA_OK.test(d.fecha) ? d.fecha : hoyBo(),
        estado: ["aprobado", "rechazado", "revisar"].includes(d.estado) ? d.estado : "aprobado", via: ["qr", "efectivo", "transferencia"].includes(d.via) ? d.via : "efectivo",
        nota: String(d.nota || ""), motivo: String(d.motivo || ""), comprobante: previo ? previo.comprobante : null, t: previo ? previo.t : Date.now(), revisado: Number(d.revisado) || 0 };
      guardarFila("Pagos", p.id, dePago(p, nombreDe(p.miembro)));
    } else if (o.tipo === "gasto" && ID_OK.test(d.id) && num(d.monto) > 0) {
      const previo = st.gastos.find((x) => x.id === d.id);
      let foto = previo ? previo.foto : null;
      if (o.foto) foto = guardarImagen(o.foto, nombreArchivo(d.concepto, "gasto")) || foto;
      guardarFila("Gastos", d.id, deGasto({ id: d.id, concepto: String(d.concepto || ""), monto: num(d.monto), fecha: FECHA_OK.test(d.fecha) ? d.fecha : hoyBo(), detalle: String(d.detalle || ""), foto }));
    } else if (o.tipo === "borrarGasto" && ID_OK.test(o.id)) {
      const f = borrarFila("Gastos", o.id);
      if (f && f[5]) { try { DriveApp.getFileById(txt(f[5])).setTrashed(true); } catch (e) {} }
    } else if (o.tipo === "grupo") {
      const g = grupo();
      const s = (v, max) => String(v == null ? "" : v).slice(0, max);
      if (d.nombre) g.nombre = s(d.nombre, 80);
      ["tesorero", "celTesorero", "pais", "gestion"].forEach((k) => { if (k in d) g[k] = s(d[k], 60); });
      if (FECHA_OK.test(d.fin)) g.fin = d.fin;
      if (d.pago) { g.pago.titular = s(d.pago.titular, 80); g.pago.banco = s(d.pago.banco, 40); }
      if (d.mensajes) g.mensajes = { link: s(d.mensajes.link, 3000), recordatorio: s(d.mensajes.recordatorio, 3000) };
      if (Array.isArray(d.eventos)) g.eventos = d.eventos.filter((e) => e && FECHA_OK.test(e.fecha)).slice(0, 30).map((e, i) => ({ id: "e" + (i + 1), fecha: e.fecha, nombre: s(e.nombre, 60), lugar: s(e.lugar, 80) }));
      props().setProperty("grupo", JSON.stringify(g));
    } else if (o.tipo === "qr") {
      const g = grupo();
      if (g.pago.qrArchivo) { try { DriveApp.getFileById(g.pago.qrArchivo).setTrashed(true); } catch (e) {} }
      g.pago.qrArchivo = o.imagen ? guardarImagen(o.imagen, "QR de cobro") : null;
      props().setProperty("grupo", JSON.stringify(g));
    } else if (o.tipo === "recordado" && ID_OK.test(o.id)) {
      const r = recordados(); r[o.id] = String(o.t || new Date().toISOString()).slice(0, 30); props().setProperty("recordados", JSON.stringify(r));
    }
  });
}

/* ---------------- Entrada ---------------- */
function doGet(e) { return atender((e && e.parameter) || {}); }
function doPost(e) {
  let d = {};
  try { d = JSON.parse((e && e.postData && e.postData.contents) || "{}"); } catch (err) { return json({ ok: false, error: "json" }); }
  return atender(d);
}
function atender(d) {
  const lectura = ["estado", "miembro", "cuentas", "puerta", "imagen"].includes(d.accion);
  const bloqueo = LockService.getScriptLock();
  try {
    if (!lectura) bloqueo.waitLock(20000);
    const hoy = hoyBo();
    switch (d.accion) {
      case "estado":
        if (d.clave !== CLAVE_TESORERO) return json({ ok: false, error: "clave" });
        return json({ ok: true, estado: paraPanel(leer()) });
      case "guardar":
        if (d.clave !== CLAVE_TESORERO) return json({ ok: false, error: "clave" });
        if (vencido()) return json({ ok: false, error: "vencido" });
        aplicar(d.ops);
        return json({ ok: true, estado: paraPanel(leer()) });
      case "imagen":
        if (d.clave !== CLAVE_TESORERO) return json({ ok: false, error: "clave" });
        return json({ ok: true, imagen: leerImagen(String(d.archivo || "")) });
      case "miembro": {
        if (!linkValido(d.id, d.c)) return json({ ok: false, error: "link" });
        const st = leer(), m = st.miembros.find((x) => x.id === d.id && !x.baja);
        if (!m) return json({ ok: false, error: "baja" });
        const e2 = N.estadoMiembro(m, st.cuotas, st.pagos, hoy, st.grupo.fin);
        const pagos = st.pagos.filter((p) => p.miembro === m.id).sort((a, b) => b.fecha.localeCompare(a.fecha) || b.t - a.t)
          .map((p) => ({ id: p.id, monto: p.monto, fecha: p.fecha, estado: p.estado, via: p.via, motivo: p.motivo }));
        return json({ ok: true, grupo: publico(st.grupo, true), miembro: { id: m.id, nombre: m.nombre, extra: m.extra }, estado: e2, pagos,
          credencial: e2.alDia && e2.hasta && !vencido() ? credencial(m.id, e2.hasta, m.nombre) : null });
      }
      case "subir": {
        if (!linkValido(d.id, d.c)) return json({ ok: false, error: "link" });
        if (vencido()) return json({ ok: false, error: "vencido" });
        const st = leer(), m = st.miembros.find((x) => x.id === d.id && !x.baja);
        if (!m) return json({ ok: false, error: "baja" });
        const monto = num(d.monto);
        if (!(monto > 0 && monto <= 100000)) return json({ ok: false, error: "monto" });
        if (st.pagos.filter((p) => p.miembro === m.id && p.estado === "revisar").length >= 5) return json({ ok: false, error: "muchos" });
        const archivo = guardarImagen(d.imagen, nombreArchivo(m.nombre, "comprobante " + N.bs(monto)));
        if (!archivo) return json({ ok: false, error: "imagen" });
        const p = { id: "p" + Date.now().toString(36).slice(-6) + Math.floor(Math.random() * 1296).toString(36), miembro: m.id, monto, fecha: hoy, estado: "revisar", via: "qr",
          nota: String(d.nota || "").slice(0, 200), motivo: "", comprobante: archivo, t: Date.now(), revisado: 0 };
        hoja("Pagos").appendRow(dePago(p, m.nombre));
        return json({ ok: true });
      }
      case "cuentas": {
        const st = leer(), r = N.resumen(st, hoy);
        return json({ ok: true, grupo: publico(st.grupo, false), t: Date.now(),
          resumen: { miembros: r.miembros, alDia: r.alDia, deben: r.deben, recaudado: r.recaudado, gastado: r.gastado, caja: r.caja, porCobrar: r.porCobrar,
            porCuota: r.porCuota.map((x) => ({ concepto: x.cuota.concepto, vence: x.cuota.vence, esperado: x.esperado, cobrado: x.cobrado, completos: x.completos, miembros: x.miembros, vencida: x.vencida })) },
          gastos: st.gastos.slice().sort((a, b) => b.fecha.localeCompare(a.fecha)).map((g) => ({ concepto: g.concepto, monto: g.monto, fecha: g.fecha, detalle: g.detalle, foto: !!g.foto })) });
      }
      case "puerta": {
        if (d.clave !== CLAVE_PUERTA) return json({ ok: false, error: "clave" });
        const st = leer(), r = N.resumen(st, hoy), estados = {};
        st.miembros.forEach((m) => { const e2 = r.estados[m.id]; estados[m.id] = e2 ? { nombre: m.nombre, alDia: e2.alDia && !vencido(), hasta: e2.hasta } : { nombre: m.nombre, baja: true }; });
        return json({ ok: true, grupo: publico(st.grupo, false), estados, t: Date.now() });
      }
    }
    return json({ ok: false, error: "accion" });
  } catch (err) {
    console.error(err);
    return json({ ok: false, error: "servidor" });
  } finally {
    if (!lectura) bloqueo.releaseLock();
  }
}
