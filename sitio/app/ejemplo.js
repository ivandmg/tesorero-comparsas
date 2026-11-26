/* =========================================================
   SERVIDOR DE EJEMPLO · Tesorero digital
   Hace lo mismo que hará el servidor real (Google Apps Script), pero
   guardando en este navegador. Así el panel del tesorero, la página de
   cada comparsero, las cuentas claras y la puerta funcionan juntos en
   un solo celular para mostrar el producto.

   Comparsa, personas y números de este ejemplo son INVENTADOS.
   Los botones de WhatsApp del ejemplo no llevan número: WhatsApp pregunta
   a quién enviarlo, así nunca le llega un mensaje a un desconocido.
   ========================================================= */
window.Datos = (() => {
  const N = window.Nucleo, F = window.Firma;
  const CFG = { grupo: "demo-jochis", secreto: "demo-tesorero-solo-para-el-ejemplo", ejemplo: true };
  const CLAVE = "tesorero-ejemplo-v1";
  const L = {
    get(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch { /* sin almacenamiento */ } },
  };

  const NOMBRES = [
    "Marcelo Rojas", "Daniela Suárez", "José Luis Vaca", "Valeria Justiniano", "Carlos Añez", "Mariana Paz",
    "Rodrigo Saucedo", "Camila Roca", "Diego Ribera", "Andrea Montero", "Luis Fernando Antelo", "Paola Áñez",
    "Jorge Melgar", "Fernanda Cuéllar", "Miguel Ángel Zabala", "Gabriela Chávez", "Ricardo Moreno", "Natalia Peña",
    "Alejandro Ortiz", "Lucía Barba", "Sergio Hurtado", "Carla Gutiérrez", "Javier Salvatierra", "Silvia Arteaga",
    "Pablo Terrazas", "Verónica Landívar", "Ronald Flores", "Jimena Sandóval", "Óscar Mendoza", "Rocío Parada",
    "Fabián Égüez", "Claudia Rivero", "Mauricio Toledo", "Karen Villarroel", "Gustavo Lijerón", "Patricia Soliz",
    "Hugo Velasco", "Melissa Aguilera", "Iván Coimbra", "Tatiana Rosales",
  ];
  const BLOQUES = ["Bloque bailarines", "Bloque banda", "Bloque reinas", ""];

  // Azar con semilla: el ejemplo sale siempre igual
  function azar(s) { return () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  const MENSAJE_LINK = `Hola {nombre} 👋
Soy {tesorero}, tesorero de *{grupo}*.

Este es tu link personal: ahí ves cuánto pagaste y cuánto debes, el QR para pagar y tu credencial para los precarnavaleros 🎭
{link}

Es solo tuyo, no lo compartas 🙌`;
  const MENSAJE_RECORDATORIO = `Hola {nombre} 👋 te escribe {tesorero}, tesorero de *{grupo}*.

Tienes pendiente *{deuda}* ({detalle}).
Puedes pagar con QR y subir tu comprobante aquí 👇
{link}

Recuerda que para entrar al {evento} hay que estar al día. ¡Gracias! 🎉`;

  function semilla() {
    const T = N.hoyISO(), d = (n) => N.sumarDias(T, n), rnd = azar(2027);
    const grupo = {
      id: CFG.grupo, tipo: "comparsa", ejemplo: true,
      nombre: "Comparsa Los Jochis Fiesteros", gestion: "Carnaval 2027", fin: d(80),
      tesorero: "Marcelo", celTesorero: "", pais: "591",
      pago: { titular: "Tesorería Los Jochis Fiesteros", banco: "Banco de ejemplo", cuenta: "", qr: null },
      eventos: [
        { id: "e1", nombre: "1er precarnavalero", fecha: d(3), lugar: "Local de la comparsa" },
        { id: "e2", nombre: "2do precarnavalero", fecha: d(17), lugar: "Local de la comparsa" },
        { id: "e3", nombre: "Precarnavalero de gala", fecha: d(38), lugar: "Salón de eventos" },
      ],
      mensajes: { link: MENSAJE_LINK, recordatorio: MENSAJE_RECORDATORIO },
      transparencia: { nombres: false },
    };
    const cuotas = [
      { id: "c1", concepto: "Inscripción", monto: 150, vence: d(-50) },
      { id: "c2", concepto: "Cuota 1", monto: 100, vence: d(-35) },
      { id: "c3", concepto: "Cuota 2", monto: 100, vence: d(-12) },
      { id: "c4", concepto: "Polera, sombrero y pañoleta", monto: 180, vence: d(6) },
      { id: "c5", concepto: "Cuota 3", monto: 100, vence: d(20) },
      { id: "c6", concepto: "Cuota 4", monto: 100, vence: d(45) },
    ];
    const miembros = NOMBRES.map((nombre, i) => ({
      id: "j" + String(i + 1).padStart(2, "0") + "abcdefghkmnpqrstuvwxyz"[Math.floor(rnd() * 22)],
      nombre, cel: "7000" + String(1000 + i).slice(-4), extra: BLOQUES[i % 4], enviado: i < 34, alta: d(-55),
    }));
    // Perfiles de pago: 22 al día, 7 deben una cuota, 4 dos, 2 nada, 3 con comprobante por revisar, 2 a medias
    const perfiles = [].concat(Array(6).fill("todo"), Array(16).fill("aldia"), Array(7).fill("debe1"), Array(4).fill("debe2"),
      Array(2).fill("nada"), Array(3).fill("revisar"), Array(2).fill("parcial"));
    for (let i = perfiles.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [perfiles[i], perfiles[j]] = [perfiles[j], perfiles[i]]; }
    perfiles[0] = "aldia"; perfiles[1] = "debe2"; // Marcelo (el tesorero) al día; Daniela debe, para el ejemplo
    const pagos = [];
    let n = 0;
    const pago = (m, monto, cuota, estado = "aprobado", extra = {}) => {
      const dia = Math.min(Math.round(rnd() * 8) - 6, 0);
      pagos.push({ id: "p" + ++n, miembro: m.id, monto, fecha: N.sumarDias(cuota.vence, dia) > T ? T : N.sumarDias(cuota.vence, dia),
        estado, via: rnd() < 0.8 ? "qr" : "efectivo", comprobante: "ejemplo", t: Date.now() - (n * 3600e3), ...extra });
    };
    miembros.forEach((m, i) => {
      const p = perfiles[i];
      const hasta = { todo: 4, aldia: 3, debe1: 2, debe2: 1, nada: 0, revisar: 2, parcial: 2 }[p];
      cuotas.slice(0, hasta).forEach((c) => pago(m, c.monto, c));
      if (p === "revisar") pago(m, 100, { vence: d(-1) }, "revisar", { via: "qr", nota: i % 2 ? "Cuota 2 😅 perdón la demora" : "" });
      if (p === "parcial") pago(m, 50, cuotas[2], "aprobado", { via: "efectivo", nota: "Pagó la mitad en el ensayo" });
    });
    pagos.forEach((p) => { if (p.via === "efectivo") p.comprobante = null; });
    const gastos = [
      { id: "g1", concepto: "Adelanto de la banda", monto: 4000, fecha: d(-30), detalle: "50% del contrato de la banda para los 3 precarnavaleros y el corso" },
      { id: "g2", concepto: "Alquiler del local de ensayos", monto: 600, fecha: d(-20), detalle: "Noviembre" },
      { id: "g3", concepto: "Tela y confección de poleras (adelanto)", monto: 2500, fecha: d(-8), detalle: "40 poleras" },
      { id: "g4", concepto: "Sonido para ensayo", monto: 350, fecha: d(-4), detalle: "" },
    ];
    return { v: 1, grupo, cuotas, miembros, pagos, gastos, recordados: {}, t: Date.now() };
  }

  function estado() {
    let st = L.get(CLAVE);
    if (!st || st.v !== 1) { st = semilla(); L.set(CLAVE, st); }
    return st;
  }
  const escribir = (st) => { st.t = Date.now(); if (!L.set(CLAVE, st)) throw new Error("lleno"); return true; };
  const reiniciar = () => { L.del(CLAVE); L.del("tesorero-puerta-" + CFG.grupo); return estado(); };

  /* Comprobante dibujado para los pagos inventados del ejemplo */
  function dibujarComprobante(p, nombre) {
    const cv = document.createElement("canvas"); cv.width = 540; cv.height = 760;
    const g = cv.getContext("2d");
    g.fillStyle = "#f2f4f7"; g.fillRect(0, 0, 540, 760);
    g.fillStyle = "#1b4f9c"; g.fillRect(0, 0, 540, 120);
    g.fillStyle = "#fff"; g.font = "bold 30px system-ui, sans-serif"; g.fillText("Banco de ejemplo", 32, 70);
    g.font = "18px system-ui, sans-serif"; g.fillText("Comprobante de pago QR", 32, 100);
    g.fillStyle = "#fff"; g.fillRect(28, 150, 484, 560);
    g.fillStyle = "#1f9d55"; g.beginPath(); g.arc(270, 215, 36, 0, 7); g.fill();
    g.strokeStyle = "#fff"; g.lineWidth = 7; g.beginPath(); g.moveTo(252, 216); g.lineTo(266, 230); g.lineTo(290, 202); g.stroke();
    g.fillStyle = "#1d2433"; g.textAlign = "center"; g.font = "bold 24px system-ui, sans-serif"; g.fillText("¡Transferencia exitosa!", 270, 290);
    g.font = "bold 46px system-ui, sans-serif"; g.fillText(N.bs(p.monto), 270, 350);
    g.textAlign = "left"; g.font = "18px system-ui, sans-serif";
    const filas = [["De", nombre || ""], ["Para", "Tesorería Los Jochis Fiesteros"], ["Fecha", p.fecha.split("-").reverse().join("/")],
      ["Glosa", "Cuota comparsa"], ["Nro. de operación", String(48213000 + Number(String(p.id).replace(/\D/g, "")) * 37)]];
    filas.forEach(([a, b], i) => { g.fillStyle = "#6b7385"; g.fillText(a, 56, 410 + i * 54); g.fillStyle = "#1d2433"; g.fillText(b, 56, 432 + i * 54); });
    g.fillStyle = "#c8322e"; g.font = "bold 16px system-ui, sans-serif"; g.textAlign = "center";
    g.fillText("EJEMPLO · NO ES UN COMPROBANTE REAL", 270, 740);
    return cv.toDataURL("image/jpeg", 0.8);
  }
  const imagenes = {};
  function imagenComprobante(p, st = estado()) {
    if (!p.comprobante) return null;
    if (p.comprobante !== "ejemplo") return p.comprobante;
    const m = st.miembros.find((x) => x.id === p.miembro);
    return imagenes[p.id] || (imagenes[p.id] = dibujarComprobante(p, m && m.nombre));
  }

  /* ---------- Lo que hace el servidor para el comparsero (link personal) ---------- */
  const publico = (g) => ({ id: g.id, nombre: g.nombre, gestion: g.gestion, tipo: g.tipo, ejemplo: g.ejemplo, tesorero: g.tesorero, celTesorero: g.celTesorero,
    pais: g.pais, pago: g.pago, eventos: g.eventos, fin: g.fin });
  async function miembro(id, c) {
    if (!(await F.verificarLink(CFG.secreto, CFG.grupo, id, c))) return { ok: false, error: "link" };
    const st = estado(), m = st.miembros.find((x) => x.id === id && !x.baja);
    if (!m) return { ok: false, error: "baja" };
    const e = N.estadoMiembro(m, st.cuotas, st.pagos, N.hoyISO(), st.grupo.fin);
    const pagos = st.pagos.filter((p) => p.miembro === id).sort((a, b) => b.fecha.localeCompare(a.fecha) || b.t - a.t)
      .map((p) => ({ id: p.id, monto: p.monto, fecha: p.fecha, estado: p.estado, via: p.via, motivo: p.motivo || "" }));
    const credencial = e.alDia && e.hasta ? await F.credencial(CFG.secreto, CFG.grupo, id, e.hasta, m.nombre) : null;
    return { ok: true, grupo: publico(st.grupo), miembro: { id, nombre: m.nombre, extra: m.extra }, estado: e, pagos, credencial };
  }
  async function subirComprobante(id, c, { monto, imagen, nota }) {
    if (!(await F.verificarLink(CFG.secreto, CFG.grupo, id, c))) return { ok: false, error: "link" };
    const st = estado();
    if (!st.miembros.some((x) => x.id === id && !x.baja)) return { ok: false, error: "baja" };
    const v = N.r2(monto);
    if (!(v > 0 && v <= 100000)) return { ok: false, error: "monto" };
    if (!/^data:image\/(jpeg|png|webp);base64,/.test(imagen || "")) return { ok: false, error: "imagen" };
    if (st.pagos.filter((p) => p.miembro === id && p.estado === "revisar").length >= 5) return { ok: false, error: "muchos" };
    st.pagos.push({ id: "p" + Date.now().toString(36), miembro: id, monto: v, fecha: N.hoyISO(), estado: "revisar", via: "qr",
      comprobante: imagen, nota: String(nota || "").slice(0, 200), t: Date.now() });
    try { escribir(st); } catch { return { ok: false, error: "lleno" }; }
    return { ok: true };
  }

  /* ---------- Cuentas claras (página para todo el grupo) ---------- */
  function cuentas() {
    const st = estado(), r = N.resumen(st);
    return { ok: true, grupo: publico(st.grupo), resumen: { miembros: r.miembros, alDia: r.alDia, deben: r.deben, recaudado: r.recaudado, gastado: r.gastado,
      caja: r.caja, porCobrar: r.porCobrar, porCuota: r.porCuota.map((x) => ({ concepto: x.cuota.concepto, vence: x.cuota.vence, esperado: x.esperado, cobrado: x.cobrado, completos: x.completos, miembros: x.miembros, vencida: x.vencida })) },
      gastos: st.gastos.slice().sort((a, b) => b.fecha.localeCompare(a.fecha)).map((g) => ({ concepto: g.concepto, monto: g.monto, fecha: g.fecha, detalle: g.detalle || "", foto: !!g.foto })),
      t: st.t };
  }

  /* ---------- Copia para la puerta: quién está al día hoy (sirve sin señal) ---------- */
  function copiaPuerta() {
    const st = estado(), r = N.resumen(st);
    const estados = {};
    st.miembros.forEach((m) => { const e = r.estados[m.id]; estados[m.id] = e ? { nombre: m.nombre, alDia: e.alDia, hasta: e.hasta, deuda: e.deuda } : { nombre: m.nombre, baja: true }; });
    return { ok: true, grupo: publico(st.grupo), estados, t: Date.now() };
  }

  /* Links personales (en el ejemplo los firma esta página; en la versión real, el panel del tesorero con su clave) */
  const firmarLink = (id) => F.firmarLink(CFG.secreto, CFG.grupo, id);
  const config = () => ({ ...CFG });

  // Para el panel: abre la imagen de un comprobante o de un gasto (en el ejemplo ya está en el navegador)
  const imagenAsync = async (ref) => {
    if (ref === "ejemplo") return null;
    return ref || null;
  };
  return { config, estado, escribir, reiniciar, imagenComprobante, imagenAsync, miembro, subirComprobante, cuentas, copiaPuerta, firmarLink };
})();
