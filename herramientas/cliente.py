#!/usr/bin/env python3
"""Crea y conecta la tesorería de una comparsa (versión real).

  python3 herramientas/cliente.py nuevo --carpeta prueba --nombre "Comparsa de Prueba" [opciones]
  python3 herramientas/cliente.py conectar prueba https://script.google.com/macros/s/XXXX/exec
  python3 herramientas/cliente.py paginas prueba          # vuelve a generar las páginas (p. ej. tras cambiar app/)

Crea:
  sitio/c/<carpeta>/m/                 link personal de cada comparsero (público, con link firmado)
  sitio/c/<carpeta>/cuentas/           cuentas claras para el grupo (público)
  sitio/c/<carpeta>/tesorero-XXXXXX/   panel del tesorero (cifrado con contraseña)
  sitio/c/<carpeta>/puerta-XXXXXX/     puerta del precarnavalero (cifrada con otra contraseña)
  privado/<carpeta>/acceso.json        claves y contraseñas  ← NUNCA a GitHub (.gitignore)
  privado/<carpeta>/servidor.gs        el servidor ya configurado, para pegar en Google Apps Script
  privado/<carpeta>/LEEME.txt          links y contraseñas para entregar
"""
import argparse, base64, json, os, re, secrets, sys
from datetime import date, timedelta

from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITIO = os.path.join(RAIZ, "sitio")
PRIVADO = os.path.join(RAIZ, "privado")
DOMINIO = "https://tesorero-comparsas.pages.dev"
APP = "../../../app/"
ITERACIONES = 310000
LETRAS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"

MENSAJE_LINK = """Hola {nombre} 👋
Soy {tesorero}, tesorero de *{grupo}*.

Este es tu link personal: ahí ves cuánto pagaste y cuánto debes, el QR para pagar y tu credencial para los precarnavaleros 🎭
{link}

Es solo tuyo, no lo compartas 🙌"""
MENSAJE_RECORDATORIO = """Hola {nombre} 👋 te escribe {tesorero}, tesorero de *{grupo}*.

Tienes pendiente *{deuda}* ({detalle}).
Puedes pagar con QR y subir tu comprobante aquí 👇
{link}

Recuerda que para entrar al {evento} hay que estar al día. ¡Gracias! 🎉"""


def azar(n, letras="abcdefghjkmnpqrstuvwxyz23456789"):
    return "".join(secrets.choice(letras) for _ in range(n))


def contrasena():
    t = "".join(secrets.choice(LETRAS) for _ in range(8))
    return t[:4] + "-" + t[4:]


def _norm(t):
    return re.sub(r"[^A-Z0-9]", "", str(t or "").upper())


def cifrar(config, clave):
    """AES-GCM + PBKDF2-SHA256, igual que lo descifra app/candado.js."""
    sal, iv = os.urandom(16), os.urandom(12)
    k = PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=sal, iterations=ITERACIONES).derive(_norm(clave).encode())
    datos = AESGCM(k).encrypt(iv, json.dumps(config, ensure_ascii=False).encode(), None)
    e = lambda b: base64.b64encode(b).decode()
    return {"v": 1, "sal": e(sal), "iv": e(iv), "iter": ITERACIONES, "datos": e(datos)}


FUENTES = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Baloo+2:wght@700;800&family=Outfit:wght@400;500;600;700;800&display=swap">'


def cabeza(titulo, color="#0a7a3d"):
    return f"""<!doctype html>
<html lang="es-BO">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<meta name="referrer" content="no-referrer">
<meta name="theme-color" content="{color}">
<title>{titulo}</title>
{FUENTES}
<link rel="stylesheet" href="{APP}estilo.css">
<link rel="icon" href="{APP}icono.svg" type="image/svg+xml">
</head>"""


CABECERA = """<header class="top"><div class="top-in"><small>{peque}</small><h1 id="grupoNombre">Cargando…</h1><span class="sub" id="grupoSub"></span></div></header>
<div class="franja"></div>
<div id="cinta" hidden></div>"""

BASE_JS = ["nucleo.js", "firma.js", "comun.js", "qrcode.js", "datos-servidor.js"]


# La configuración va en config.js (al lado de cada página): el sitio no permite scripts dentro del HTML
def publico(config, scripts, extra=""):
    js = f"window.SERVIDOR = {json.dumps(config, ensure_ascii=False, indent=2)};\n{extra}"
    tags = "\n".join(f'<script src="{APP}{x}"></script>' for x in scripts)
    return f'<script src="config.js"></script>\n{tags}', js


