# Tesorero digital

Cuotas, pagos por QR, morosos, cuentas claras y credencial con QR para la puerta, en un solo link por miembro.
Primero para **comparsas del Carnaval cruceño** (febrero 2027); después para **condominios** (expensas).
Mismo enfoque que Invitarte: páginas estáticas en Cloudflare Pages y, en la versión real, un servidor gratis en
Google Apps Script con Google Sheets y Drive.

## Qué hay

| Carpeta | Qué es | ¿Se publica? |
|---|---|---|
| `sitio/index.html` | Página principal del servicio (estilo carnavalero): ejemplos, funciones, precios y preguntas | **Sí** |
| `sitio/ejemplo/` | Ejemplo en vivo: vitrina y las 4 páginas (tesorero, comparsero `m/`, cuentas, puerta) | **Sí** |
| `sitio/img/` | Capturas del ejemplo y la imagen para compartir (`compartir.jpg`, 1200×630) | Sí |
| `sitio/privacidad.html` | Privacidad | Sí |
| `herramientas/capturas.js` | Vuelve a sacar las capturas de `sitio/img/` (Playwright) | No |
| `sitio/app/` | Código compartido (abajo) | Sí |
| `ventas/` | Preguntas para entrevistar tesoreros y mensajes de contacto | No |
| `pruebas/` | Pruebas del núcleo y las firmas | No |
| `privado/` | Claves y datos de cada cliente (versión real) | **Nunca** (`.gitignore`) |

### `sitio/app/`
| Archivo | Para qué |
|---|---|
| `nucleo.js` | Cálculo de cuotas, pagos, quién está al día, «al día hasta», pegado desde Excel. Sin pantallas: sirve para comparsa y condominio (`TERMINOS`, `factor` por unidad, cuotas `para` algunos). |
| `firma.js` | Link personal firmado (`?id=…&c=…`) y credencial QR «al día hasta» (HMAC-SHA256, como la firma de pases de Invitarte). |
| `ejemplo.js` | Servidor de ejemplo: guarda en el navegador. Tiene la misma forma que tendrá el servidor de Google (`miembro`, `subirComprobante`, `cuentas`, `copiaPuerta`). |
| `tesorero.js` | Panel del tesorero: miembros, pegar desde Excel, enviar links, revisar comprobantes, marcar pagado, cuotas, gastos, recordatorios, ajustes. |
| `miembro.js` | Página del link personal: saldo, cuotas, QR de pago, subir comprobante, credencial. |
| `cuentas.js` | Cuentas claras para el grupo (sin montos por persona). |
| `puerta.js` | Control de ingreso al precarnavalero con cámara; valida sin internet. |
| `comun.js`, `estilo.css` | Utilidades y estilo (celular primero). |
| `jsQR.js`, `qrcode.js` | Librerías de QR (Apache-2.0 y MIT), las mismas de Invitarte. |

## Página principal: lo que se cambia a mano
- **WhatsApp del negocio y precios:** arriba de `sitio/app/portada.js` (`WHATSAPP`, `PLANES`, `POR_PERSONA`).
  Sin número (vacío), los botones de contacto llevan al ejemplo en vivo.
- **Dominio:** `sitio/index.html` usa `https://tesorero-comparsas.pages.dev/` en `canonical`, `og:url` y `og:image`
  (la vista previa de WhatsApp necesita la dirección completa). Si el proyecto de Cloudflare tiene otro nombre o
  dominio propio, cámbialo ahí.
- Si cambias el diseño del ejemplo: `(cd sitio && python3 -m http.server 8765)` y `node herramientas/capturas.js`.

## Reglas de negocio
- Los pagos **aprobados** se aplican a la cuota más antigua primero. Los comprobantes por revisar o rechazados no cuentan.
- Una cuota vence el día siguiente a su fecha. **Al día** = no debe nada vencido.
- La credencial dice «al día hasta» el vencimiento de la próxima cuota impaga. La puerta la revisa sin internet y,
  si tiene la lista descargada, también comprueba que hoy siga al día (por si se anuló un pago).
