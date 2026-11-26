/* =========================================================
   DATOS DESDE EL SERVIDOR DE GOOGLE · Tesorero digital
   La misma forma que ejemplo.js, pero guardando en el servidor de la
   comparsa (Google Apps Script). El panel del tesorero trabaja sobre una
   copia en este navegador: cada cambio se envía al servidor en segundo
   plano y, si se corta internet, se envía al volver.
   window.SERVIDOR = { base, grupo, secreto?, clave? (panel), clavePuerta? (puerta), info? }
   ========================================================= */
window.Datos = (() => {
  const C = window.SERVIDOR || {};
  const N = window.Nucleo, F = window.Firma;
  const LLAVE = "tesorero-" + C.grupo;
  const copia = (o) => JSON.parse(JSON.stringify(o));
  const L = {
    get(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  };

  async function pedir(datos, intentos = 2) {
    for (let i = 0; ; i++) {
      try {
        const r = await fetch(C.base, { method: "POST", body: JSON.stringify(datos), redirect: "follow" });
        return await r.json();
      } catch (e) { if (i >= intentos - 1) throw e; await new Promise((ok) => setTimeout(ok, 800)); }
    }
  }

  /* ---------- Panel del tesorero ---------- */
  let st = null, base = null, enviado = null, enviando = false, otra = false, tEnvio;
  const oyentes = [], oyentesNube = [];
  const avisar = () => oyentes.forEach((f) => { try { f(); } catch (e) { console.error(e); } });
  const nube = (e) => oyentesNube.forEach((f) => f(e));
  const guardarLocal = () => L.set(LLAVE + "-panel", { st, base });

  async function iniciar() {
    const g = L.get(LLAVE + "-panel");
    if (g && g.st) { st = g.st; base = g.base || copia(g.st); }
    try {
      const r = await pedir({ accion: "estado", clave: C.clave });
      if (!r.ok) throw new Error(r.error);
      recibir(r.estado);
    } catch (e) {
      if (!st) throw e;
      nube("error");
    }
    setInterval(() => { if (!document.hidden) refrescar(); }, 30000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) refrescar(); });
    addEventListener("online", () => programar(100));
    if (diferencias(base, st).length) programar(300);
  }
  async function refrescar() {
    if (enviando || diferencias(base, st).length) return;
    try { const r = await pedir({ accion: "estado", clave: C.clave }); if (r.ok) { recibir(r.estado); avisar(); } } catch { /* sin señal */ }
  }
  // Lo que llega del servidor, sin perder lo que el tesorero cambió mientras tanto
  function recibir(servidor, desde) {
    const pendientes = st ? diferencias(desde || base, st) : [];
    base = copia(servidor);
    st = copia(servidor);
    aplicar(st, pendientes);
    guardarLocal();
    if (pendientes.length) programar(500);
  }

  const estado = () => st;
  function escribir(nuevo) {
    st = nuevo;
    if (!guardarLocal()) throw new Error("lleno");
    programar();
    return true;
  }
  function programar(ms = 900) { clearTimeout(tEnvio); tEnvio = setTimeout(enviar, ms); }
  async function enviar() {
    if (enviando) { otra = true; return; }
    const ops = diferencias(base, st);
    if (!ops.length) { nube("ok"); return; }
    if (!navigator.onLine) { nube("error"); return; }
    enviando = true; nube("guardando");
    enviado = copia(st);
    try {
      const r = await pedir({ accion: "guardar", clave: C.clave, ops });
      if (!r.ok) throw new Error(r.error);
      recibir(r.estado, enviado);
      avisar();
      nube(diferencias(base, st).length ? "guardando" : "ok");
    } catch (e) {
      nube(e && e.message === "vencido" ? "vencido" : "error");
      if (!(e && e.message === "vencido")) programar(15000);
    }
    enviando = false;
    if (otra) { otra = false; programar(200); }
  }

  /* ---------- Diferencias entre lo guardado en el servidor y lo de este navegador ---------- */
  const CAMPOS = {
    miembros: ["nombre", "cel", "extra", "factor", "enviado", "baja", "alta"],
    cuotas: ["concepto", "monto", "vence", "para"],
    pagos: ["miembro", "monto", "fecha", "estado", "via", "nota", "motivo", "revisado"],
    gastos: ["concepto", "monto", "fecha", "detalle"],
  };
  const firma = (x, campos) => JSON.stringify(campos.map((k) => (x[k] == null ? "" : x[k])));
  const datos = (x, campos) => { const o = { id: x.id }; campos.forEach((k) => (o[k] = x[k])); return o; };
  function diferencias(a, b) {
    if (!a || !b) return [];
    const ops = [];
    const tipo = { miembros: "miembro", cuotas: "cuota", pagos: "pago", gastos: "gasto" };
    Object.keys(CAMPOS).forEach((lista) => {
      const antes = {}; (a[lista] || []).forEach((x) => (antes[x.id] = x));
      const ahora = new Set();
      (b[lista] || []).forEach((x) => {
        ahora.add(x.id);
        const nuevaFoto = lista === "gastos" && x.foto && String(x.foto).startsWith("data:") && (!antes[x.id] || antes[x.id].foto !== x.foto);
        if (!antes[x.id] || firma(antes[x.id], CAMPOS[lista]) !== firma(x, CAMPOS[lista]) || nuevaFoto) {
          const op = { tipo: tipo[lista], d: datos(x, CAMPOS[lista]) };
          if (nuevaFoto) op.foto = x.foto;
          ops.push(op);
        }
      });
      if (lista === "cuotas" || lista === "gastos") Object.keys(antes).forEach((id) => { if (!ahora.has(id)) ops.push({ tipo: lista === "cuotas" ? "borrarCuota" : "borrarGasto", id }); });
    });
    const ga = a.grupo || {}, gb = b.grupo || {};
    const sinQr = (g) => JSON.stringify({ nombre: g.nombre, gestion: g.gestion, tesorero: g.tesorero, celTesorero: g.celTesorero, pais: g.pais, fin: g.fin,
      pago: { titular: (g.pago || {}).titular, banco: (g.pago || {}).banco }, mensajes: g.mensajes, eventos: g.eventos });
    if (sinQr(ga) !== sinQr(gb)) ops.push({ tipo: "grupo", d: JSON.parse(sinQr(gb)) });
    if (((ga.pago || {}).qr || null) !== ((gb.pago || {}).qr || null)) ops.push({ tipo: "qr", imagen: (gb.pago || {}).qr || null });
    Object.keys(b.recordados || {}).forEach((id) => { if ((a.recordados || {})[id] !== b.recordados[id]) ops.push({ tipo: "recordado", id, t: b.recordados[id] }); });
    return ops;
  }
  // Aplica cambios pendientes sobre lo que llegó del servidor (misma idea que el servidor)
  function aplicar(s, ops) {
    const lista = { miembro: "miembros", cuota: "cuotas", pago: "pagos", gasto: "gastos" };
    ops.forEach((o) => {
      if (lista[o.tipo]) {
        const l = s[lista[o.tipo]], i = l.findIndex((x) => x.id === o.d.id);
        const nuevo = { ...(i >= 0 ? l[i] : {}), ...o.d };
        if (o.foto) nuevo.foto = o.foto;
        if (i >= 0) l[i] = nuevo; else l.push(nuevo);
      } else if (o.tipo === "borrarCuota") s.cuotas = s.cuotas.filter((x) => x.id !== o.id);
      else if (o.tipo === "borrarGasto") s.gastos = s.gastos.filter((x) => x.id !== o.id);
      else if (o.tipo === "grupo") { const qr = s.grupo.pago.qr; Object.assign(s.grupo, o.d); s.grupo.pago = { ...o.d.pago, qr }; }
      else if (o.tipo === "qr") s.grupo.pago.qr = o.imagen;
      else if (o.tipo === "recordado") s.recordados[o.id] = o.t;
    });
  }

  /* ---------- Imágenes privadas (comprobantes y fotos de gastos) ---------- */
  const imagenes = {}, pidiendo = {};
  const CARGANDO = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400"><rect width="300" height="400" fill="#eef1ec"/><text x="150" y="205" font-family="sans-serif" font-size="22" text-anchor="middle" fill="#5b685f">Cargando…</text></svg>');
  function imagenAsync(ref) {
    if (!ref) return Promise.resolve(null);
    if (String(ref).startsWith("data:")) return Promise.resolve(ref);
    if (imagenes[ref]) return Promise.resolve(imagenes[ref]);
    if (!pidiendo[ref]) pidiendo[ref] = pedir({ accion: "imagen", clave: C.clave, archivo: ref }).then((r) => {
      delete pidiendo[ref];
      if (r.ok && r.imagen) { imagenes[ref] = r.imagen; return r.imagen; }
      return null;
    }).catch(() => { delete pidiendo[ref]; return null; });
    return pidiendo[ref];
  }
  function imagenComprobante(p) {
    if (!p || !p.comprobante) return null;
    const ref = p.comprobante;
    if (String(ref).startsWith("data:")) return ref;
    if (imagenes[ref]) return imagenes[ref];
    imagenAsync(ref).then((x) => { if (x) avisar(); });
    return CARGANDO;
  }

  /* ---------- Página del comparsero, cuentas claras y puerta ---------- */
  const miembro = (id, c) => pedir({ accion: "miembro", id, c });
  const subirComprobante = (id, c, { monto, imagen, nota }) => pedir({ accion: "subir", id, c, monto, imagen, nota }, 1);
  const cuentas = () => pedir({ accion: "cuentas" });
  async function copiaPuerta() {
    const r = await pedir({ accion: "puerta", clave: C.clavePuerta });
    if (!r.ok) throw new Error(r.error);
    return r;
  }

  const firmarLink = (id) => F.firmarLink(C.secreto, C.grupo, id);
  const config = () => ({ grupo: C.grupo, secreto: C.secreto, info: C.info || null });
  const alCambiar = (f) => oyentes.push(f);
  const alEstadoNube = (f) => oyentesNube.push(f);

  return { real: true, iniciar, estado, escribir, imagenComprobante, imagenAsync, miembro, subirComprobante, cuentas, copiaPuerta, firmarLink, config, alCambiar, alEstadoNube, diferencias, aplicar };
})();