def cifrado(config, clave, scripts, titulo):
    c = {**cifrar(config, clave), "para": "SERVIDOR", "titulo": titulo, "scripts": [APP + x for x in scripts], "recordar": True}
    return f'<script src="config.js"></script>\n<script src="{APP}candado.js"></script>', f"window.CANDADO = {json.dumps(c)};\n"


def generar_paginas(a):
    """Escribe las 4 páginas de la comparsa a partir de privado/<carpeta>/acceso.json."""
    raiz = os.path.join(SITIO, "c", a["carpeta"])
    info = {"nombre": a["inicial"]["grupo"]["nombre"], "eventos": a["inicial"]["grupo"]["eventos"]}
    pub = {"base": a.get("base", ""), "grupo": a["grupo"]}
    paginas, configs = {}, {}
    tags, configs["m"] = publico(pub, BASE_JS, 'window.MIEMBRO = { cuentas: "../cuentas/" };\n')
    paginas["m"] = cabeza("Mi cuenta · " + info["nombre"]) + f"""
<body>
{CABECERA.format(peque="Mi cuenta")}
<main class="wrap" id="app" style="padding-bottom:40px"><p class="vacio">Cargando tu cuenta…</p></main>
{tags}
<script src="{APP}miembro.js"></script>
</body>
</html>
"""
    tags, configs["cuentas"] = publico(pub, BASE_JS)
    paginas["cuentas"] = cabeza("Cuentas claras · " + info["nombre"]) + f"""
<body>
{CABECERA.format(peque="Cuentas claras")}
<main class="wrap" id="app" style="padding-bottom:40px"><p class="vacio">Cargando…</p></main>
{tags}
<script src="{APP}cuentas.js"></script>
</body>
</html>
"""
    panel = {**pub, "secreto": a["secreto"], "clave": a["clave_tesorero"],
             "panel": {"miembro": "../m/", "cuentas": "../cuentas/", "puerta": "../" + a["carpeta_puerta"] + "/"}}
    tags, configs[a["carpeta_tesorero"]] = cifrado(panel, a["contrasena_tesorero"], BASE_JS + ["tesorero.js"], "Tesorería")
    paginas[a["carpeta_tesorero"]] = cabeza("Tesorería") + f"""
<body>
{CABECERA.format(peque="Panel del tesorero")}
<main class="wrap" id="vista"></main>
<nav class="nav" aria-label="Secciones"><div class="nav-in">
  <button data-v="resumen"><span class="i">🏠</span>Resumen</button>
  <button data-v="miembros"><span class="i">👥</span>Comparseros</button>
  <button data-v="revisar"><span class="i">🧾</span>Revisar<span class="badge" id="badgeRevisar" hidden>0</span></button>
  <button data-v="cuotas"><span class="i">📅</span>Cuotas</button>
  <button data-v="gastos"><span class="i">💸</span>Gastos</button>
</div></nav>
{tags}
</body>
</html>
"""
    puerta = {**pub, "secreto": a["secreto"], "clavePuerta": a["clave_puerta"], "info": info}
    tags, configs[a["carpeta_puerta"]] = cifrado(puerta, a["contrasena_puerta"], ["jsQR.js"] + BASE_JS + ["puerta.js"], "Puerta")
    paginas[a["carpeta_puerta"]] = cabeza("Puerta", "#0b1e12") + f"""
<body class="puerta">
<header class="top"><div class="top-in"><small>Control de ingreso</small><h1 id="grupoNombre">Puerta</h1>
  <select id="evento" aria-label="Precarnavalero" style="margin-top:6px"></select>
  <p class="conexion" id="conexion"></p></div></header>
<div id="cinta" hidden></div>
<main class="wrap" style="max-width:520px;padding-bottom:40px">
  <div class="camara">
    <video id="video" playsinline muted></video>
    <div class="marco"></div>
    <button class="btn btn-primario" id="iniciar">Activar cámara</button>
    <p id="sinCamara" hidden></p>
  </div>
  <div class="resultado" id="resultado" hidden></div>
  <form class="manual" id="manualForm">
    <input id="manual" placeholder="¿No lee el QR? Escribe el código" aria-label="Código de la credencial" autocapitalize="characters" autocomplete="off">
    <button class="btn btn-primario">Validar</button>
  </form>
  <section class="panel" id="pruebas" hidden><div id="pruebasBtns"></div></section>
  <section class="panel">
    <h2>Ingresos</h2>
    <p id="cuenta" class="gris" style="margin:0"></p>
    <ul class="lista" id="historial"></ul>
  </section>
  <p class="gris chico centro" style="margin:0">Abre esta página una vez con internet antes del precarnavalero: después funciona sin señal. Usa un solo celular por entrada.</p>
</main>
{tags}
</body>
</html>
"""
    sw = """// Puerta · funciona sin internet después de abrirla una vez
const CACHE = "puerta-__G__-v1";
const ARCHIVOS = ["./", "config.js", "__A__estilo.css", "__A__candado.js", "__A__nucleo.js", "__A__firma.js", "__A__comun.js", "__A__qrcode.js", "__A__datos-servidor.js", "__A__puerta.js", "__A__jsQR.js", "__A__icono.svg"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("puerta-__G__") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.hostname.endsWith("script.google.com") || url.hostname.endsWith("googleusercontent.com")) return;
  e.respondWith(fetch(req).then((r) => {
    if (r.ok || r.type === "opaque") { const copia = r.clone(); caches.open(CACHE).then((c) => c.put(req, copia)); }
    return r;
  }).catch(() => caches.match(req, { ignoreSearch: true })));
});
""".replace("__A__", APP).replace("__G__", a["grupo"])
    for carpeta, html in paginas.items():
        os.makedirs(os.path.join(raiz, carpeta), exist_ok=True)
        with open(os.path.join(raiz, carpeta, "index.html"), "w", encoding="utf-8") as f:
            f.write(html)
        with open(os.path.join(raiz, carpeta, "config.js"), "w", encoding="utf-8") as f:
            f.write(configs[carpeta])
    with open(os.path.join(raiz, a["carpeta_puerta"], "sw.js"), "w", encoding="utf-8") as f:
        f.write(sw)


