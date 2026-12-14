# Xuchil

Xuchil is a production-floor app for a food workshop. It tracks raw materials and finished goods, runs products through configured process steps, records orders and deliveries, and keeps worker attendance and production history in one place.

## Users and roles

Sign-in is an email and password stored in this app. There is no external identity provider.

Two flags decide what someone can do:

- **Administrator** (`AuthUser.isAdmin`). Manages users, sees workshop-wide analytics, downloads annual reports, and can correct attendance.
- **Worker**. Uses process control, the logbook, inventory, orders, and their own attendance. Sees only their own task stats. Cannot open `/reports`.

A worker can be permanent or temporary. Temporary workers have an end date (`expiresAt`) shown on their profile.

Workers who are not clocked in, or who left a shift open from a previous day, can read data and use attendance. They cannot create or change other records until that shift is fixed. An administrator adjusts a previous day's open shift.

## Functional requirements

### Login (`/login`)

- Sign in with email and password.
- A forgotten password tells the user to ask an administrator. The app does not email a reset link.
- `/` redirects to `/login`.

### Process control (`/process-control`)

- See production runs that are in progress or paused, and open the current step.
- **Nueva producción** (`/process-control/new-production`): pick a product, a variant, and a process template, then walk the steps and record results.
- **Tareas pendientes** (`/process-control/pending-tasks`): resume a run already started.
- **Plantillas de proceso** (`/process-control/templates`): view and edit configured processes.
- **Nuevo proceso** (`/process-control/new-process`): create a process template and its steps.
- **Tiempos de ciclo** (`/process-control/cycle-times`): review how long completed productions took.

### Logbook (`/logbook`)

- List completed process runs and tasks, and filter them.
- **Detalle** (`/logbook/detail-process`): open one run or step and see who did it, when, and how long it took.

### Inventory (`/inventory`)

- **Productos** (`/inventory/products`): search and sort finished-goods stock. `/inventory` opens this page.
- **Materia prima** (`/inventory/raw`): search and sort raw-material stock.
- **Nuevo producto**, **nuevo producto base**, and **nueva materia prima**: register a product variant, a base product, or a raw material.
- **Detalle** (`/inventory/details/[id]`): open one inventory item.

Product SKUs and raw-material codes come from counters stored in the database. Restarting the server does not reset them.

### Orders (`/orders`)

- **Entregas** (`/orders/deliveries`): list orders and filter by status, date, and delivery type. `/orders` opens this page.
- **Nuevo pedido** (`/orders/deliveries/new-order`): create an order.
- **Pedido** (`/orders/deliveries/[orderId]`): view one order. **Editar** updates it.
- **Calendario** (`/orders/calendar`): see orders on a month calendar and open or create one from a day.

### Attendance (`/attendance`)

- Clock in and clock out.
- Review shift history.
- Administrators can correct a shift and must record a reason.

### Profile (`/user`)

- View name, job role, email, phone, and temporary end date.
- Edit the profile (`/edit_user`) and sign out.
- Administrators also open user management (`/create_user`), analytics, and reports from this page.

### Analytics (`/analytics`)

- Administrators see task counts, orders, inventory (low stock and upcoming expiry), and production waste.
- Workers see only their own task counts.

### Reports (`/reports`)

- Administrators download an annual report PDF. Other users are sent away from this page.

## Third-party integrations

This project does not use Auth0, Stripe, HubSpot, or another outside service for login, payments, or CRM. Accounts, sessions, and the annual report PDF are handled in the app. Browser tests run locally with Selenium. See `SELENIUM_QUICKSTART.md`.

## Tech stack

Next.js (React) and TypeScript. The interface and the API are one app.

- **Database:** SQLite with Prisma
- **Other packages:** Zod, bcrypt, jose (login sessions), pdf-lib (report PDFs)
- **Tools:** Node.js 24, pnpm, Selenium for browser tests

Docker is not used.

## Prerequisites

In order to run this project, a few technologies are required:

