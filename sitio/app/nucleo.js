/* =========================================================
   NÚCLEO · Tesorero digital
   Cálculo de cuotas, pagos y deudas. No sabe nada de pantallas ni de
   servidores: sirve igual para una comparsa (cuotas) que para un
   condominio (expensas). Funciona en el navegador y en Node (pruebas).

   Datos:
     grupo   { id, nombre, fin: "AAAA-MM-DD", terminos: {...} }
     miembros [{ id, nombre, cel, extra, factor? (1 = cuota normal; en un
               condominio, el coeficiente de la unidad), baja? }]
     cuotas  [{ id, concepto, monto, vence: "AAAA-MM-DD", para?: [ids] }]
     pagos   [{ id, miembro, monto, fecha, estado: "revisar"|"aprobado"|"rechazado", via }]
     gastos  [{ id, concepto, monto, fecha }]

   Reglas:
   - Los pagos aprobados se aplican a las cuotas en orden de vencimiento
     (la más antigua primero). Así no importa a qué cuota "dijo" que pagaba.
   - Una cuota está vencida desde el día siguiente a su fecha de vencimiento.
   - Al día = no debe nada vencido. "Al día hasta" = vencimiento de la
     primera cuota que le falta pagar (o el fin de la gestión si pagó todo).
   ========================================================= */
