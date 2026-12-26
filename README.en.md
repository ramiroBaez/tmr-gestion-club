# TMR · Table tennis club management

[Español](README.md) · **English**

A web app to run a table tennis club: students, monthly fees, drop-in classes, expenses, payroll and tournaments. It replaced the two Excel workbooks the club used for bookkeeping and tournament sign-ups, and **it is in real use today**. The interface is in Spanish.

## Demo

| | |
|---|---|
| Link | https://tmr-demo-club.vercel.app |
| Admin | `admin-demo` / `Demo-TMR-2026` |
| Manager | `jefe-demo` / `Jefe-TMR-2026` |
| Assistant | `ayudante-demo` / `Ayuda-TMR-2026` |
| Student portal (`/portal`) | `alumno-demo@example.com` / `Alumno-TMR-2026` |

> All demo data is **fictitious**: names are generated with Faker and phone numbers do not exist. The backend runs on a free tier, so the first sign-in may take about a minute.

## Screenshots

<table>
<tr>
<td width="50%"><img src="docs/capturas/panel.png" alt="Monthly dashboard"><br><sub>Monthly dashboard</sub></td>
<td width="50%"><img src="docs/capturas/cobrar.png" alt="Collections"><br><sub>Collections</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/capturas/alumnos.png" alt="Students"><br><sub>Students</sub></td>
<td width="50%"><img src="docs/capturas/torneos.png" alt="Tournaments"><br><sub>Tournaments</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/capturas/resumen-anual.png" alt="Yearly summary"><br><sub>Yearly summary</sub></td>
<td width="50%"><img src="docs/capturas/login.png" alt="Demo sign-in"><br><sub>Demo sign-in</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/capturas/portal.png" alt="Student portal"><br><sub>Student portal</sub></td>
<td width="50%"><img src="docs/capturas/ficha.png" alt="Student profile"><br><sub>Student profile</sub></td>
</tr>
</table>

## Features

- **Monthly dashboard:** income by payment method, expenses, profit and who owes money.
- **Students:** skill divisions, family groups with discounts, scholarships and exemptions.
- **Fees:** full month or per class, with computed statuses (paid, due, upcoming, inactive, exempt).
- **Collections:** this month's debtors, each with a ready-to-send WhatsApp reminder.
- **Drop-in classes, recurring and one-off expenses, staff paid by the hour plus extras.** Shows how much cash each staff member collected in the month.
- **Tournaments:** sign-ups by category or age group, partial payments and closing.
- **Student portal:** fees, payments and balances, transfer reports and PDF receipts.
- **Yearly summary** (with Excel export) and **audit log** (who changed what, before and after).
- **Importer** for the original spreadsheets (samples in [`ejemplos/`](ejemplos/)).

## Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS v4, React Router, React Hook Form, Zod |
| Backend | Node.js, Express 5, TypeScript, Prisma, Zod |
| Database | PostgreSQL |
| Tests | `node:test` against a separate database |

## Architecture

```
browser ──► Vercel (web + https + /api) ──► Render (API) ──► Neon (PostgreSQL)
```

- **Monorepo** with two independent npm packages: `Frontend/` and `Backend/`.
- **Deployment:** Vercel serves the web app and rewrites `/api` to the backend on Render, keeping the session same-site. The demo is a second deployment of the same code with its own database.
- **Authentication:** JWT in an `httpOnly`, `SameSite=Strict` cookie. No public sign-up: a script creates the first admin, who adds everyone else from the app. Forgotten passwords are reset through an emailed link.
- **Student portal:** students, or their parents, join by invitation to see fees, payments and balances. Its accounts and sessions are separate from the staff ones, and it emails payment reminders. Families can report a bank transfer with its reference number or a photo, and staff confirm it. Every payment gets a numbered receipt, as a PDF and by email.
- **Home screen shortcut:** both the staff app and the portal can be added to a phone or desktop.
- **Roles:** Admin can do everything. Manager can too, except for users and roles. Assistant manages students, drop-in classes, sign-ups and collections, with no access to expenses, payroll, profit or settings.
- **Audit:** every change is logged and kept for 2 years.
- **Security:** `Origin` checks, login and per-IP rate limits, security headers, and the server refuses to start in production with an unsafe configuration.

## Running locally

Requirements: Node.js 24 and PostgreSQL (for example with Docker):

```bash
docker run -d --name tmr-dev-db -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=tmr -p 5432:5432 postgres:16
```

1. Copy `Backend/.env.example` to `Backend/.env` and set `DATABASE_URL` and `JWT_SECRET`.
2. Copy `Frontend/.env.example` to `Frontend/.env.local`.
3. Install and set up the database:

```bash
cd Backend
npm install
npx prisma migrate deploy
npx prisma generate
cd ../Frontend
npm install
```

4. Load fake data. The seed **wipes the database**, so it requires `ALLOW_DEMO_SEED=true`, refuses to run if there are non-demo users and asks for confirmation.

```bash
cd Backend
ALLOW_DEMO_SEED=true npm run seed:demo                       # Git Bash, macOS or Linux
# PowerShell: $env:ALLOW_DEMO_SEED="true"; npm run seed:demo; Remove-Item Env:ALLOW_DEMO_SEED
```

5. From the repo root, `npm run dev` starts the `tmr-dev-db` container, the API and the web app (http://localhost:5173).

## Tests

```bash
cd Backend
npm test
```

It creates a `<name>_pruebas` database on the same server and runs everything there, leaving your working database alone.
