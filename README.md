# TMR · Gestión de un club de tenis de mesa

**Español** · [English](README.en.md)

Sistema web para administrar un club de tenis de mesa: alumnos, cuotas, clases sueltas, gastos, sueldos y torneos. Reemplazó las dos planillas de Excel con las que el club llevaba el balance y las inscripciones, y **hoy está en uso real**.

## Demo

| | |
|---|---|
| Link | https://tmr-demo-club.vercel.app |
| Administrador | `admin-demo` / `Demo-TMR-2026` |
| Jefe | `jefe-demo` / `Jefe-TMR-2026` |
| Ayudante | `ayudante-demo` / `Ayuda-TMR-2026` |
| Portal de alumnos (`/portal`) | `alumno-demo@example.com` / `Alumno-TMR-2026` |

> Todos los datos de la demo son **ficticios**: los nombres se generan con Faker y los teléfonos no existen. El backend usa un plan gratuito, así que el primer ingreso puede tardar alrededor de un minuto.

## Capturas

<table>
<tr>
<td width="50%"><img src="docs/capturas/panel.png" alt="Panel del mes"><br><sub>Panel del mes</sub></td>
<td width="50%"><img src="docs/capturas/cobrar.png" alt="Cobrar"><br><sub>Cobrar</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/capturas/alumnos.png" alt="Alumnos"><br><sub>Alumnos</sub></td>
<td width="50%"><img src="docs/capturas/torneos.png" alt="Torneos"><br><sub>Torneos</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/capturas/resumen-anual.png" alt="Resumen anual"><br><sub>Resumen anual</sub></td>
<td width="50%"><img src="docs/capturas/login.png" alt="Ingreso a la demo"><br><sub>Ingreso a la demo</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/capturas/portal.png" alt="Portal de alumnos"><br><sub>Portal de alumnos</sub></td>
<td width="50%"><img src="docs/capturas/ficha.png" alt="Ficha del alumno"><br><sub>Ficha del alumno</sub></td>
</tr>
</table>

## Funcionalidades

- **Panel del mes:** ingresos por medio de pago, egresos, ganancia y quién debe.
- **Alumnos:** divisiones, grupos familiares con descuento, becas y exenciones.
- **Cuotas:** mes entero o pago por clases, con estados calculados (Pagó, Debe, Por vencer, Inactivo, Exento).
- **Cobrar:** deudores del mes con recordatorio de WhatsApp listo para enviar.
- **Clases sueltas, gastos fijos y variables, empleados y sueldos por hora con extras.** Muestra cuánto efectivo recibió cada persona del club en el mes.
- **Torneos:** inscripciones por categoría o por edad, pagos parciales y cierre.
- **Portal de alumnos:** cuotas, pagos y pendientes, aviso de transferencia y comprobantes en PDF.
- **Resumen anual** (se baja a Excel) y **registro de actividad** (quién cambió qué, con el antes y el después).
- **Importador** de las planillas originales (hay ejemplos en [`ejemplos/`](ejemplos/)).

## Stack

| Parte | Tecnologías |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS v4, React Router, React Hook Form, Zod |
| Backend | Node.js, Express 5, TypeScript, Prisma, Zod |
| Base de datos | PostgreSQL |
| Pruebas | `node:test` contra una base separada |

## Arquitectura

```
navegador ──► Vercel (web + https + /api) ──► Render (API) ──► Neon (PostgreSQL)
```

- **Monorepo** con dos paquetes npm independientes: `Frontend/` y `Backend/`.
- **Despliegue:** Vercel sirve la web y reenvía `/api` al backend en Render, así la sesión queda en el mismo sitio. La demo es un segundo despliegue del mismo código, con su propia base.
- **Autenticación:** JWT en una cookie `httpOnly` y `SameSite=Strict`. Sin registro público: el primer Admin se crea con un script y el resto desde la página "Usuarios y roles", con email y rol. Quien olvida la contraseña la recupera con un enlace por correo.
- **Portal de alumnos:** cada alumno, o su madre, padre o tutor, entra por invitación y ve sus cuotas, pagos y pendientes. Usa cuentas y sesiones separadas de las del club, y manda recordatorios de pago por mail. Con "Ya transferí" avisa un pago con el número de operación o una foto, y el club lo confirma. Cada pago genera un comprobante numerado, en PDF y por mail.
- **Acceso directo:** la gestión y el portal se pueden agregar a la pantalla de inicio del celular o la compu.
- **Roles:** el Administrador accede a todo. El Jefe también, salvo a usuarios y roles. El Ayudante gestiona alumnos, clases sueltas, inscripciones y cobros, sin ver gastos, sueldos, ganancias ni configuración.
- **Auditoría:** cada cambio queda registrado y se conserva 2 años.
- **Seguridad:** control de `Origin`, tope de intentos de login y de pedidos por IP, cabeceras de seguridad, y el servidor no arranca en producción con una configuración insegura.

## Correrlo localmente

Requisitos: Node.js 24 y un PostgreSQL (por ejemplo, con Docker):

```bash
docker run -d --name tmr-dev-db -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=tmr -p 5432:5432 postgres:16
```

1. Copiar `Backend/.env.example` a `Backend/.env` y completar `DATABASE_URL` y `JWT_SECRET`.
2. Copiar `Frontend/.env.example` a `Frontend/.env.local`.
3. Instalar y preparar la base:

```bash
cd Backend
npm install
npx prisma migrate deploy
npx prisma generate
cd ../Frontend
npm install
```

4. Cargar datos ficticios. El seed **borra la base**: por eso exige `ALLOW_DEMO_SEED=true`, se niega si hay usuarios que no son de la demo y pide confirmación.

```bash
cd Backend
ALLOW_DEMO_SEED=true npm run seed:demo                       # Git Bash, macOS o Linux
# PowerShell: $env:ALLOW_DEMO_SEED="true"; npm run seed:demo; Remove-Item Env:ALLOW_DEMO_SEED
```

5. Desde la raíz, `npm run dev` levanta el contenedor `tmr-dev-db`, la API y la web (http://localhost:5173).

## Pruebas

```bash
cd Backend
npm test
```

Crea una base `<nombre>_pruebas` en el mismo servidor y corre todo ahí, sin tocar la base de trabajo.

## Publicación

Guía paso a paso en [`PUBLICACION.md`](PUBLICACION.md).