def generar_servidor(a):
    with open(os.path.join(RAIZ, "herramientas", "servidor.gs"), encoding="utf-8") as f:
        gs = f.read()
    with open(os.path.join(SITIO, "app", "nucleo.js"), encoding="utf-8") as f:
        nucleo = f.read()
    config = f"""const GRUPO = {json.dumps(a["grupo"])};
const SECRETO = {json.dumps(a["secreto"])};
const CLAVE_TESORERO = {json.dumps(a["clave_tesorero"])};
const CLAVE_PUERTA = {json.dumps(a["clave_puerta"])};
const VENCE = {json.dumps(a["vence"])};          // después de esta fecha no se aceptan cambios ni credenciales
const INICIAL = {json.dumps(a["inicial"], ensure_ascii=False, indent=2)};"""
    gs = gs.replace("/* @@CONFIG@@ */", config).replace("/* @@NUCLEO@@ */", nucleo)
    with open(os.path.join(PRIVADO, a["carpeta"], "servidor.gs"), "w", encoding="utf-8") as f:
        f.write(gs)


def escribir_leeme(a):
    url = f"{DOMINIO}/c/{a['carpeta']}"
    texto = f"""{a['inicial']['grupo']['nombre']} · Tesorero digital
=====================================================
PRIVADO: no subir a GitHub ni compartir este archivo completo.

PANEL DEL TESORERO (solo para el tesorero)
  {url}/{a['carpeta_tesorero']}/
  Contraseña: {a['contrasena_tesorero']}

PUERTA DEL PRECARNAVALERO (solo para los porteros, cerca del evento)
  {url}/{a['carpeta_puerta']}/
  Contraseña: {a['contrasena_puerta']}

CUENTAS CLARAS (para compartir en el grupo)
  {url}/cuentas/

Los links personales de cada comparsero salen del panel (botón «Enviar su link»).

Servidor: {a.get('base') or 'TODAVÍA NO CONECTADO (ver servidor.gs)'}
Servicio activo hasta: {a['vence']}
"""
    with open(os.path.join(PRIVADO, a["carpeta"], "LEEME.txt"), "w", encoding="utf-8") as f:
        f.write(texto)


def ruta_acceso(carpeta):
    return os.path.join(PRIVADO, carpeta, "acceso.json")


def leer_acceso(carpeta):
    p = ruta_acceso(carpeta)
    if not os.path.exists(p):
        sys.exit(f"No existe {p}. Primero: cliente.py nuevo --carpeta {carpeta} …")
    with open(p, encoding="utf-8") as f:
        return json.load(f)


def guardar_acceso(a):
    os.makedirs(os.path.join(PRIVADO, a["carpeta"]), exist_ok=True)
    with open(ruta_acceso(a["carpeta"]), "w", encoding="utf-8") as f:
        json.dump(a, f, ensure_ascii=False, indent=2)


