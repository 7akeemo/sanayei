# Sanayei (صنايعي) — a site for ordering craftsmen (front end + back end)

A complete project for a website that connects clients with craftsmen such as carpenters, plumbers and electricians.
The client orders a craftsman when something at home breaks, the craftsman sees the requests, accepts them and finishes them,
and the admin reviews identity verification and manages the whole site.

The project is built in Arabic and English (a language toggle button, and the direction switches RTL/LTR),
has a dark mode, separate pages (React Router), and three interfaces: **client**, **craftsman** and **admin** (the panel entry appears to admins only).

---


---

## Live deployment (the running version)

The project is deployed and running at **https://sanayei.onrender.com** — the front end and the API on one
address (the Express server serves the built `dist/` folder too).

| Part | Where it runs |
|---|---|
| The app (front end + API) | Render, web service `sanayei` (Node, **Free** plan). The free instance sleeps after 15 minutes without traffic, and the first request after that can take about 50 seconds |
| The database | MongoDB Atlas, cluster `cluster0`, database `sanayei` |
| OTP email | Brevo SMTP (see the Email setup section) |
| The source code | https://github.com/7akeemo/sanayei (branch `main`) |

To deploy a change: push to `main`, then open the service in the Render dashboard and choose
**Manual Deploy → Deploy latest commit** (pushing alone does not start a deploy on this service).
The build takes about a minute and the deploy page shows when the new version is live.

The super admin on the live site is the account in `ADMIN_EMAIL`, created automatically on start-up from
`ADMIN_EMAIL`/`ADMIN_PASSWORD` (see [`docs/admin-panel.md`](docs/admin-panel.md)). The demo accounts are the same ones listed below.

---

## Screenshots

Real screenshots of the running application (English interface, seeded demo data):

| Home | Craftsmen directory |
|---|---|
| ![Home](docs/screenshots/home.png) | ![Craftsmen](docs/screenshots/craftsmen.png) |

| FAQ | Login / Sign up |
|---|---|
| ![FAQ](docs/screenshots/faq.png) | ![Login](docs/screenshots/login.png) |

---

## Architecture

The project is split into two clear parts:

- **The front end (React + Vite + React Router):** the user interface — all the pages and components.
  The front end does not store any data itself; all it does is request the data
  from the back end and display it. Navigation between pages uses HashRouter so the site works
  from any static host with no configuration.
- **The back end (Node.js + Express):** the server — it receives requests on `/api`,
  and saves the data and returns it. The database is **MongoDB** (through the Mongoose library)
  with 11 collections: users, craftsmen, requests, reviews,
  chat messages, complaints, notifications, coupons, technical support messages,
  home profiles, and quotes.
  In Docker it runs as a separate `mongo` service, and locally it connects to the URL
  in the `MONGO_URI` variable (see [`docs/database.md`](docs/database.md)).

The two parts talk to each other through `fetch` from the `src/lib/api.js` file,
and Vite forwards any request starting with `/api` or `/uploads` to the server automatically (see `vite.config.js`).

Uploaded images are saved in the `server/uploads/` folder and split into two parts:

- **`uploads/public/`** — the craftsman's work gallery and request photos, served at `/uploads`
  (each craftsman has a folder named after them, and request photos are in `requests/<requestId>/`).
- **`uploads/private/`** — the verification documents (ID card and selfie). This folder
  is **not** available at `/uploads` at all; the document is read only from
  `GET /api/verifications/:craftsmanId/documents/:kind` by the account owner or an admin with the `verify` permission.

---

## Technologies used

- **React 18** — the user interface and the components.
- **React Router** — separate pages (HashRouter so it works from any static host).
- **Vite** — the build and fast-run tool + forwarding `/api` and `/uploads` requests to the server.
- **Express** — the back end server and the API endpoints.
- **MongoDB + Mongoose** — the database (11 collections), running as the `mongo` service in Docker.
- **bcrypt** (bcryptjs — with no native code) — hashing passwords before saving them, at cost 10.
- **nodemailer + OTP** — confirmation codes by email (with a demo mode that needs no real email).
- **multer** — image uploads (cards, selfies, work gallery).
- **Plain CSS with variables** — with no styling library, so the code stays easy to understand and explain.
- **SVG drawn in code** — the logo and all the icons (no emoji in the interface).
- **Leaflet + OpenStreetMap** — the live tracking map (free tiles, with no API key).
- **TypeScript (gradual)** — the server's types and its small files were converted (see [`docs/typescript.md`](docs/typescript.md)).
- **Vitest + Supertest** — automated API tests (274 tests against in-memory MongoDB).
- **Docker + nginx** — running the whole project with one command (`docker compose up --build`): front end + back end + MongoDB.

