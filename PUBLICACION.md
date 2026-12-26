# Publicación de TMR

```
navegador ──► Vercel (Frontend + https + /api) ──► Render (Backend) ──► Neon (PostgreSQL)
```

- **Frontend** en Vercel (`Frontend/vercel.json`): sirve la página y reescribe `/api/*` hacia Render, así la
  página y la API quedan en el mismo sitio (la cookie de sesión es `SameSite=Strict`).
- **Backend** en Render (`render.yaml`): se crea como *Blueprint*. `npm run start:prod` aplica las migraciones y
  arranca; `validarEntorno()` no lo deja arrancar si la configuración es insegura.
- **Base** en Neon, región AWS US East (N. Virginia), la misma zona que el backend.

> **Nunca** pegar en el chat, en un commit ni en un archivo del repo la *connection string* de Neon, el
> `JWT_SECRET` ni contraseñas. Los secretos se cargan solo en los paneles de Render/Neon.

## 0. Antes de empezar

- Verificación en dos pasos activada en **GitHub** (y en Render/Vercel si lo ofrecen). Se entra a los tres
  servicios con GitHub: quien tenga esa cuenta tiene todo.
- Acceso de Render y Vercel al repositorio `tmr-gestion-club`.

## 1. Neon (base de datos)

1. Proyecto `tmr`, región **AWS US East (N. Virginia)**.
2. En **Connect**, copiar la *connection string* **directa** (con *Connection pooling* apagado) que termina en
   `?sslmode=require`. Se usa en los pasos 2 y 4.

## 2. Render (backend)

1. **New → Blueprint** → elegir el repo `tmr-gestion-club` (darle acceso a Render si lo pide). Render lee `render.yaml`.
2. Completar las dos variables que pide:
   - `DATABASE_URL`: la connection string de Neon.
   - `FRONTEND_ORIGIN`: la URL de Vercel con `https://` (ej. `https://tmr-club.vercel.app`). Si después se suma
     un dominio propio, se agrega separado por coma: `https://tmr-club.vercel.app,https://clubtmr.com.ar`.
3. `JWT_SECRET` lo genera Render solo. `NODE_ENV=production` y `TRUST_PROXY_SALTOS=2` ya vienen en el Blueprint.
4. Esperar el primer deploy. La URL del servicio (ej. `https://tmr-backend.onrender.com`) va en el
   `destination` de `Frontend/vercel.json`.
5. Comprobar: `https://<servicio>.onrender.com/health` responde `{"estado":"ok"}`.

## 3. Vercel (frontend)

1. **Add New → Project** → importar `tmr-gestion-club`.
2. **Root Directory: `Frontend`**. Framework: Vite (lo detecta solo). No hace falta ninguna variable de entorno
   (en producción la API se llama con rutas relativas `/api`).
3. El nombre del proyecto define la URL (`<nombre>.vercel.app`): tiene que coincidir con `FRONTEND_ORIGIN`.

## 4. Cargar los datos y los usuarios (desde la compu, una sola vez)

Con las migraciones ya aplicadas por Render. En PowerShell, dentro de `Backend/`. `Read-Host` pide el valor sin
que quede guardado en el historial de la terminal:

```powershell
$env:DATABASE_URL = Read-Host "Connection string de Neon"

# Importar los Excels (solo corre sobre una base sin datos). Primero simulando:
npm run importar-excel -- --simular
npm run importar-excel

# Usuarios reales (contraseña de 10+ caracteres, distinta para cada uno). Repetir por cada persona:
$env:TMR_PASSWORD = Read-Host "Contraseña"
npm run crear-usuario -- --usuario <nombre> --email <email> --rol ADMIN      # o JEFE / AYUDANTE
Remove-Item Env:TMR_PASSWORD

# Al terminar, que la terminal deje de apuntar a la base pública:
Remove-Item Env:DATABASE_URL
```

Con el primer Admin alcanza: el resto de las cuentas se crea desde la página **Usuarios y roles**.

Los usuarios de desarrollo (`admin`, `ayudante`) **no** se crean en producción.

### Correo para "Olvidé mi contraseña" (Brevo)

Sin esto la página funciona igual, pero quien pida recuperar la contraseña ve un aviso de que el envío no está activado.