- [Node.js](https://nodejs.org)

If you have these installed already, you can skip to [running this project](#running-this-project).

Node.js is what allows us to write all our applications in JavaScript. Usually, JavaScript is run only in a web browser. By building on top of Node.js, we can write code that is executed on the server, simpler to write, and/or more secure.

### Installing Node

#### Node for Windows

On windows, you can install node from the [Node.js downloads page](https://nodejs.org/en/download). Make sure you install the LTS (long-term support) version! Download and run the installer.

:warning: If shown a check box to install "tools for native modules" make sure you check the box before clicking next :warning:

Once the installation is finished (and you have restarted your computer if prompted), you can continue to [installing pnpm](#installing-pnpm).

#### Node for Mac/Linux

It is recommended to use [node version manager (nvm)](https://github.com/nvm-sh/nvm) to install and run node on Mac/Linux. You can install is by using the command found [here](https://github.com/nvm-sh/nvm#installing-and-updating) in your terminal application. Alternatively, you can follow the installation instructions in the [windows instructions](#node-for-windows).

Once you have installed node version manager installed, run the following commands in your terminal:

```bash
nvm install --lts # Install latest version of Node.js
nvm install-latest-npm # Update npm to latest version
```

These commands do the following:

1. Install the long-term support (LTS) version of Node. The LTS version is the version of Node that will receive security updates the longest.
2. Update the node package manager (npm) to the latest version.

This completes your installation of Node!

### Installing pnpm

pnpm is required. The setup commands below use it, including `pnpm prisma` and `pnpm db:attendance-index`. Install it after Node.js:

```bash
npm install -g pnpm
```

Optional: alias `npm` and `npx` to pnpm in your home shell config.

```bash
# Linux
echo 'alias npm="pnpm"' >> ~/.bashrc

# Mac
echo 'alias npm="pnpm"' >> ~/.zshrc
```

## Running This Project

These steps assume Node.js and pnpm are already installed.

### Environment

Copy [`.env.example`](.env.example) to `.env` and set a long random `SESSION_SECRET`. The app will not start without it. Leave `DATABASE_URL` as `file:./dev.db` for local SQLite.

Optional:

- `CORS_ALLOWED_ORIGINS`: only if a browser on another origin calls `/api`. Leave it unset for normal local use.
- `SESSION_COOKIE_NAME`: only if two copies of the app run on the same host and must not share a login cookie. The default name is `session`.
- `BROWSER`: `edge` or `chrome`, used by the Selenium tests only.

### Database

From the project root:

```bash
pnpm install
pnpm prisma generate
pnpm prisma db push
pnpm db:attendance-index
pnpm prisma:seed:clean
```

`pnpm install` also runs `prisma generate`. `db push` creates or updates the SQLite file from `prisma/schema.prisma`. There is no `prisma/migrations` folder. `db:attendance-index` adds the rule that a worker can have only one open shift.

`pnpm prisma:seed:clean` loads units, the two job roles, and one administrator. It clears existing application data first.

One command does install, schema, attendance index, clean seed, and starts the dev server:

```bash
pnpm clean:init:start
```

If dependencies are already installed:

```bash
pnpm clean:init:offline:start
```

For demo products, processes, orders, and attendance instead of the empty workshop, use `pnpm prisma:seed:demo` or `pnpm demo:init:start`.

### Authentication

After the clean seed, sign in at [http://localhost:3000](http://localhost:3000) with:

- Email: `admin@xuchil.com`
- Password: `Admin123`

Create more users from **Gestión de usuarios** while signed in as that administrator, or from the terminal with `pnpm user:create`. An administrator resets a forgotten password with `pnpm tsx scripts/reset-password.ts`.

### Start the dev server

If the database is already initialized:

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

## Migration

No import from a partner system is required. Apply the schema and seeds the same way as in [Running This Project](#running-this-project). Commands in `scripts/` maintain users and inventory. They do not load outside data. See `scripts/README.md`.

## Production Deployment

This repository does not configure AWS, Azure, or another cloud provider. `Procfile` runs a release command (schema and attendance index) and a web process (`pnpm start`). Point `DATABASE_URL` at a persistent path so the SQLite file, including stock counters, survives restarts.

Copy [`.env.example`](.env.example) to `.env`, or set the same variables on the host. Prisma reads `.env` and does not read `.env.local`. `SESSION_SECRET` must be the same on every instance. On a host with a temporary disk, do not leave `DATABASE_URL` on the default `file:./dev.db`. `CORS_ALLOWED_ORIGINS` is the same optional setting as in [Environment](#environment).

Recommended startup on a fresh host:

```bash
pnpm install
pnpm prisma generate
pnpm prisma db push
pnpm db:attendance-index
pnpm prisma:seed:clean
pnpm build
pnpm start
```

Or use `pnpm clean:init:prod:start` / `pnpm clean:init:prod:offline:start`.

For demo/test data (development), replace `pnpm prisma:seed:clean` with `pnpm prisma:seed:demo`, or use `pnpm demo:init:prod:start` / `pnpm demo:init:prod:offline:start`.

Serve the app over HTTPS in production. Session cookies are marked `Secure` when `NODE_ENV=production`.

### Production troubleshooting

Open `/api/health` on the deployed host. It reports whether `SESSION_SECRET` is configured, whether SQLite is reachable, and whether CORS allowlist is enabled.

| Signal | Likely cause |
| --- | --- |
| Browser console shows `blocked by CORS policy` or failed `OPTIONS` | Cross-origin client without `CORS_ALLOWED_ORIGINS` |
| `401` on `/api/*` after a successful login | Missing or mismatched `SESSION_SECRET`, or session cookie not sent |
| Redirect loop to `/login` | Invalid session cookie, HTTP instead of HTTPS, or blocked cookie |
| `502`, timeout, or blank page | Build/start failure, wrong port, or platform health check |
| `500` on login | SQLite not initialized, missing migrations/seed, or non-persistent database |

## Documentación y Capacitación

### Manuales de capacitación para usuarios finales
- [Manual del Operador](docs/manual-operador.pdf) — Guía práctica paso a paso para operadores de planta: acceso, consulta y entradas de inventario, control de producción con cronómetro, registro de resultados y seguimiento de pedidos.
- [Manual del Administrador](docs/manual-administrador.pdf) — Guía para administradores dentro de la aplicación: alta y vigencia de personal permanente y temporal, registro de materias primas y productos, configuración de plantillas, bitácora global y cancelación de pedidos.

### Documentación técnica (desarrolladores)
- [Guía Técnica y Flujo del Fork](docs/guia-tecnica-fork.pdf) — Arquitectura, modelos Prisma, reglas FIFO, scripts administrativos por consola, comandos de inicialización/verificación y flujo Git (`origin` vs. `upstream`).

## Learn More

### Learn Next.js

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.
- [Official Next.js Examples](https://github.com/vercel/next.js/tree/canary/examples)
- [Official Next.js with Prisma Example](https://github.com/prisma/prisma-examples/tree/latest/typescript/rest-nextjs-api-routes)

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js/) - your feedback and contributions are welcome!

### Learn Prisma

To learn more about Prisma, take a look at the following resources:

- [Prisma Documentation](https://www.prisma.io/docs)
- [Learn Prisma](https://www.prisma.io/learn)
- [Official Prisma Examples](https://github.com/prisma/prisma-examples)
