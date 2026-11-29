/* Simulador mínimo de Google Apps Script para probar servidor.gs en local (sin Google).
   Uso: node pruebas/simulador-google.js privado/<carpeta>/servidor.gs [puerto=8790]
   Imita SpreadsheetApp, DriveApp, PropertiesService, Utilities, ContentService y LockService
   con lo justo que usa el servidor. Todo queda en memoria. */
const fs = require("fs"), http = require("http"), vm = require("vm"), crypto = require("crypto");
const [archivo, puerto = 8790] = process.argv.slice(2);
if (!archivo) { console.error("Falta la ruta de servidor.gs"); process.exit(1); }

const firmado = (buf) => [...buf].map((b) => (b > 127 ? b - 256 : b)); // Google da bytes con signo
const sinSigno = (arr) => Buffer.from(arr.map((b) => (b + 256) % 256));

/* ---------- Hojas ---------- */
function Rango(h, f, c, nf, nc) {
  const r = {
    getValues: () => Array.from({ length: nf }, (_, i) => Array.from({ length: nc }, (_, j) => ((h.datos[f - 1 + i] || [])[c - 1 + j] ?? ""))),
    setValues: (v) => { v.forEach((fila, i) => { h.datos[f - 1 + i] = h.datos[f - 1 + i] || []; fila.forEach((x, j) => (h.datos[f - 1 + i][c - 1 + j] = comoSheets(x))); }); return r; },
    setFontWeight: () => r, setBackground: () => r, setFontColor: () => r, setNumberFormat: () => r,
  };
  return r;
}
function comoSheets(x) {
  if (x == null) return "";
  if (typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x)) { const [y, m, d] = x.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d, 4)); } // medianoche en Bolivia
  if (typeof x === "string" && /^-?\d+(\.\d+)?$/.test(x)) return Number(x);
  return x;
}
function Hoja(nombre) {
  const h = { nombre, datos: [] };
  Object.assign(h, {
    getName: () => h.nombre, setName: (n) => { h.nombre = n; return h; },
    getLastRow: () => h.datos.length,
    getRange: (f, c, nf = 1, nc = 1) => (typeof f === "string" ? Rango(h, 1, 1, 0, 0) : Rango(h, f, c, nf, nc)),
    // Como Sheets: "2026-12-05" se vuelve fecha y "76000001" número, aunque se escriban como texto
    appendRow: (v) => { h.datos.push(v.map(comoSheets)); return h; },
    deleteRow: (n) => { h.datos.splice(n - 1, 1); },
    setFrozenRows: () => h,
    protect: () => { const p = { setDescription: () => p, setWarningOnly: () => p }; return p; },
  });
  return h;
}
const libro = { hojas: [Hoja("Hoja 1")] };
const SpreadsheetApp = { getActiveSpreadsheet: () => ({
  getSheetByName: (n) => libro.hojas.find((h) => h.nombre === n) || null,
  getSheets: () => libro.hojas,
  getSpreadsheetTimeZone: () => "America/La_Paz",
  insertSheet: (n) => { const h = Hoja(n); libro.hojas.push(h); return h; },
}) };

/* ---------- Drive ---------- */
const archivos = {}, carpetas = {};
let nId = 0;
const nuevoId = () => "f" + (++nId).toString(36) + crypto.randomBytes(6).toString("hex");
function Archivo(blob, padre) {
  const a = { id: nuevoId(), blob, padre, papelera: false };
  Object.assign(a, { getId: () => a.id, getBlob: () => a.blob, setTrashed: (t) => { a.papelera = t; return a; },
    getParents: () => { let ya = false; return { hasNext: () => !ya, next: () => { ya = true; return carpetas[a.padre]; } }; } });
  archivos[a.id] = a; return a;
}
const DriveApp = {
  createFolder: (n) => { const c = { id: nuevoId(), nombre: n }; c.getId = () => c.id; c.createFile = (b) => Archivo(b, c.id); carpetas[c.id] = c; return c; },
  getFolderById: (id) => { if (!carpetas[id]) throw new Error("no existe"); return carpetas[id]; },
  getFileById: (id) => { if (!archivos[id] || archivos[id].papelera) throw new Error("no existe"); return archivos[id]; },
};

/* ---------- Utilidades ---------- */
const Utilities = {
  Charset: { UTF_8: "utf8" },
  computeHmacSha256Signature: (texto, clave) => firmado(crypto.createHmac("sha256", clave).update(texto, "utf8").digest()),
  base64Decode: (t) => firmado(Buffer.from(t, "base64")),
  base64Encode: (bytes) => sinSigno(bytes).toString("base64"),
  newBlob: (bytes, tipo, nombre) => ({ getBytes: () => bytes, getContentType: () => tipo, getName: () => nombre }),
  formatDate: (d, zona, formato) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "America/La_Paz", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })
      .formatToParts(d).map((x) => [x.type, x.value]));
    return formato.replace("yyyy", p.year).replace("MM", p.month).replace("dd", p.day).replace("HH", p.hour).replace("mm", p.minute).replace("ss", p.second);
  },
};
const props = {};
const PropertiesService = { getScriptProperties: () => ({ getProperty: (k) => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); } }) };
const ContentService = { MimeType: { JSON: "json" }, createTextOutput: (t) => ({ texto: t, setMimeType() { return this; } }) };
const LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) };

const ctx = vm.createContext({ SpreadsheetApp, DriveApp, Utilities, PropertiesService, ContentService, LockService, console, Date, Math, JSON, Intl });
vm.runInContext(fs.readFileSync(archivo, "utf8"), ctx, { filename: "servidor.gs" });

http.createServer((req, res) => {
  let cuerpo = "";
  req.on("data", (c) => (cuerpo += c));
  req.on("end", () => {
    const u = new URL(req.url, "http://x");
    let salida;
    try {
      salida = req.method === "POST" ? ctx.doPost({ postData: { contents: cuerpo } }) : ctx.doGet({ parameter: Object.fromEntries(u.searchParams) });
    } catch (e) { console.error(e); salida = { texto: JSON.stringify({ ok: false, error: "simulador" }) }; }
    res.writeHead(200, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" });
    res.end(salida.texto);
  });
}).listen(Number(puerto), () => console.log(`Simulador de Google en http://localhost:${puerto}/`));

// Para revisar la hoja desde las pruebas: GET /?accion=__hoja&nombre=Pagos (solo en el simulador)
const doGetReal = ctx.doGet;
ctx.doGet = (e) => {
  if (e.parameter.accion === "__hoja") {
    const h = libro.hojas.find((x) => x.nombre === e.parameter.nombre);
    return { texto: JSON.stringify(h ? h.datos : null) };
  }
  if (e.parameter.accion === "__drive") return { texto: JSON.stringify(Object.values(archivos).map((a) => ({ nombre: a.blob.getName(), tipo: a.blob.getContentType(), papelera: a.papelera }))) };
  return doGetReal(e);
};