- Una entrada por credencial y por precarnavalero (registro en el celular de la puerta).
- Cuentas claras nunca muestra cuánto debe cada persona.
- En el ejemplo los botones de WhatsApp no llevan número (los celulares son inventados): WhatsApp pregunta a quién enviarlo.

## Probar en local
```bash
cd sitio && python3 -m http.server 8000     # abre http://localhost:8000
node --test pruebas/*.test.js               # pruebas
```
`crypto.subtle` necesita `https` o `localhost`: abrir con la IP de la red local no funciona.

## Publicar en Cloudflare Pages
1. Cloudflare → Workers & Pages → Crear → Pages → Conectar a Git → `ivandmg/tesorero-comparsas`.
2. Rama de producción: `main`. Preset: *None*. Comando de build: *(vacío)*. Directorio de salida: **`sitio`**.
3. Guardar. Cada push a `main` se publica en uno o dos minutos. `sitio/_headers` pone las cabeceras de seguridad.

## Versión real: una comparsa nueva
Cada comparsa tiene su propio servidor gratis en Google (una hoja de Google + una carpeta privada en Drive para los
comprobantes) y sus páginas en `sitio/c/<carpeta>/`:

| Página | Quién | Acceso |
|---|---|---|
| `c/<carpeta>/tesorero-XXXX/` | Tesorero | Contraseña (cifrada con el candado, como Invitarte) |
| `c/<carpeta>/puerta-XXXX/` | Porteros | Otra contraseña; funciona sin internet |
| `c/<carpeta>/m/?id=…&c=…` | Cada comparsero | Link personal firmado (sale del panel) |
| `c/<carpeta>/cuentas/` | Todo el grupo | Público, solo totales |

1. **Crear** (claves y contraseñas quedan en `privado/<carpeta>/`, que nunca va a GitHub):
   ```bash
   python3 herramientas/cliente.py nuevo --carpeta los-jochis --nombre "Comparsa Los Jochis" --tesorero "Marcelo" \
     --fin 2027-02-28 --vence 2027-03-31 \
     --cuota "Inscripción|150|2026-12-05" --cuota "Cuota diciembre|100|2026-12-20" \
     --evento "2026-12-12|1er precarnavalero"
   ```
2. **Instalar el servidor:** pegar `privado/<carpeta>/servidor.gs` en sheets.new → Extensiones → Apps Script →
   Implementar → Aplicación web (Ejecutar como: Yo · Acceso: Cualquier persona). Las instrucciones están al inicio del archivo.
3. **Conectar** la URL `/exec`: `python3 herramientas/cliente.py conectar <carpeta> <url>`.
4. Commit y push: Cloudflare publica. Entregar `privado/<carpeta>/LEEME.txt` (links y contraseñas) al tesorero por privado.

Cómo funciona por dentro:
- El servidor (`herramientas/servidor.gs`) incluye el mismo `nucleo.js` del sitio: el cálculo de deudas es idéntico.
- El panel trabaja sobre una copia en el navegador y envía solo los cambios (`datos-servidor.js`); sin señal, guarda y envía
  al volver. Varias personas pueden abrir el panel a la vez (gana el último cambio de cada fila).
- Los comprobantes y fotos de gastos quedan **privados** en tu Drive; el panel los pide al servidor con su clave.
- La configuración de cada página va en `config.js` (el sitio no permite scripts dentro del HTML).

Probar sin Google (simulador local de Sheets/Drive con el servidor real):
```bash
node pruebas/simulador-google.js privado/<carpeta>/servidor.gs 8790 &
python3 herramientas/cliente.py paginas <carpeta> --base http://localhost:8790/
(cd sitio && python3 -m http.server 8765) &
node pruebas/de-punta-a-punta.js <carpeta>
python3 herramientas/cliente.py paginas <carpeta>      # al terminar: deja las páginas como estaban
```
