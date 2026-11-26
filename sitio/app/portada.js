/* =========================================================
   PÁGINA PRINCIPAL · Tesorero digital
   Para cambiar el número de WhatsApp o los precios, edita solo esto.
   ========================================================= */
const WHATSAPP = ""; // ← número de WhatsApp del negocio con código de país, solo dígitos (ej.: 5917xxxxxxx). Vacío = botones al ejemplo.

const PLANES = [
  { nombre: "Comparsa chica", hasta: 50, precio: 300, nota: "Hasta 50 comparseros" },
  { nombre: "Comparsa mediana", hasta: 100, precio: 450, nota: "Hasta 100 comparseros", destacado: "Recomendado" },
  { nombre: "Comparsa grande", hasta: 200, precio: 600, nota: "Hasta 200 comparseros" },
];
const POR_PERSONA = { precio: 8, minimo: 300 }; // alternativa: Bs por comparsero

(() => {
  const $ = (s) => document.querySelector(s);
  const bs = (n) => "Bs " + Number(n).toLocaleString("es-BO");
  const wa = (msg) => `https://api.whatsapp.com/send?phone=${WHATSAPP}&text=${encodeURIComponent(msg)}`;

  // Planes
  $("#planes").innerHTML = PLANES.map((p) => `
    <article class="plan${p.destacado ? " destacado" : ""}">
      ${p.destacado ? `<span class="plan-tag">${p.destacado}</span>` : ""}
      <h3>${p.nombre}</h3>
      <p class="plan-nota">${p.nota}</p>
      <p class="precio">${p.antes ? `<s>${bs(p.antes)}</s>` : ""}<strong>${bs(p.precio)}</strong><span>por toda la gestión</span></p>
      <p class="plan-por">Unos ${bs(Math.ceil(p.precio / p.hasta))} por comparsero si son ${p.hasta}</p>
      <a class="btn ${p.destacado ? "btn-amarillo" : "btn-verde"}" data-wa="Hola, me interesa el plan ${p.nombre} (${bs(p.precio)}) del Tesorero digital. Somos __ comparseros." href="ejemplo/">Lo quiero</a>
    </article>`).join("");
  $("#porPersona").innerHTML = `¿Prefieres pagar por persona? <strong>${bs(POR_PERSONA.precio)} por comparsero</strong> (mínimo ${bs(POR_PERSONA.minimo)}). ¿Más de 200? Te cotizamos.`;

  // WhatsApp: con número, todos los botones abren el chat con su mensaje
  const botones = document.querySelectorAll("[data-wa]");
  if (WHATSAPP) {
    botones.forEach((a) => { a.href = wa(a.dataset.wa); a.target = "_blank"; a.rel = "noopener"; });
    $(".wa-flotante").hidden = false;
  } else {
    // Sin número todavía: los botones llevan al ejemplo en vivo
    botones.forEach((a) => { if (/^WhatsApp$|Escribir por WhatsApp/.test(a.textContent.trim())) a.textContent = "Ver el ejemplo"; });
    const dup = document.querySelectorAll(".cta-final .btn"); if (dup.length > 1) dup[1].hidden = true;
  }

  $("#anio").textContent = new Date().getFullYear();

  // Menú: marca la sección visible
  const enlaces = [...document.querySelectorAll(".menu a")];
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) enlaces.forEach((a) => a.classList.toggle("on", a.getAttribute("href") === "#" + e.target.id));
  }), { rootMargin: "-45% 0px -50% 0px" });
  enlaces.forEach((a) => { const s = document.querySelector(a.getAttribute("href")); if (s) io.observe(s); });
})();
