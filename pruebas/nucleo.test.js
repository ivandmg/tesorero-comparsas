// Pruebas del núcleo y las firmas:  node --test pruebas/*.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const N = require("../sitio/app/nucleo.js");
const F = require("../sitio/app/firma.js");

const cuotas = [
  { id: "c1", concepto: "Inscripción", monto: 150, vence: "2026-10-01" },
  { id: "c2", concepto: "Cuota 1", monto: 100, vence: "2026-11-01" },
  { id: "c3", concepto: "Cuota 2", monto: 100, vence: "2026-12-01" },
];
const m = { id: "a1", nombre: "Ana" };
const pago = (monto, estado = "aprobado") => ({ id: "p" + Math.random(), miembro: "a1", monto, fecha: "2026-10-01", estado });

test("sin pagos debe las cuotas vencidas, no las futuras", () => {
  const e = N.estadoMiembro(m, cuotas, [], "2026-11-15");
  assert.equal(e.deuda, 250); assert.equal(e.alDia, false); assert.equal(e.cuotasVencidas, 2); assert.equal(e.hasta, null);
});
test("el día del vencimiento todavía no está vencida", () => {
  const e = N.estadoMiembro(m, cuotas, [pago(150)], "2026-11-01");
  assert.equal(e.alDia, true); assert.equal(e.hasta, "2026-11-01");
});
test("los pagos se aplican a la cuota más antigua; parcial queda a medias", () => {
  const e = N.estadoMiembro(m, cuotas, [pago(200)], "2026-11-15");
  assert.equal(e.deuda, 50); assert.equal(e.detalle[1].estado, "vencida"); assert.equal(e.detalle[1].pagado, 50);
  const e2 = N.estadoMiembro(m, cuotas, [pago(200)], "2026-10-15");
  assert.equal(e2.detalle[1].estado, "parcial"); assert.equal(e2.alDia, true);
});
test("comprobantes por revisar y rechazados no cuentan", () => {
  const e = N.estadoMiembro(m, cuotas, [pago(150), pago(100, "revisar"), pago(100, "rechazado")], "2026-11-15");
  assert.equal(e.deuda, 100); assert.equal(e.enRevision, 100);
});
test("pagó todo: al día hasta el fin de la gestión, con saldo a favor", () => {
  const e = N.estadoMiembro(m, cuotas, [pago(400)], "2026-12-15", "2027-02-28");
  assert.equal(e.alDia, true); assert.equal(e.hasta, "2027-02-28"); assert.equal(e.aFavor, 50);
});
test("condominio: el coeficiente multiplica la expensa y 'para' limita a quién aplica", () => {
  const u = { id: "a1", factor: 1.5 };
  const cs = [{ id: "e1", monto: 300, vence: "2026-10-01" }, { id: "x", monto: 50, vence: "2026-10-01", para: ["otro"] }];
  assert.equal(N.estadoMiembro(u, cs, [], "2026-10-02").deuda, 450);
});
test("resumen del grupo", () => {
  const est = { grupo: { fin: "2027-02-28" }, miembros: [m, { id: "b2", nombre: "Beto" }, { id: "c3", nombre: "Ida", baja: true }], cuotas,
    pagos: [pago(250), { id: "x", miembro: "b2", monto: 100, estado: "revisar" }], gastos: [{ monto: 80 }] };
  const r = N.resumen(est, "2026-11-15");
  assert.equal(r.miembros, 2); assert.equal(r.alDia, 1); assert.equal(r.deben, 1); assert.equal(r.porCobrar, 250);
  assert.equal(r.recaudado, 250); assert.equal(r.caja, 170); assert.equal(r.porRevisar, 1);
  assert.equal(r.porCuota[0].completos, 1);
});
test("pegar desde Excel, WhatsApp o CSV", () => {
  const filas = N.leerPegado("Nº\tNombre\tCelular\n1\tJuan Pérez\t76543210\tBloque banda\n2\tMaría López\t+591 712-34567\n\nPedro;70011223\nSolo Nombre");
  assert.deepEqual(filas.map((x) => x.nombre), ["Juan Pérez", "María López", "Pedro", "Solo Nombre"]);
  assert.equal(filas[0].cel, "76543210"); assert.equal(filas[0].extra, "Bloque banda"); assert.equal(filas[1].cel, "59171234567"); assert.equal(filas[3].cel, "");
});
test("teléfono para WhatsApp", () => {
  assert.equal(N.telefono("765 43 210"), "59176543210");
  assert.equal(N.telefono("59176543210"), "59176543210");
});
test("bolivianos", () => { assert.match(N.bs(1250), /^Bs 1[.\s]?250$/); assert.equal(N.bs(99.5), "Bs 99,5"); });

test("link firmado: no sirve con otro id", async () => {
  const c = await F.firmarLink("s3cr", "g", "a1");
  assert.ok(await F.verificarLink("s3cr", "g", "a1", c));
  assert.ok(!(await F.verificarLink("s3cr", "g", "a2", c)));
  assert.ok(!(await F.verificarLink("otra", "g", "a1", c)));
});
test("credencial: QR y código corto se verifican; modificada no", async () => {
  const cr = await F.credencial("s3cr", "g", "a1", "2026-12-15", "Ana | Pérez");
  const d = F.leerQr(cr.qr);
  assert.ok(await F.verificarCredencial("s3cr", d));
  assert.ok(!(await F.verificarCredencial("s3cr", { ...d, hasta: "2027-12-15" })));
  const k = F.leerCodigo(cr.codigo.toLowerCase());
  assert.equal(k.hasta, "2026-12-15");
  assert.ok(await F.verificarCodigo("s3cr", "g", k));
  assert.ok(!(await F.verificarCodigo("s3cr", "g", { ...k, hasta: "2027-01-15" })));
});