def cmd_nuevo(o):
    if not re.fullmatch(r"[a-z0-9-]{3,40}", o.carpeta):
        sys.exit("La carpeta solo puede tener minúsculas, números y guiones.")
    if os.path.exists(ruta_acceso(o.carpeta)):
        sys.exit(f"Ya existe privado/{o.carpeta}. Usa «conectar» o «paginas».")
    cuotas = []
    for i, c in enumerate(o.cuota or []):
        concepto, monto, vence = c.split("|")
        cuotas.append({"id": f"c{i + 1}", "concepto": concepto.strip(), "monto": float(monto), "vence": vence.strip()})
    eventos = []
    for i, e in enumerate(o.evento or []):
        fecha, nombre = e.split("|", 1)
        eventos.append({"id": f"e{i + 1}", "fecha": fecha.strip(), "nombre": nombre.strip(), "lugar": ""})
    grupo = re.sub(r"[^a-z0-9]", "", o.carpeta)[:10] + azar(4)
    a = {
        "carpeta": o.carpeta, "grupo": grupo, "creado": date.today().isoformat(), "vence": o.vence,
        "secreto": secrets.token_urlsafe(32), "clave_tesorero": secrets.token_urlsafe(24), "clave_puerta": secrets.token_urlsafe(24),
        "contrasena_tesorero": contrasena(), "contrasena_puerta": contrasena(),
        "carpeta_tesorero": "tesorero-" + azar(10), "carpeta_puerta": "puerta-" + azar(10), "base": "",
        "inicial": {
            "grupo": {"id": grupo, "tipo": "comparsa", "nombre": o.nombre, "gestion": o.gestion, "fin": o.fin,
                      "tesorero": o.tesorero, "celTesorero": "", "pais": "591",
                      "pago": {"titular": o.nombre, "banco": "", "qrArchivo": None},
                      "eventos": eventos, "mensajes": {"link": MENSAJE_LINK, "recordatorio": MENSAJE_RECORDATORIO}},
            "cuotas": cuotas, "miembros": [],
        },
    }
    guardar_acceso(a)
    generar_servidor(a)
    generar_paginas(a)
    escribir_leeme(a)
    print(f"Listo: privado/{o.carpeta}/ (claves) y sitio/c/{o.carpeta}/ (páginas).")
    print(f"Siguiente: instalar privado/{o.carpeta}/servidor.gs en Google y luego «cliente.py conectar {o.carpeta} <url>».")


def cmd_conectar(o):
    a = leer_acceso(o.carpeta)
    if not re.fullmatch(r"https://script\.google\.com/macros/s/[\w-]+/exec", o.url):
        sys.exit("La URL debe ser la de la aplicación web: https://script.google.com/macros/s/…/exec")
    a["base"] = o.url
    guardar_acceso(a)
    generar_paginas(a)
    escribir_leeme(a)
    print(f"Conectado. Revisa privado/{o.carpeta}/LEEME.txt y sube los cambios (sitio/c/{o.carpeta}/).")


def cmd_paginas(o):
    a = leer_acceso(o.carpeta)
    if o.base:
        a["base"] = o.base  # solo para pruebas locales: no se guarda
    else:
        generar_servidor(a)
    generar_paginas(a)
    print(f"Páginas de sitio/c/{o.carpeta}/ generadas" + (f" (servidor de prueba {o.base})" if o.base else "."))


def main():
    hoy = date.today()
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    n = sub.add_parser("nuevo")
    n.add_argument("--carpeta", required=True)
    n.add_argument("--nombre", required=True)
    n.add_argument("--gestion", default=f"Carnaval {hoy.year + (1 if hoy.month >= 6 else 0)}")
    n.add_argument("--tesorero", default="")
    n.add_argument("--fin", default=(hoy + timedelta(days=120)).isoformat(), help="fin de la gestión AAAA-MM-DD")
    n.add_argument("--vence", default=(hoy + timedelta(days=150)).isoformat(), help="fin del servicio AAAA-MM-DD")
    n.add_argument("--cuota", action="append", help='"Concepto|monto|AAAA-MM-DD" (repetir)')
    n.add_argument("--evento", action="append", help='"AAAA-MM-DD|Nombre" (repetir)')
    n.set_defaults(f=cmd_nuevo)
    c = sub.add_parser("conectar")
    c.add_argument("carpeta"); c.add_argument("url")
    c.set_defaults(f=cmd_conectar)
    p = sub.add_parser("paginas")
    p.add_argument("carpeta"); p.add_argument("--base", help="URL de un servidor de prueba (no se guarda)")
    p.set_defaults(f=cmd_paginas)
    o = ap.parse_args()
    o.f(o)


if __name__ == "__main__":
    main()
