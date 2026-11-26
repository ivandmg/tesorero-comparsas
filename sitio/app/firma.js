/* =========================================================
   FIRMAS · Tesorero digital (basado en la firma de pases de Invitarte)
   - Link personal: ?id=...&c=... firmado con la clave secreta del grupo.
     Nadie puede armar el link de otro miembro cambiando el id.
   - Credencial: QR firmado "al día hasta <fecha>". La puerta la comprueba
     EN EL CELULAR, sin internet. Una credencial inventada, modificada o de
     otro grupo sale "NO VÁLIDA"; una vencida sale "NO ESTÁ AL DÍA".
   Funciona en el navegador y en Node 20+ (pruebas).
   ========================================================= */
(function (raiz) {
  const enc = new TextEncoder();
  const sutil = (raiz.crypto && raiz.crypto.subtle) || (typeof require !== "undefined" ? require("crypto").webcrypto.subtle : null);
  const limpiar = (t) => String(t ?? "").replace(/\|/g, "/").replace(/\s+/g, " ").trim();
  const norm = (t) => String(t ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");

  async function hmacHex(secreto, texto, bytes) {
    const key = await sutil.importKey("raw", enc.encode(secreto), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const sig = await sutil.sign("HMAC", key, enc.encode(texto));
    return [...new Uint8Array(sig)].slice(0, bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  /* Link personal del miembro */
  const firmarLink = (secreto, grupo, id) => hmacHex(secreto, ["link", grupo, id].join("|"), 6);
  const verificarLink = async (secreto, grupo, id, c) => !!id && !!c && (await firmarLink(secreto, grupo, id)) === String(c).toLowerCase();

  /* Credencial: "al día hasta" (AAAA-MM-DD) */
  const firmarCredencial = (secreto, grupo, id, hasta, nombre) => hmacHex(secreto, ["cred", grupo, id, hasta, limpiar(nombre)].join("|"), 6);
  const qrTexto = ({ grupo, id, hasta, nombre, c }) => ["TESORERO1", grupo, id, hasta, c, limpiar(nombre)].join("|");
  function leerQr(texto) {
    const p = String(texto || "").split("|");
    if (p[0] !== "TESORERO1" || p.length < 6) return null;
    return { grupo: p[1], id: p[2], hasta: p[3], c: p[4], nombre: p.slice(5).join("|") };
  }
  const verificarCredencial = async (secreto, d) => !!d && (await firmarCredencial(secreto, d.grupo, d.id, d.hasta, d.nombre)) === d.c;

  /* Código corto para escribir a mano si la cámara no lee: ID-AAMMDD-FIRMA8 */
  const fechaCorta = (iso) => String(iso || "").replace(/-/g, "").slice(2);
  const fechaLarga = (c) => (/^\d{6}$/.test(c) ? `20${c.slice(0, 2)}-${c.slice(2, 4)}-${c.slice(4, 6)}` : "");
  const firmarCorto = async (secreto, grupo, id, hasta) => (await hmacHex(secreto, ["credcorto", grupo, norm(id), fechaCorta(hasta)].join("|"), 4)).toUpperCase();
  const codigoTexto = (id, hasta, k) => [norm(id), fechaCorta(hasta), String(k).toUpperCase()].join("-");
  function leerCodigo(texto) {
    const m = String(texto || "").trim().toUpperCase().replace(/\s+/g, "").match(/^([A-Z0-9]{2,12})-(\d{6})-([0-9A-F]{8})$/);
    return m ? { id: m[1].toLowerCase(), hasta: fechaLarga(m[2]), k: m[3] } : null;
  }
  const verificarCodigo = async (secreto, grupo, d) => !!d && (await firmarCorto(secreto, grupo, d.id, d.hasta)) === d.k;

  /* Credencial completa (la arma el servidor cuando el miembro está al día) */
  async function credencial(secreto, grupo, id, hasta, nombre) {
    const c = await firmarCredencial(secreto, grupo, id, hasta, nombre);
    const k = await firmarCorto(secreto, grupo, id, hasta);
    return { hasta, qr: qrTexto({ grupo, id, hasta, nombre, c }), codigo: codigoTexto(id, hasta, k) };
  }

  const Firma = { hmacHex, firmarLink, verificarLink, firmarCredencial, qrTexto, leerQr, verificarCredencial, firmarCorto, codigoTexto, leerCodigo, verificarCodigo, credencial };
  if (typeof module !== "undefined" && module.exports) module.exports = Firma;
  raiz.Firma = Firma;
})(typeof window !== "undefined" ? window : globalThis);
