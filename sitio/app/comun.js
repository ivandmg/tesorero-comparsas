/* =========================================================
   UTILIDADES COMUNES · Tesorero digital
   ========================================================= */
window.U = (() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const bs = (n) => Nucleo.bs(n);

  function aFecha(iso) { const [y, m, d] = String(iso).split("-").map(Number); return new Date(y, m - 1, d); }
  const fecha = (iso) => (iso ? aFecha(iso).toLocaleDateString("es-BO", { day: "numeric", month: "short" }).replace(".", "") : "");
  const fechaLarga = (iso) => (iso ? aFecha(iso).toLocaleDateString("es-BO", { weekday: "long", day: "numeric", month: "long" }) : "");
  const hora = (t) => new Date(t).toLocaleTimeString("es-BO", { hour: "2-digit", minute: "2-digit" });
  function cuando(iso, hoy = Nucleo.hoyISO()) {
    const dias = Math.round((aFecha(iso) - aFecha(hoy)) / 864e5);
    if (dias === 0) return "hoy";
    if (dias === 1) return "mañana";
    if (dias === -1) return "ayer";
    return dias > 0 ? `en ${dias} días` : `hace ${-dias} días`;
  }

  /* Aviso corto abajo de la pantalla */
  let tAviso;
  function aviso(texto, tipo = "") {
    let el = $("#aviso-flotante");
    if (!el) { el = document.createElement("div"); el.id = "aviso-flotante"; el.setAttribute("role", "status"); document.body.appendChild(el); }
    el.textContent = texto; el.className = "aviso-flotante on " + tipo;
    clearTimeout(tAviso); tAviso = setTimeout(() => (el.className = "aviso-flotante"), 2600);
  }

  /* Hoja que sube desde abajo (en computadora, ventana al centro) */
  function hoja(html, { alCerrar } = {}) {
    const fondo = document.createElement("div");
    fondo.className = "hoja-fondo";
    fondo.innerHTML = `<div class="hoja" role="dialog" aria-modal="true"><button type="button" class="hoja-x" aria-label="Cerrar">✕</button><div class="hoja-cuerpo">${html}</div></div>`;
    document.body.appendChild(fondo);
    document.documentElement.classList.add("con-hoja");
    const cerrar = () => { fondo.remove(); if (!$(".hoja-fondo")) document.documentElement.classList.remove("con-hoja"); alCerrar && alCerrar(); };
    fondo.addEventListener("click", (e) => { if (e.target === fondo) cerrar(); });
    $(".hoja-x", fondo).onclick = cerrar;
    const tecla = (e) => { if (e.key === "Escape" && fondo.isConnected) { cerrar(); removeEventListener("keydown", tecla); } };
    addEventListener("keydown", tecla);
    return { el: $(".hoja-cuerpo", fondo), cerrar };
  }
  const verImagen = (src, titulo = "") => hoja(`${titulo ? `<h2>${esc(titulo)}</h2>` : ""}<img class="img-grande" src="${esc(src)}" alt="${esc(titulo || "Imagen")}">`);

  /* Foto → JPEG reducido (para que suba rápido con datos móviles) */
  function reducir(archivo, max = 1100, calidad = 0.72) {
    return new Promise((ok, mal) => {
      if (!archivo || !/^image\//.test(archivo.type)) return mal(new Error("tipo"));
      const url = URL.createObjectURL(archivo), img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const cv = document.createElement("canvas"); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
        const g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url); ok(cv.toDataURL("image/jpeg", calidad));
      };
      img.onerror = () => { URL.revokeObjectURL(url); mal(new Error("imagen")); };
      img.src = url;
    });
  }

  /* QR en SVG (librería qrcode-generator) */
  function qrSvg(texto, nivel = "M") {
    const qr = qrcode(0, nivel); qr.addData(texto); qr.make();
    return qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  }

  /* WhatsApp: con número abre ese chat; sin número (ejemplo) deja elegir a quién */
  function whatsapp(cel, texto, pais) {
    const tel = cel ? Nucleo.telefono(cel, pais) : "";
    return tel ? `https://wa.me/${tel}?text=${encodeURIComponent(texto)}` : `https://wa.me/?text=${encodeURIComponent(texto)}`;
  }

  return { $, $$, esc, bs, fecha, fechaLarga, hora, cuando, aviso, hoja, verImagen, reducir, qrSvg, whatsapp };
})();
