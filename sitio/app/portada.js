/* =========================================================
   PÁGINA PRINCIPAL · Tesorero digital
   Para cambiar el número de WhatsApp o los precios, edita solo esto.
   ========================================================= */
const WHATSAPP = "59165060795"; // número de WhatsApp del negocio con código de país, solo dígitos

// antes = precio normal (se muestra tachado); precio = precio de lanzamiento
const PLANES = [
  { nombre: "Comparsa chica", hasta: 12, precio: 300, antes: 500, nota: "Hasta 12 comparseros" },
  { nombre: "Comparsa mediana", hasta: 20, precio: 450, antes: 650, nota: "De 13 a 20 comparseros", destacado: "Recomendado" },
  { nombre: "Comparsa grande", precio: 600, antes: 800, nota: "Más de 20 comparseros" },
];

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
      <p class="precio">${p.antes ? `<s aria-label="Precio normal ${bs(p.antes)}">${bs(p.antes)}</s><span class="plan-lanz">Precio de lanzamiento</span>` : ""}<strong>${bs(p.precio)}</strong><span>por toda la gestión</span></p>
      <p class="plan-por">${p.antes ? `Ahorras ${bs(p.antes - p.precio)} · ` : ""}${p.hasta ? `unos ${bs(Math.ceil(p.precio / p.hasta))} por comparsero si son ${p.hasta}` : "sin límite de comparseros"}</p>
      <a class="btn ${p.destacado ? "btn-amarillo" : "btn-verde"}" data-wa="Hola, me interesa el plan ${p.nombre} (${bs(p.precio)}) del Tesorero digital. Somos __ comparseros." href="ejemplo/">Lo quiero</a>
    </article>`).join("");
  $("#porPersona").innerHTML = `¿No sabes qué plan te toca? Escríbenos y te ayudamos a elegir.`;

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