1. Crear una cuenta gratuita en [brevo.com](https://www.brevo.com) (300 correos por día).
2. **Remitente:** en *Settings → Senders, domains, IPs → Senders*, agregar el email del club y confirmarlo con el
   código de 6 dígitos que llega. Con un Gmail funciona, pero Brevo reemplaza la dirección visible por una propia y es
   más fácil que caiga en spam; con dominio propio se autentica el dominio ahí mismo y eso no pasa.
3. **Clave:** en *Settings → SMTP & API → API keys*, generar una y copiarla (se muestra una sola vez).
4. **IPs:** en *Settings → Security → Authorized IPs*, desactivar el bloqueo de IPs desconocidas para las API keys: las
   de Render cambian y, si no, los envíos se cortan.
5. **Render** → `tmr-backend` → *Environment*: agregar `MAIL_BREVO_API_KEY` (la clave) y `MAIL_FROM_EMAIL` (el
   remitente confirmado) y guardar. Render no las pide solo en un servicio que ya existe.
6. En **Usuarios y roles**, cargarle el email a cada cuenta: sin email no hay a dónde mandar el enlace.
7. Probar con una cuenta propia. Si no llega: spam, después *Transactional → Logs* en Brevo y los *Logs* de Render
   (buscar "Recuperación de contraseña").

El enlace usa la **primera** URL de `FRONTEND_ORIGIN`.

## 5. Dominio propio (opcional)

1. Vercel → proyecto → **Settings → Domains** → agregar el dominio y cargar en el proveedor (NIC.ar, Cloudflare…)
   los registros DNS que indica Vercel. El certificado https es automático.
2. Render → `FRONTEND_ORIGIN`: agregar `https://<dominio>` (separado por coma) y guardar (se redeploya solo).

## 6. Comprobaciones después de publicar

- La página carga con candado (https), se puede ingresar y no hay errores en la consola del navegador
  (sobre todo de *Content-Security-Policy*).
- En **Actividad**, el ingreso figura con la IP real de quien entró (no una IP de Vercel). Si todas las IPs son
  iguales, revisar `TRUST_PROXY_SALTOS`.
- Cabeceras: `curl -I https://<dominio>` muestra `Content-Security-Policy`, `Strict-Transport-Security`, etc.

## 7. Demo pública (segundo despliegue, datos ficticios)

Todo separado del sistema del club: otra base, otro servicio de Render y otro proyecto de Vercel.

1. **Neon:** un **proyecto nuevo** (`tmr-demo`). Un *branch* de la base real copiaría sus datos: no usarlo.
2. **Render:** *New → Web Service* (no Blueprint) sobre este repo. Root Directory `Backend`, build
   `npm ci --include=dev && npm run build`, start `npm run start:prod`, health check `/health`. Variables:
   `NODE_ENV=production`, `DEMO_MODE=true`, `NODE_VERSION=24`, `TRUST_PROXY_SALTOS=2`, `DATABASE_URL` (la de `tmr-demo`),
   `JWT_SECRET` (nuevo, distinto del real) y `FRONTEND_ORIGIN` (la URL de Vercel de la demo).
3. **Vercel:** *Add New → Project* sobre este repo, Root Directory `Frontend`. Variable: `VITE_DEMO_MODE=true`.
   En `Frontend/vercel.json`, antes de la regla de `/api` del club, va una regla igual para la demo con
   `"has": [{ "type": "host", "value": "<demo>.vercel.app" }]` y `destination` en el backend de la demo.
4. **Datos ficticios**, desde la compu y en PowerShell dentro de `Backend/`:

```powershell
$env:DATABASE_URL = Read-Host "Connection string de la base DEMO"
$env:ALLOW_DEMO_SEED = "true"
npm run seed:demo      # muestra el servidor de la base y pide confirmación
Remove-Item Env:DATABASE_URL, Env:ALLOW_DEMO_SEED
```

Para reiniciar la demo se repite el paso 4. El código se actualiza solo con cada `git push`, igual que la página del club, pero
los datos no: cuando se suma algo a `seedDemo.ts` (usuarios, cuentas del portal…) también hay que repetirlo.

## Cambios posteriores

`git push` a `main` → Vercel y Render publican solos (Render solo si cambió `Backend/` o `render.yaml`).
Las migraciones nuevas se aplican solas al arrancar. Probar siempre antes en la compu (`npm test`).