(function (raiz) {
  const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const suma = (lista, f) => r2(lista.reduce((a, x) => a + (Number(f ? f(x) : x) || 0), 0));

  function hoyISO(d = new Date()) {
    const z = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
  }
  function sumarDias(iso, dias) {
    const [y, m, d] = iso.split("-").map(Number);
    return hoyISO(new Date(y, m - 1, d + dias));
  }

  const aplica = (cuota, m) => !(cuota.para && cuota.para.length) || cuota.para.includes(m.id);
  const montoCuota = (cuota, m) => (aplica(cuota, m) ? r2(Number(cuota.monto) * (m.factor == null ? 1 : Number(m.factor))) : 0);
  const ordenCuotas = (cuotas) => cuotas.slice().sort((a, b) => a.vence.localeCompare(b.vence) || String(a.id).localeCompare(String(b.id)));

  /* Estado de un miembro en la fecha "hoy" */
  function estadoMiembro(m, cuotas, pagos, hoy = hoyISO(), fin = null) {
    const suyos = pagos.filter((p) => p.miembro === m.id);
    const aprobados = suyos.filter((p) => p.estado === "aprobado");
    const pagado = suma(aprobados, (p) => p.monto);
    let bolsa = pagado;
    const detalle = ordenCuotas(cuotas).filter((c) => aplica(c, m)).map((c) => {
      const monto = montoCuota(c, m);
      const cubierto = r2(Math.min(monto, bolsa));
      bolsa = r2(bolsa - cubierto);
      const falta = r2(monto - cubierto);
      const vencida = c.vence < hoy;
      return { cuota: c, monto, pagado: cubierto, falta, vencida,
        estado: falta <= 0 ? "pagada" : vencida ? "vencida" : cubierto > 0 ? "parcial" : "pendiente" };
    });
    const deuda = suma(detalle.filter((d) => d.vencida), (d) => d.falta);
    const alDia = deuda <= 0;
    const primera = detalle.find((d) => d.falta > 0) || null;
    const enRevision = suma(suyos.filter((p) => p.estado === "revisar"), (p) => p.monto);
    return {
      id: m.id, alDia, deuda, pagado, aFavor: bolsa, enRevision,
      porPagarTotal: suma(detalle, (d) => d.falta),
      cuotasVencidas: detalle.filter((d) => d.vencida && d.falta > 0).length,
      proxima: primera && !primera.vencida ? primera : null,
      hasta: alDia ? (primera ? primera.cuota.vence : fin) : null,
      detalle,
    };
  }

  /* Resumen del grupo: lo que ve el tesorero y la página de cuentas claras */
  function resumen(est, hoy = hoyISO()) {
    const activos = est.miembros.filter((m) => !m.baja);
    const estados = {};
    activos.forEach((m) => (estados[m.id] = estadoMiembro(m, est.cuotas, est.pagos, hoy, est.grupo.fin)));
    const ids = new Set(activos.map((m) => m.id));
    const aprobados = est.pagos.filter((p) => p.estado === "aprobado");
    const recaudado = suma(aprobados, (p) => p.monto);
    const gastado = suma(est.gastos || [], (g) => g.monto);
    const lista = Object.values(estados);
    const porCuota = ordenCuotas(est.cuotas).map((c) => {
      let esperado = 0, cobrado = 0, completos = 0, aplicados = 0;
      lista.forEach((e) => {
        const d = e.detalle.find((x) => x.cuota.id === c.id);
        if (!d) return;
        aplicados++; esperado += d.monto; cobrado += d.pagado; if (d.falta <= 0) completos++;
      });
      return { cuota: c, esperado: r2(esperado), cobrado: r2(cobrado), completos, miembros: aplicados, vencida: c.vence < hoy };
    });
    return {
      estados,
      miembros: activos.length,
      alDia: lista.filter((e) => e.alDia).length,
      deben: lista.filter((e) => !e.alDia).length,
      porCobrar: suma(lista, (e) => e.deuda),
      recaudado,
      gastado,
      caja: r2(recaudado - gastado),
      porRevisar: est.pagos.filter((p) => p.estado === "revisar" && ids.has(p.miembro)).length,
      porCuota,
    };
  }

  /* Pegado desde Excel / Google Sheets / WhatsApp: una fila por miembro.
     Reconoce el celular (la celda con 7 o más dígitos) y el nombre (la primera celda con letras).
     La tercera columna, si hay, va como "extra" (grupo, bloque, departamento…). */
  function leerPegado(texto) {
    const filas = [];
    String(texto || "").split(/\r?\n/).forEach((linea) => {
      if (!linea.trim()) return;
      const celdas = (linea.includes("\t") ? linea.split("\t") : linea.split(/[;,]/)).map((x) => x.trim()).filter(Boolean);
      if (!celdas.length) return;
      if (celdas.some((x) => /^(nombre|nombres|celular|cel|tel[eé]fono|n[º°o]?)$/i.test(x))) return; // encabezado
      let cel = "", nombre = "";
      const resto = [];
      celdas.forEach((x) => {
        const dig = x.replace(/\D/g, "");
        if (!cel && dig.length >= 7 && /^[+\d\s().-]+$/.test(x)) cel = dig;
        else if (!nombre && /\p{L}/u.test(x)) nombre = x.replace(/\s+/g, " ");
        else if (!/^\d{1,3}$/.test(x)) resto.push(x); // un número suelto (1, 2, 3…) suele ser la numeración
      });
      if (nombre) filas.push({ nombre, cel, extra: resto.join(" · ") });
    });
    return filas;
  }

  /* Celular para wa.me: agrega el código de país si falta */
  function telefono(cel, pais = "591") {
    let d = String(cel || "").replace(/\D/g, "");
    const p = String(pais || "").replace(/\D/g, "");
    if (p && d.length && d.length <= 8 && !d.startsWith(p)) d = p + d;
    return d;
  }

  /* Mensaje con {campos} */
  const plantilla = (texto, datos) => String(texto || "").replace(/\{(\w+)\}/g, (t, k) => (k in datos ? String(datos[k]) : t));

  const bs = (n) => "Bs " + r2(n).toLocaleString("es-BO", { minimumFractionDigits: 0, maximumFractionDigits: 2 });

  /* Palabras según el tipo de grupo: el mismo producto para comparsas y condominios */
  const TERMINOS = {
    comparsa: { grupo: "comparsa", miembro: "comparsero", miembros: "comparseros", cuota: "cuota", cuotas: "cuotas", evento: "precarnavalero", credencial: "credencial" },
    condominio: { grupo: "condominio", miembro: "unidad", miembros: "unidades", cuota: "expensa", cuotas: "expensas", evento: "reunión", credencial: "acceso" },
  };

  const Nucleo = { hoyISO, sumarDias, montoCuota, estadoMiembro, resumen, leerPegado, telefono, plantilla, bs, r2, suma, TERMINOS };
  if (typeof module !== "undefined" && module.exports) module.exports = Nucleo;
  raiz.Nucleo = Nucleo;
})(typeof window !== "undefined" ? window : globalThis);