---

## How do you run the project?

You need Node.js (version 18 or newer) on your machine, **and a running MongoDB
database** — the easiest route: run the project with Docker (the "Running the project with
Docker" section below), because the `mongo` service runs on its own. And if you will run it with `npm run dev`
without Docker, install MongoDB Community on your machine or put an Atlas URL in the
`MONGO_URI` variable in the `.env` file (the default is `mongodb://localhost:27017/sanayei`).

```bash
# 1) go into the project folder
cd sanayei-react-project

# 2) install the libraries (once only)
npm install

# 3) run the front end and the back end together with one command
npm run dev
```

Then open the link that appears in the terminal (usually `http://localhost:5173`).
The server runs in the background on `http://localhost:3001`.

### Run commands

| Command | What it does |
|---|---|
| `npm run dev` | Runs the front end and the back end together (using `concurrently`) — this is what you will always use |
| `npm run dev:client` | Runs the front end only (Vite on port 5173) |
| `npm run dev:server` | Runs the back end only (Express on port 3001, with `tsx` for the TypeScript files) |
| `npm run build` | Builds a ready version of the front end (it comes out in the `dist/` folder) |
| `npm run preview` | Runs the `build` version so you can check the production bundle (the server must be running) |
| `npm test` | Runs the automated API tests (274 tests — on an in-memory MongoDB database) |
| `npm run typecheck` | Checks the TypeScript types in the server without generating files |
| `npm run build:server` | Converts the server's `.ts` files to `.js` in the `server-dist/` folder |

---

## Running the project with Docker

If you have Docker installed, you can run the whole project (front end + back end + the MongoDB
database) with one command — without installing Node.js or MongoDB on your machine.

### Requirements

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (Docker Compose comes with it)

### Running

```bash
docker compose up --build
```

- The first time it takes a while (it downloads the images and installs the dependencies).
- After that, open the site at: **http://localhost:8080**
- The back end is available directly at: **http://localhost:3001** (for trying and checking)

### Stopping

```bash
docker compose down
```

The data (accounts and requests) is kept in a named volume `mongo-data` belonging to the
MongoDB service, and the uploaded files are kept in the `server/` folder on your machine (a bind mount),
so nothing is lost when you stop or remove the containers — you can start it again at any time and find everything
as it was. To delete the database data permanently: `docker compose down -v`.

### Email (OTP)

If you want the verification codes sent by real email instead of demo mode, make a `.env`
file at the project root copied from `.env.example` and put the email details in it before running.
And if there is no `.env` file, the project runs normally and the OTP code is printed in the server screen.

### How is the work split?

| Service | Description | Port |
| --- | --- | --- |
| `frontend` | A built React site served by nginx (from `Dockerfile.frontend`) | 8080 |
| `backend` | An Express server (from `Dockerfile.backend`) | 3001 |
| `mongo` | A MongoDB 7 database (the data is in a named volume `mongo-data`) | 27017 |

- nginx forwards `/api` and `/uploads` requests to the back end automatically (see `nginx.conf`).
- The back end waits for MongoDB to be ready before it starts (a health check with `mongosh ping`),
  and the front end waits for the back end to be ready before it starts (a health check every 30 seconds).
- The back end image runs the server with `tsx` because the server imports TypeScript files
  (`server/db.ts`, `otp.ts` and `email.ts`) — and Node on its own cannot run them.

### Useful commands

```bash
docker compose up --build        # build and run (use it after any change in the code)
docker compose down              # stop and remove the containers (the data stays)
docker compose logs -f backend   # see the server screen (and the demo OTP codes)
docker compose restart backend   # restart the back end after editing server/
```

---

## Email setup (OTP) — the `.env` file

The OTP codes are sent by email through SMTP (the nodemailer library).
**If you set nothing up, the project runs normally in "demo mode":** the code is printed
in the server screen and appears in a "demo mode" box on the site — and that is enough to run the project locally.

To send real emails, copy the `.env.example` file as `.env` and fill in your details:

| Variable | What it does | Default |
|---|---|---|
| `EMAIL_HOST` | The sending server (SMTP) | `smtp.gmail.com` |
| `EMAIL_PORT` | The port (465 encrypted, or 587) | `465` |
| `EMAIL_SECURE` | `true` with 465, and `false` with 587 | `true` |
| `EMAIL_USER` | The sending email | — |
| `EMAIL_PASS` | The email password (for Gmail: an App Password, not the account password) | — |
| `EMAIL_FROM` | The name that appears to the recipient | the same as `EMAIL_USER` |

**Changing the email provider is done from the `.env` file only, with no change in the code:**
Gmail (with an App Password) or Zoho Mail (free with a custom domain such as `noreply@sanayei.app`)
or any other SMTP service — change `EMAIL_HOST` and the login details, and that is it.
The `.env` file itself is never uploaded with the project (your details stay on your machine).

---

## Demo accounts (the password for all accounts: `123456`)

| Account | Phone / email | Role |
|---|---|---|
| أحمد محمد | `01111111111` / `client@sanayei.local` | Client |
| سارة أحمد | `01111111112` / `sara@sanayei.local` | Client (for trying admin promotion) |
| علي حسن | `01111111113` / `ali@sanayei.local` | Client (for trying admin promotion) |
| عمر إبراهيم | `01000000001` / `omar@sanayei.local` | Craftsman |
| محمود عبد الله | `01000000002` / `mahmoud@sanayei.local` | Craftsman (has a demo request in his inbox) |
| كريم عادل | `01000000003` / `karim@sanayei.local` | Craftsman |
| حسن علي | `01000000004` / `hassan@sanayei.local` | Craftsman |
| مصطفى سعيد | `01000000005` / `mostafa@sanayei.local` | Craftsman |
| طارق محمود | `01000000006` / `tarek@sanayei.local` | Craftsman |
| إسلام أحمد | `01000000007` / `eslam@sanayei.local` | Craftsman |
| يوسف خالد | `01000000008` / `youssef@sanayei.local` | Craftsman |

> There is no seeded demo admin account — the super admin is created from the server settings
> (`ADMIN_EMAIL`/`ADMIN_PASSWORD` or `npm run create-admin`, see [`docs/admin-panel.md`](docs/admin-panel.md)).
> The admin logs in with their normal account from the login page,
> and the "Admin panel" link appears to them in the top bar; non-admins see no
> admin link at all, and if they try to open `/admin` they are sent back to the home page.

A step-by-step run through the whole flow with these accounts is in [`docs/walkthrough.md`](docs/walkthrough.md).

---

## Features

### The client interface
- Separate pages: home (hero + statistics + "How do you order?" + the trades), craftsmen, my requests, FAQ.
- A grid of 8 trades, and a craftsman directory with search, filtering and sorting
  (highest rated / nearest to your area).
- A complete craftsman page: bio, client ratings with their comments, work gallery, working hours, the "verified ✓" badge.
- Booking with a specific craftsman (at a preferred time from the craftsman's availability + "Urgent?") or a general request,
  and a booking is rejected automatically with an unavailable craftsman.
- **The home profile and maintenance reminders:** the client records their home appliances (air conditioner, water
  tank, water heater, others) with the last maintenance date and the maintenance interval, and the site shows the status
  of each appliance (its date has passed / its date is near / fine / no maintenance done yet) and the next
  maintenance date, and it sends a reminder in the notifications when the date comes (with a seasonal hint:
  air conditioner maintenance before summer and a water heater check before winter), and the "Book maintenance" button
  opens the booking form with the trade pre-selected.
- **Quote comparison:** from "My requests", the client presses "Request quotes"
  on any new request, so it is sent to the top 5 verified craftsmen in the trade, and each one
  sends their price and note, and the client compares them in one table (the price, the rating,
  the reliability, the time left before the quote expires — 24 hours) and accepts the best quote,
  so it turns into a normal booking with the same payment and warranty flow.
- **Urgent booking and smart matching:** the client marks their request "urgent" in the booking
  form, and from "My requests" sees "smart recommendations" — the top 3 verified craftsmen in
  the trade sorted by a smart cost (the area + the rating + availability now) with the cost
  detail for each one — and the "Assign the fastest available craftsman" button books the request for the first craftsman
  available now (the request stays new with no price) until the craftsman accepts at their price after
  seeing the photos of the problem. The craftsman controls their visibility from the "Available now" button in
  their dashboard, and the badge appears on the craftsman card and their page.
- "My requests" calculated automatically: a progress bar, the craftsman's number after acceptance, chat, payment, receipt,
  rating, "Book with him again", a complaint inside the warranty period (7 days).
- A favourite craftsman, notifications (bell), discount coupons, Arabic/English, dark mode.

### The craftsman interface
- A dashboard with statistics: new requests, in progress, completed jobs, **total income**, the rating.
- A requests box split: new / in progress / completed — accept at a price, reject, start, finish.
- **Quote requests:** a tab showing the broadcast requests in your trade (the problem description and its photos),
  and you send your quote (price + note) from the same card — and the quote is valid for 24 hours only,
  and if the client accepts it, it turns into a normal booking.
- Identity verification: uploading the card front and back + a live selfie from the camera, and the admin reviews it.
  **The verification gate (the Khamsat system):** an unverified craftsman is hidden from the directory and cannot accept requests
  (a clear banner in the worker dashboard), and their dues are held until they are verified — and the approval
  releases them automatically.
- Setting the working days and hours (the client books only at your available times).
- A work gallery (uploading photos of your work), editing the profile, an available / unavailable button.
- Chat with the client, mutual rating (rate the client after you finish), and the list of ratings you have received.

### The admin panel
- Identity verification review (accepting/rejecting the card and the selfie), managing users and craftsmen,
  managing requests and ratings, complaints, technical support, discount coupons,
  reports (revenue, commissions, jobs per trade, top craftsmen),
  and promoting registered accounts to admins with different permissions (super admin only).
- Requesting re-verification from any verified craftsman — they are suspended from the directory and cannot accept requests until
  they upload new documents and the admin accepts them.

---

## Documentation

The project is fully documented in Arabic — the functional documentation at the project root, and the rest of
the documentation in the `docs/` folder:

| File | Contents |
|---|---|
| [`FUNCTIONAL_DOCS.md`](FUNCTIONAL_DOCS.md) | **The functional documentation** — the ten user stories (US-1 to US-10) with acceptance criteria, each story tied to the actual API endpoints and request statuses |
| [`docs/api.md`](docs/api.md) | Every API endpoint, grouped by area (accounts and OTP, craftsmen and verification, requests and payment, quotes, tracking, ratings and chat, admin, data management) |
| [`docs/auth.md`](docs/auth.md) | Login and registration — the session, the roles, and the mandatory email confirmation |
| [`docs/admin-panel.md`](docs/admin-panel.md) | The admin panel — creating the super admin, the tabs, and the permissions |
| [`docs/payments.md`](docs/payments.md) | Payment and commission — how the amount, the discount and the 10% commission are calculated |
| [`docs/request-lifecycle.md`](docs/request-lifecycle.md) | The request lifecycle step by step, from booking to rating |
| [`docs/walkthrough.md`](docs/walkthrough.md) | A step-by-step run through the whole flow with the demo accounts |
| [`docs/testing.md`](docs/testing.md) | The automated tests — how to run them, what the 274 tests cover, and the in-memory test database |
| [`docs/database.md`](docs/database.md) | MongoDB — setup, Compass, the `db.json` migration, where the data is saved, and how to delete the demo data |
| [`docs/security.md`](docs/security.md) | What was hardened in this version (sessions, ownership, private documents, OTP) and what is still simulated |
| [`docs/file-map.md`](docs/file-map.md) | Every file in the project and what it does, plus the folder tree |
| [`docs/typescript.md`](docs/typescript.md) | The gradual TypeScript conversion — what is converted, the settings, the commands and the plan |
| [`docs/proposal.md`](docs/proposal.md) | The project proposal — problem, goals, scope, stakeholders, main features |
| [`docs/risks.md`](docs/risks.md) | Risk analysis — 7 risks (security, technical, operational) with probability, impact and a mitigation plan |
| [`docs/kpis.md`](docs/kpis.md) | Measurable success KPIs (response time, request completion rate, payment accuracy, user satisfaction...) |
| [`docs/diagrams.md`](docs/diagrams.md) | Diagrams in Mermaid — ERD (9 of the 11 collections), DFD (context + level 1), Use Case, Sequence (booking and payment), State (request states), Class |
| [`docs/test-plan.md`](docs/test-plan.md) | Test plan — 135 numbered test cases (TC-01 to TC-135) with inputs and expected output, tied to the actual API endpoints |
| [`docs/user-manual.md`](docs/user-manual.md) | User manual — separate for each role: client, craftsman, admin (steps in order + demo accounts) |

The diagrams are written in Mermaid and render automatically on GitHub and in most Markdown editors.
