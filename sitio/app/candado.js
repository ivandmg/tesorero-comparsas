/* =========================================================
   CANDADO · Tesorero digital (basado en el de Invitarte)
   El panel del tesorero y la puerta de cada comparsa llegan cifrados (AES-GCM, clave
   derivada de la contraseña con PBKDF2). Sin la contraseña la página no
   muestra nada y las claves de la comparsa no aparecen en el código.
   window.CANDADO = { v, para, titulo, sal, iv, datos, iter, scripts, recordar }
   ========================================================= */
(() => {
  const C = window.CANDADO;
  const b64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
  const norm = (t) => String(t || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const LLAVE = "tesorero-candado-" + location.pathname;

  async function abrir(contrasena) {
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(norm(contrasena)), "PBKDF2", false, ["deriveKey"]);
    const key = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: b64(C.sal), iterations: C.iter, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    const plano = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(C.iv) }, key, b64(C.datos));
    return JSON.parse(new TextDecoder().decode(plano));
  }

  function cargarScripts(lista) {
    return lista.reduce((p, src) => p.then(() => new Promise((ok, mal) => {
      const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = mal; document.body.appendChild(s);
    })), Promise.resolve());
  }

  async function entrar(datos) {
    window[C.para] = datos;
    document.getElementById("candado")?.remove();
    document.documentElement.classList.remove("bloqueado");
    await cargarScripts(C.scripts || []);
    const b = document.createElement("button");
    b.type = "button"; b.className = "candado-salir"; b.textContent = "🔒 Bloquear";
    b.title = "Cerrar y pedir la contraseña de nuevo";
    b.onclick = () => { try { localStorage.removeItem(LLAVE); } catch {} location.reload(); };
    document.body.appendChild(b);
  }

  const css = document.createElement("style");
  css.textContent = `
  html.bloqueado body > :not(#candado) { display: none !important; }
  #candado { position: fixed; inset: 0; z-index: 9999; display: grid; place-items: center; padding: 24px 16px; background: #00843d; color: #fff; font-family: Outfit, system-ui, sans-serif; }
  #candado form { width: min(360px, 100%); display: grid; gap: 14px; text-align: center; }
  #candado .marca { font-family: "Baloo 2", Outfit, system-ui, sans-serif; font-size: 1.5rem; } #candado .marca span { color: #ffcc00; }
  #candado h1 { margin: 0; font-size: 1.05rem; font-weight: 500; color: #e2f4e8; }
  #candado input[type=password], #candado input[type=text] { font: inherit; font-size: 1.15rem; letter-spacing: .12em; text-align: center; text-transform: uppercase; padding: 14px; border-radius: 12px; border: 1px solid #5fb985; background: #006b33; color: #fff; }
  #candado button { font: inherit; font-weight: 600; padding: 14px; border: 0; border-radius: 12px; background: #ffcc00; color: #17231a; cursor: pointer; }
  #candado button:disabled { opacity: .6; }
  #candado label { display: flex; gap: 8px; justify-content: center; align-items: center; font-size: .9rem; color: #e2f4e8; }
  #candado .error { color: #ffe08a; min-height: 1.3em; margin: 0; font-size: .92rem; }
  .candado-salir { position: fixed; right: 12px; bottom: 84px; z-index: 50; font: 600 .8rem system-ui, sans-serif; padding: 8px 12px; border-radius: 999px; border: 1px solid #00843d; background: #fff; color: #006b33; cursor: pointer; opacity: .85; }`;
  document.head.appendChild(css);
  document.documentElement.classList.add("bloqueado");

  function pantalla() {
    const d = document.createElement("div");
    d.id = "candado";
    d.innerHTML = `<form autocomplete="off">
      <div class="marca">🎭 Tesorero<span> digital</span></div>
      <h1>${C.titulo || "Acceso privado"} · acceso privado</h1>
      <input id="candadoClave" type="password" placeholder="Contraseña" aria-label="Contraseña" autocapitalize="characters" autocomplete="off" spellcheck="false" required>
      <label><input type="checkbox" id="candadoRecordar" ${C.recordar ? "checked" : ""}> Recordar en este dispositivo</label>
      <button type="submit">Entrar</button>
      <p class="error" id="candadoError" aria-live="polite"></p>
    </form>`;
    document.body.appendChild(d);
    const f = d.querySelector("form"), btn = d.querySelector("button"), err = d.querySelector("#candadoError");
    f.onsubmit = async (e) => {
      e.preventDefault();
      const clave = d.querySelector("#candadoClave").value;
      btn.disabled = true; btn.textContent = "Comprobando…"; err.textContent = "";
      try {
        const datos = await abrir(clave);
        try { if (d.querySelector("#candadoRecordar").checked) localStorage.setItem(LLAVE, norm(clave)); else localStorage.removeItem(LLAVE); } catch {}
        await entrar(datos);
      } catch {
        btn.disabled = false; btn.textContent = "Entrar";
        err.textContent = "Contraseña incorrecta.";
      }
    };
    d.querySelector("#candadoClave").focus();
  }

  async function iniciar() {
    let guardada = null;
    try { guardada = localStorage.getItem(LLAVE); } catch {}
    if (guardada) { try { return await entrar(await abrir(guardada)); } catch { try { localStorage.removeItem(LLAVE); } catch {} } }
    pantalla();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
})();
