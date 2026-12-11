# Sanayei (صنايعي) — a site for ordering craftsmen (front end + back end)

A complete project for a website that connects clients with craftsmen such as carpenters, plumbers and electricians.
The client orders a craftsman when something at home breaks, the craftsman sees the requests, accepts them and finishes them,
and the admin reviews identity verification and manages the whole site.

The project is built in Arabic and English (a language toggle button, and the direction switches RTL/LTR),
has a dark mode, separate pages (React Router), and three interfaces: **client**, **craftsman** and **admin** (the panel entry appears to admins only).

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
`ADMIN_EMAIL`/`ADMIN_PASSWORD` (see the admin panel section). The demo accounts are the same ones listed below.

---

## Screenshots

Real screenshots of the running application (English interface, seeded demo data):

| Home | Craftsmen directory |
|---|---|
| ![Home](docs/screenshots/home.png) | ![Craftsmen](docs/screenshots/craftsmen.png) |

| FAQ | Login / Sign up |
|---|---|
| ![FAQ](docs/screenshots/faq.png) | ![Login](docs/screenshots/login.png) |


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
  in the `MONGO_URI` variable (see the "MongoDB database" section below).

The two parts talk to each other through `fetch` from the `src/lib/api.js` file,
and Vite forwards any request starting with `/api` or `/uploads` to the server automatically (see `vite.config.js`).

Uploaded images are saved in the `server/uploads/` folder and split into two parts:

- **`uploads/public/`** — the craftsman's work gallery and request photos, served at `/uploads`
  (each craftsman has a folder named after them, and request photos are in `requests/<requestId>/`).
- **`uploads/private/`** — the verification documents (ID card and selfie). This folder
  is **not** available at `/uploads` at all; the document is read only from
  `GET /api/verifications/:craftsmanId/documents/:kind` by the account owner or an admin with the `verify` permission.

---

## Security (what was fixed in this version)

- **Signed sessions (JWT + HttpOnly cookie):** every request identifies the user from
  `Authorization: Bearer <token>` or a `sanayei_session` cookie signed with `AUTH_SECRET`.
  There is no header that identifies the user on its own (like the old `x-user-id`) — any token
  not signed by the server is rejected with 401.
- **No self-promotion:** sign-up always gives `client` or `craftsman`. The first person
  to sign up does not become a super admin; the super admin is created from `ADMIN_EMAIL`/`ADMIN_PASSWORD`
  when starting the server, or with the command `npm run create-admin`.
- **Ownership checks on every route:** requests, chat, payment, ratings, complaints,
  notifications, favourites and image uploads are all restricted to the session owner (and the admin with their permission only).
  The `GET /api/requests` list returns to its owner: the admin sees everything, the craftsman sees their own requests and the
  open requests in their trade, and the client sees their own requests only.
- **Private verification documents:** random file names in `uploads/private/`, verification
  that the file is a real image from its first bytes, and serving on `/uploads` comes from
  `uploads/public` only, with `nosniff` and CSP headers.
- **The verification code (OTP):** generated with `crypto.randomInt`, stored hashed, locked after
  5 wrong attempts, and rate limited. The demo code appears in the response only if
  `NODE_ENV` is not `production` and `DEMO_OTP` is not `off` — in production it is sent by email only
  (and if email is not configured it returns 503 with a clear message).
- **The front end** saves the token in `localStorage` and sends it as `Authorization: Bearer`
  with `credentials: 'include'`, and clears the session on any 401.

Note: payment is still simulated (there is no real payment gateway) — it records the payment state and the dues
only. Connecting a real payment gateway is a separate step.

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
| `npm run preview` | Runs the `build` version so you can check it before delivery (the server must be running) |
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

## MongoDB database — setup and migration

The database is **MongoDB** (through Mongoose), and the models are in `server/models.ts`
(11 collections: users, craftsmen, requests, reviews, messages, complaints,
notifications, coupons, support, homeProfiles and quotes). The server connects to the URL in the
`MONGO_URI` variable (see `.env.example`) and retries if the connection fails at startup.

### How do you see the data? (MongoDB Compass)

- Download **MongoDB Compass** (free from the MongoDB site) and open it.
- Connect to the URL `mongodb://localhost:27017` — you will find a `sanayei` database
  with the eleven collections inside it, and every record is a JSON document you can browse and edit.
- In Docker the `27017` port is published on your machine, so Compass works with the
  `mongo` container at the same URL with no extra configuration.

### Moving your old data from `db.json` (the migration command)

If you have accounts and data in the old `server/db.json` file (from an old Docker version,
for example), move them to MongoDB with one command — without losing any account or role:

```bash
npm run migrate
```

The script (`server/migrate-from-json.js`) reads `db.json` and imports it into MongoDB
while keeping the ids and the roles as they are (the super admin stays a super admin),
and it is safe to re-run (it updates what exists instead of duplicating it). And if the database
is empty to begin with, the server plants the demo data automatically on the first run
(11 users + 8 verified craftsmen + one request).

> The `db.json` file is still in the project as an import source for the migration only —
> the server itself no longer reads from it or writes to it.

---

---

## Automated tests (API Tests)

The project has automated tests for the API endpoints using **Vitest + Supertest**,
which test the real back end (Express) without starting a server on the port.

### Running

```bash
npm test
```

The command runs all the tests once and shows the result on the screen —
the test files run sequentially (`--fileParallelism=false`) because each file
starts its own in-memory MongoDB instance.
All the tests must pass (274 tests) before delivery.

### What do the tests cover?

The tests are in 16 files — 14 API test files in `server/` (`server.test.js` for the accounts,
requests, payment and admin routes, `email-verification.test.js` for enforcing email confirmation,
`role-separation.test.js`, `security-hardening.test.js`, 3 files `security-fixes-*.test.js` for the
security audit fixes, and 7 files `features-*.test.js` for detailed ratings, request photos,
cancellation fees and reliability, the home profile and maintenance reminders, quote comparison,
urgent booking and smart matching, and live tracking) plus 2 unit test files in `src/lib/`
(`chat.test.js` for the chat rules and `roles.test.js` for the route guards). Between them they cover the complete
usage cycle (tied to the user stories in `FUNCTIONAL_DOCS.md`):

| Group | What it tests |
|---|---|
| Registration and email confirmation (US-1) | Registering a new client, requesting an OTP code, rejecting a wrong code, confirming the correct code, rejecting an already registered email |
| Enforcing email confirmation (`email-verification.test.js`) | A new account returns `emailVerified: false`, and every site feature is locked for it with 403 (`code: email_verification_required`) — booking, the request list, chat, quotes, favourites, the home profile, notifications, and uploading photos and verification documents — while `/api/me`, login and public browsing work so the user can confirm, and after entering the correct code booking and favourites work, and a seed account is confirmed from the start, and the super admin does not need confirmation |
| Logging in (US-1) | Login with the phone, login with the email, rejecting a wrong password |
| The craftsman directory and booking (US-2) | Fetching the craftsmen with their rating and number of jobs, booking a new request, rejecting a booking with an unavailable craftsman, rejecting a booking with missing data |
| The request lifecycle and payment (US-3 and US-4) | Rejecting acceptance with no price, rejecting an illogical transition (`new → done`), accepting at a price of 300, payment and the 10% commission calculation (a commission of 30 and a payout of 270), rejecting a second payment, starting the job, finishing the job (releasing the payment + a 7-day warranty) |
| Rating (US-7) | Rejecting a rating outside 1–5, rating a finished job, rejecting a second rating for the same request, the rating appearing in the craftsman directory |
| Registering a new craftsman (US-5) | Registering a craftsman creates a craftsman profile with verification status `none` |
| The Khamsat-style verification system (US-3 and US-5) | The directory contains verified craftsmen only, rejecting acceptance of a request from an unverified craftsman (403), holding the dues at completion if the craftsman is not verified, releasing the held dues on approval, requesting re-verification (suspension + rejecting acceptance), re-uploading + approval, not withdrawing released dues |
| Password hashing with bcrypt (US-1) | A new registration stores a bcrypt hash (`$2b$`), logging in with an old SHA-256 hash succeeds and is upgraded to bcrypt automatically, a wrong password is rejected for both hashes (and the old one stays old until a successful login) |
| Security audit fixes | Protecting the two clear-data endpoints for the super admin, hiding the identity fields and the phone from the public response (with the phone appearing to the client after acceptance), closing the price/craftsman change bypass, upload restrictions (images up to 5MB), preventing the work from starting before payment, refunding on cancellation after payment, preventing the promotion of a banned user |
| Detailed documented ratings (Feature 2) | Saving the four dimensions (cleanliness / punctuality / tidiness / quality) with the rating, rejecting a dimension score outside 1–5 or not a number (400), a rating without dimensions still works, the average of each dimension from the ratings that have that dimension only (and missing dimensions are zero), and `verifiedJob: true` on ratings of finished jobs |
| Request photos and completion photos (Feature 3) | The request owner uploading photos of the problem for a new request and saving their links, rejecting a file that is not an image (400), rejecting a non-owner (403), rejecting an upload for a request that is not new (400), rejecting more than 5 photos for the request (400), rejecting 6 photos in one go (400), the craftsman uploading completion photos for an ongoing request, rejecting the client uploading completion photos (403), rejecting completion photos for a new request (400), and uploading photos for a non-existent request (404) while clearing the uploaded files |
| Cancellation fees and the reliability score (Feature 4) | Free cancellation more than 3 days before the appointment (a zero fee and a full refund), late cancellation 2 hours before the appointment (a 20% fee = 60 EGP out of 300 and a 240 refund + a `cancellation_fee` notification for the craftsman), cancellation with no appointment set being free, cancelling an unpaid request with no refunded amount, the craftsman cancelling with no fee, and `reliabilityScore` as `null` with no history, 67 after two finished jobs and one cancellation by the craftsman |
| The home profile and maintenance reminders (Feature 5) | Creating a profile with appliances (each appliance gets an `id`), the statuses calculated in the GET (overdue/soon/fine/not done yet + the next maintenance date), replacing the appliances with the PATCH while keeping `lastReminderAt` for the appliances that remain, "maintenance done" setting today's date with the status becoming fine, the reminder sending a `maintenance_due` notification for what is due only and a second call immediately sending zero (a 7-day duplicate guard), ownership (another client gets 404), validation (a wrong type, a zero interval and an empty name → 400), the craftsman being rejected with 403, and unit tests for the rules engine (a summer hint for the air conditioner in May, a winter hint for the water heater in November, and no hint in January) |
| Quote comparison (Feature 6) | A broadcast from the request owner notifying the verified plumber with a `quote_request` notification and recording `broadcastAt`, a broadcast from a non-owner 403, a broadcast on an accepted request 400, a re-broadcast not notifying someone who already sent a quote, sending a quote from a verified craftsman (201 and `expiresAt` 24 hours later and a `quote_received` notification for the client), a second quote from the same craftsman 400, a quote from an unverified craftsman 403, a quote at a zero price 400, a quote on an accepted request 400, the quotes list (the request owner sees everything sorted by price, the craftsman sees their own quote only, and a stranger 404), accepting a quote (the request is accepted at the price and the craftsman, and the rest of the quotes are rejected and a `quote_accepted` notification), accepting from a non-owner 403, rejecting a quote (and a second rejection 400), accepting an expired quote 400 with `displayStatus: expired`, and `GET /api/quotes/open` (the broadcast requests in the craftsman's trade with `myQuote` and without the client's data, and as a client 403) |
| Urgent booking and smart matching (Feature 7) | Unit tests for the cost engine (the same area is cheaper, a higher rating is cheaper, available now is cheaper, no rating gives a rating cost of 50, and the top 3 sorted by cost with unverified and different-trade craftsmen excluded, and a cost tie broken by the number of finished jobs), the recommendations for the request owner (3 sorted by cost with the cost detail and the craftsman's data) and a stranger 404 and an empty trade giving an empty list, automatic assignment (it skips the first unavailable one and assigns the second, and the request stays `new` with no price + an `auto_assigned` notification for the craftsman), acceptance by a craftsman who is not the assigned one 403, acceptance by the assigned craftsman at their price works, accepting a quote cancelling the automatic assignment (the client's choice is what applies), assigning on an already assigned request 400, assigning from a non-owner 403, the fallback when the second one becomes unavailable (the third is assigned), nobody available 409 with the recommendations, a request that is not urgent 400, and toggling "available now" from the craftsman's profile reflecting in `GET /api/craftsmen/:id` |
| Live tracking and arrival time (Feature 8) | Starting tracking from the assigned craftsman (200 and status `on_my_way` and an expected time of 25 and a `craftsman_on_way` notification for the client), starting with no time (the default 30), a zero time or 200 minutes → 400, starting from the client or from another craftsman → 403, starting on a new request → 400, starting twice → 400, starting without login 401 and a non-existent request 404, confirming arrival after starting (status `arrived` + a `craftsman_arrived` notification), arriving without starting → 400 and arriving from another craftsman → 403, and resetting the tracking when the job starts or the request is cancelled (status `none` and time `null`) |

### A test database — your real data stays safe

The tests **never touch the real MongoDB database**:

1. Before running, the tests start MongoDB in memory (`mongodb-memory-server`)
   — a temporary database that is created and deleted with the tests.
2. The server connects to this in-memory database through the environment variable `MONGO_URI`
   (see `server/db.ts`) — and if the variable is not there, the server uses
   `mongodb://localhost:27017/sanayei` as it is.
3. After the tests, the in-memory database is closed automatically.

So you can run `npm test` at any time without worrying about the seeds
or any data you recorded during the demo — and you do not need MongoDB installed on your machine
for the tests to run.

### Technical notes

- The server is exported as `export default app` in `server.js`, and `app.listen`
  runs only when the file is executed directly (`npm run dev:server`) — so the tests
  use the app directly with no port, and normal running is as it is.
- The OTP codes in the tests come from demo mode (`demoCode` in the API
  response) — they need no real email and no internet.
- The `vitest.config.js` file maps the server imports (`./db.js` ← `db.ts`...)
  to the real files, because Vitest does not resolve that NodeNext rule on its own.
  That is a test setting only and has no effect on normal running or on the build.

---

## Login and registration (Auth)

- **A guest** can browse the home page, the craftsman directory, the craftsman pages and the FAQ
  without an account, but booking, "My requests" and the worker dashboard need a login.
- **Registration** with the email and the phone number together: name + phone + email + password,
  with the role choice: **client** or **craftsman** (the craftsman adds the trade, the area and the years of experience).
- After registering, a **6-digit OTP code** is sent to the email to confirm the account
  (valid for 10 minutes, and used once only).
- **Email confirmation is mandatory:** an account that has not confirmed its email logs in normally but
  finds a "confirm your email first" screen — and every site feature (booking, quotes, chat,
  favourites, the home profile, uploading photos) returns **403** with the code `email_verification_required`
  until the code is entered. The directory, the home page and the craftsman pages are still open to the guest,
  and the seed accounts and the super admin are confirmed from the start, so the demo is not affected.
  If an old account was registered before this change: log in with it, press "send a new code",
  and the code appears in the yellow box (development mode) or in the server screen.
- **Login** with the phone number **or** the email + password.
- **Forgot your password?** From the login screen: enter your email, an OTP code arrives,
  and after confirming it you can set a new password.
- When someone signs up as a craftsman, the server does two things together:
  a **login account** in the `users` table + a **craftsman profile** in the `craftsmen` table,
  and links them together through `craftsmanId` — so the new craftsman appears in the directory straight away.
- The password is **never saved as it is** — it is saved hashed with bcrypt
  in the `passwordHash` field (see the `hashPassword` function in `server/password.ts`).
  Old hashes (SHA-256) keep working and are upgraded to bcrypt automatically
  on the first successful login.
- After logging in, the user's data is saved in localStorage under the key `sanayei_user`
  (without the password), and the app opens the interface that suits their role automatically.
- The phone number and the email cannot be registered twice, and normal sign-up **can never**
  create an admin account — the role is decided by the server only.
- **The super admin is created from the server settings, not from sign-up:** put
  `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env` (at least 8 characters) before starting
  the server, or run `npm run create-admin -- admin@sanayei.local "a password"`.
  Normal sign-up gives `client` or `craftsman` only, and the first account to register
  is **not** an admin — this rule changed in the security fixes.

### Demo accounts for the presentation (the password for all accounts: `123456`)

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
> (`ADMIN_EMAIL`/`ADMIN_PASSWORD` or `npm run create-admin`, see above).
> The admin logs in with their normal account from the login page,
> and the "Admin panel" link appears to them in the top bar; non-admins see no
> admin link at all, and if they try to open `/admin` they are sent back to the home page.

---

## Email setup (OTP) — the `.env` file

The OTP codes are sent by email through SMTP (the nodemailer library).
**If you set nothing up, the project runs normally in "demo mode":** the code is printed
in the server screen and appears in a "demo mode" box on the site — and that is enough for the demo and the delivery.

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

## The admin panel

Login is **unified**: the admin logs in with their normal account from the login page, and if their role is
`admin` or `super_admin` the "Admin panel" link appears to them in the top bar.
Non-admins see no admin link at all, and if they try to open `/admin` they are sent back to
the home page. There is no separate admin login page and no seeded admin account.

**The super admin** is created from the server settings (`ADMIN_EMAIL`/`ADMIN_PASSWORD`
or `npm run create-admin`, see the security section above). The super admin is the only one who promotes
registered accounts to admins from the "Admins" tab
(search by phone or email — and a banned user cannot be promoted, their ban must be
lifted first) and sets each admin's permissions individually:
**identity verification review**, **managing users and craftsmen**, **managing requests
and ratings** — and can edit any admin's permissions afterwards or demote them to their normal
role. No admin can remove or demote another admin, and the super admin himself
cannot be deleted or demoted by anyone.

The panel's sections: verification review (accepting/rejecting the card and the selfie — the list contains all
the craftsmen, even those who have not uploaded papers yet), users (clients and admins only —
craftsmen have their own tab), craftsmen (the verified ones),
requests and ratings, complaints, technical support, discount coupons, reports
(revenue, commissions, jobs per trade, top craftsmen), managing admins.
All the admin endpoints in the API check the role and the permissions on the server.
From the "Users" or "Craftsmen" tab an admin (with the `users` permission) can edit
any account's name with the "Edit" button — and if it is a craftsman, the name updates in the craftsman profile too.

**A security note:** the two clear-data endpoints (`DELETE /api/data` and `DELETE
/api/seed`) are for the super admin only (without login 401, and a normal admin 403) — and the two
clear buttons were removed from the footer for good. And the public craftsmen response (`GET /api/craftsmen`
and `GET /api/craftsmen/:id`) contains no card or selfie images and no phone;
the phone appears to the client only if they have an accepted request (or later) with the craftsman,
and the documents appear in the admin verification endpoint only. And uploads are restricted to images
(jpeg/png/webp) up to 5MB.

---

## Payment and commission (demo)

Payment happens **through the platform** (a demo payment — it records the amounts with no real payment gateway):

1. The craftsman accepts the request at a price (for example 300 EGP).
2. The client pays when accepting the price (before the work starts) — they choose the payment method
   (cash / Vodafone Cash / card) and can apply a discount coupon.
3. The platform takes a **10% commission**, and the craftsman is owed **90%**.
   Example: 300 EGP − a 20% discount (60) = 240; the commission is 24 and the craftsman gets 216.
4. After the job ends, the amount is released to the craftsman (the status becomes `released`)
   and it appears in their income and in the admin reports.
5. The client can print a **receipt** with all the details (the amount, the discount, the commission, the payout, the payment method).

> **Two rules:** the craftsman cannot start the work before the client pays (the transition
> `accepted → in_progress` is rejected with 400 if the request is unpaid, and the button is disabled in
> the craftsman's dashboard). And if the client cancels a paid request, the amount is refunded (`paymentStatus`
> becomes `refunded`) and it is excluded from the revenue reports and the craftsman's income, with a notification
> to both parties.

> Note: the payment timing (on accepting the price) is the default choice in this version,
> and if you would like to change it (payment after the job ends instead), the change is in two places:
> the payment condition in `POST /api/requests/:id/pay` in `server/server.js`
> (accept `done` instead of `accepted`), and the appearance of the payment box in `MyRequestsPage.jsx`.

---

## Project documentation (DEPI capstone)

The project is fully documented in Arabic — the functional documentation at the project root, and the rest of
the documentation in the `docs/` folder:

| File | Contents |
|---|---|
| [`FUNCTIONAL_DOCS.md`](FUNCTIONAL_DOCS.md) | **The functional documentation** — the ten user stories (US-1 to US-10) with acceptance criteria, each story tied to the actual API endpoints and request statuses |
| [`docs/proposal.md`](docs/proposal.md) | The project proposal — problem, goals, scope, stakeholders, main features |
| [`docs/risks.md`](docs/risks.md) | Risk analysis — 7 risks (security, technical, operational) with probability, impact and a mitigation plan |
| [`docs/kpis.md`](docs/kpis.md) | Measurable success KPIs (response time, request completion rate, payment accuracy, user satisfaction...) |
| [`docs/diagrams.md`](docs/diagrams.md) | Diagrams in Mermaid — ERD (9 of the 11 collections), DFD (context + level 1), Use Case, Sequence (booking and payment), State (request states), Class |
| [`docs/test-plan.md`](docs/test-plan.md) | Test plan — 135 numbered test cases (TC-01 to TC-135) with inputs and expected output, tied to the actual API endpoints |
| [`docs/user-manual.md`](docs/user-manual.md) | User manual — separate for each role: client, craftsman, admin (steps in order + demo accounts) |

The diagrams are written in Mermaid and render automatically on GitHub and in most Markdown editors.

---

## Project file map

> Note: the code has no comments (they were removed before presenting to the instructor) — the detailed explanation is in these documents and in the code study sheet (`code-cheat-sheet.md` — a separate file sent with the project).

| File | What it does |
|---|---|
| `package.json` | The project's data, the library list and the run commands |
| `vite.config.js` | Vite settings + forwarding `/api` and `/uploads` requests to the Express server |
| `index.html` | The main HTML page, with `dir="rtl"` and `lang="ar"`, and it loads the app |
| `.env.example` | A sample of the email settings (copy it as `.env` and put your details in) |
| `server/server.js` | The back end: the Express server and all the API endpoints (exports `app` for the tests) |
| `server/homeRules.js` | The maintenance rules engine: calculating the next maintenance date, the appliance status and the seasonal hint (a pure module with no database) |
| `server/matching.js` | The smart cost-based matching engine: `suggestionCost` (area + rating + availability) and `rankCraftsmen` (the top 3 verified craftsmen in the trade — a pure module with no database) |
| `server/types.ts` | TypeScript types for all eleven collections + the request and payment statuses |
| `server/db.ts` | The database layer: connecting to MongoDB, loading and saving + calculating the rating and the jobs (TypeScript) |
| `server/models.ts` | Mongoose models for the eleven collections (TypeScript) |
| `server/seed.ts` | The demo data (11 users + 8 verified craftsmen + one request) — planted if the database is empty (TypeScript) |
| `server/password.ts` | Password hashing with bcrypt + verifying old hashes (SHA-256) and the transparent upgrade (TypeScript) |
| `server/migrate-from-json.js` | A script to migrate the data from the old `db.json` to MongoDB (the command `npm run migrate`) |
| `server/db.json` | The old data file — it stays as an import source for the migration only (the server no longer reads from it) |
| `server/otp.ts` | The OTP verification codes (6 digits, 10 minutes, single use) — TypeScript |
| `server/email.ts` | Sending emails with nodemailer + demo mode — TypeScript |
| `server/server.test.js` | The automated API tests (97 tests with Vitest + Supertest against in-memory MongoDB) |
| `server/email-verification.test.js` | Tests for enforcing email confirmation (12 tests: the locked features for an unconfirmed account, and what opens up after confirming) |
| `server/security-hardening.test.js` | Tests for the security hardening (13 tests) |
| `server/security-fixes-core.test.js` | Tests for the core security audit fixes (15 tests) |
| `server/security-fixes-privacy.test.js` | Tests for the privacy and upload fixes (12 tests) |
| `server/security-fixes-payment.test.js` | Tests for the payment fixes (3 tests) |
| `server/role-separation.test.js` | Tests for the role separation between client, craftsman and admin (3 tests) |
| `server/features-ratings.test.js` | Tests for the detailed documented ratings (9 tests: saving the dimensions + validating their range + the dimension averages + the `verifiedJob` badge) |
| `server/features-photos.test.js` | Tests for the request photos (10 tests: uploading problem photos + completion photos + the limits on count, ownership and status + clearing the files on 404) |
| `server/features-noshow.test.js` | Tests for the cancellation fees and reliability (7 tests: free, late, no-appointment and unpaid cancellation and the craftsman's cancellation + the reliability score) |
| `server/features-home.test.js` | Tests for the home profile and maintenance reminders (15 tests: creating the profile, the calculated statuses, replacing the appliances, maintenance done, the reminder, the duplicate guard, ownership and validation + unit tests for the rules engine) |
| `server/features-quotes.test.js` | Tests for quote comparison (17 tests: the broadcast and re-broadcast + sending a quote and the verification gate + the quotes list and ownership + accepting a quote and turning it into a booking + rejection + the expired quote + the craftsman's open requests list) |
| `server/features-urgent.test.js` | Tests for urgent booking and smart matching (19 tests: unit tests for the cost engine + the recommendations and ownership + automatic assignment, the fallback and 409 + acceptance from the assigned craftsman only + accepting a quote cancelling the assignment + the 400 rules + toggling "available now") |
| `server/features-tracking.test.js` | Tests for live tracking and arrival time (15 tests: starting tracking and the default 30 + the 400/403/404 rules + confirming arrival and the notifications + resetting the tracking on start and cancel) |
| `server/uploads/` | The uploaded images — `public/` (the work gallery and request photos, available at `/uploads`) and `private/verifications/` (ID cards and selfies, not available at `/uploads`) |
| `tsconfig.json` | The server's TypeScript settings (NodeNext, strict) |
| `vitest.config.js` | The test settings (mapping the server imports to `.ts` files) |
| `FUNCTIONAL_DOCS.md` | The functional documentation — the ten user stories with acceptance criteria |
| `docs/` | The capstone documentation: proposal, risks, KPIs, Mermaid diagrams, test plan, user manual |
| `docker-compose.yml` | Running the whole project (front end + back end + MongoDB) with one command |
| `Dockerfile.frontend` | The front end image (built with Node + run with nginx) |
| `Dockerfile.backend` | The back end image (Node + running the server with tsx) |
| `nginx.conf` | nginx settings: serving React + forwarding `/api` and `/uploads` to the back end |
| `.dockerignore` | Files excluded from the Docker images |
| `src/main.jsx` | The app's entry point — HashRouter + the language provider + the `App` component |
| `src/App.jsx` | The main component — the global state (user, theme, data) + the page definitions (Routes) |
| `src/styles.css` | All the site's styles in one file (CSS variables + dark mode + receipt printing) |
| `src/LanguageContext.jsx` | All the site's texts in Arabic and English + the language provider (`LangProvider` and `useLang`) |
| `src/data/trades.js` | The list of the eight trades (name and description in Arabic/English) |
| `src/lib/api.js` | All the talking to the back end — a function for each API endpoint |
| `src/lib/helpers.js` | Small shared functions (status texts, date formatting, the warranty, weekdays) |
| `src/lib/chat.test.js` | Unit tests for the chat rules (17 tests) |
| `src/lib/roles.test.js` | Unit tests for the route guards and the home page per role (10 tests) |
| `src/components/icons.jsx` | The logo and the icons — all SVG drawn in code (no emoji) |
| `src/components/Header.jsx` | The top bar + the page links + the language and theme toggles + the notifications bell |
| `src/components/NotificationsBell.jsx` | The notifications bell inside the site |
| `src/components/ChatBox.jsx` | The request chat between the client and the craftsman |
| `src/components/TrackingMap.jsx` | The live tracking map (Leaflet + OpenStreetMap) with the countdown to arrival |
| `src/components/Receipt.jsx` | The printable receipt after the job ends |
| `src/components/Stars.jsx` | The rating stars (display or selection) |
| `src/components/SelfieCapture.jsx` | Taking a live selfie from the camera (or uploading a photo) |
| `src/components/HowItWorks.jsx` | The "How do you order?" section in 3 steps |
| `src/components/TradeGrid.jsx` | The grid of the eight trades |
| `src/components/CraftsmanCard.jsx` | A single craftsman card (the rating, the verified badge, the favourite, booking) |
| `src/components/CraftsmenDirectory.jsx` | The craftsman directory: search, filtering and sorting (rating / nearest) |
| `src/components/BookingForm.jsx` | The booking form (a preferred time from the craftsman's availability + urgent) |
| `src/pages/HomePage.jsx` | The home page `/` (hero + statistics + how to order + the trades + featured craftsmen) |
| `src/pages/CraftsmenPage.jsx` | The craftsmen page `/craftsmen` |
| `src/pages/CraftsmanProfilePage.jsx` | The craftsman page `/craftsmen/:id` (bio, ratings, work gallery, availability) |
| `src/pages/BookingPage.jsx` | The booking page `/book` and `/book/:craftsmanId` |
| `src/pages/MyRequestsPage.jsx` | The my requests page `/my-requests` (following, payment, chat, receipt, rating, complaint) |
| `src/pages/HomeProfilePage.jsx` | The home profile page `/home-profile` (home appliances, maintenance statuses, reminders, booking maintenance) |
| `src/pages/WorkerDashboardPage.jsx` | The worker dashboard `/dashboard` (requests, income, availability, gallery, verification, mutual rating) |
| `src/pages/AdminPage.jsx` | The admin panel `/admin` (for admins only — login is unified from the normal login page) |
| `src/pages/AuthPage.jsx` | The login and registration page `/auth` (OTP + password reset + identity verification) |
| `src/pages/FaqPage.jsx` | The FAQ + technical support `/faq` |

### The project's shape (Tree)

```
sanayei-react-project/
├── package.json
├── vite.config.js
├── tsconfig.json         ← the server's TypeScript settings
├── vitest.config.js      ← the test settings
├── index.html
├── README.md
├── FUNCTIONAL_DOCS.md    ← the user stories (functional documentation)
├── .env.example
├── docker-compose.yml    ← running the whole project with one command (front end + back end + MongoDB)
├── Dockerfile.frontend   ← the front end image (Node + nginx)
├── Dockerfile.backend    ← the back end image (Node + tsx)
├── nginx.conf            ← forwarding /api and /uploads to the back end
├── docs/                 ← the capstone documentation (proposal, risks, KPIs, diagrams, user manual...)
│   ├── proposal.md
│   ├── risks.md
│   ├── kpis.md
│   ├── diagrams.md       ← Mermaid diagrams (ERD, DFD, Use Case, Sequence, State and Class)
│   ├── test-plan.md      ← 135 test cases
│   └── user-manual.md
├── server/
│   ├── server.js     ← the back end (Express)
│   ├── homeRules.js  ← the maintenance rules engine (maintenance date, status and seasonal hint)
│   ├── matching.js   ← the smart cost-based matching engine (the top 3 craftsmen for the request)
│   ├── types.ts      ← TypeScript types for the eleven collections
│   ├── db.ts         ← the MongoDB database layer (TypeScript)
│   ├── models.ts     ← the Mongoose models (TypeScript)
│   ├── seed.ts       ← the demo data (TypeScript)
│   ├── password.ts   ← bcrypt password hashing (TypeScript)
│   ├── migrate-from-json.js ← the data migration script from db.json
│   ├── db.json       ← the old data file (an import source for the migration only)
│   ├── otp.ts        ← the verification codes (TypeScript)
│   ├── email.ts      ← sending the emails (TypeScript)
│   ├── server.test.js ← the automated tests (97 tests)
│   ├── email-verification.test.js ← tests for enforcing email confirmation (12 tests)
│   ├── role-separation.test.js ← tests for the role separation (3 tests)
│   ├── security-hardening.test.js ← tests for the security hardening (13 tests)
│   ├── security-fixes-core.test.js ← tests for the core security fixes (15 tests)
│   ├── security-fixes-privacy.test.js ← tests for the privacy and upload fixes (12 tests)
│   ├── security-fixes-payment.test.js ← tests for the payment fixes (3 tests)
│   ├── features-ratings.test.js ← tests for the detailed ratings (9 tests)
│   ├── features-photos.test.js ← tests for the request photos (10 tests)
│   ├── features-noshow.test.js ← tests for the cancellation fees and reliability (7 tests)
│   ├── features-home.test.js ← tests for the home profile and maintenance reminders (15 tests)
│   ├── features-quotes.test.js ← tests for quote comparison (17 tests)
│   ├── features-urgent.test.js ← tests for urgent booking and smart matching (19 tests)
│   ├── features-tracking.test.js ← tests for live tracking and arrival time (15 tests)
│   └── uploads/      ← the uploaded images (a folder per craftsman)
└── src/
    ├── main.jsx
    ├── App.jsx
    ├── styles.css
    ├── LanguageContext.jsx      ← the translations (Arabic/English)
    ├── data/
    │   └── trades.js
    ├── lib/
    │   ├── api.js    ← the talking to the back end
    │   └── helpers.js
    ├── components/
    │   ├── icons.jsx
    │   ├── Header.jsx
    │   ├── NotificationsBell.jsx
    │   ├── ChatBox.jsx
    │   ├── TrackingMap.jsx
    │   ├── Receipt.jsx
    │   ├── Stars.jsx
    │   ├── SelfieCapture.jsx
    │   ├── HowItWorks.jsx
    │   ├── TradeGrid.jsx
    │   ├── CraftsmanCard.jsx
    │   ├── CraftsmenDirectory.jsx
    │   └── BookingForm.jsx
    └── pages/
        ├── HomePage.jsx
        ├── CraftsmenPage.jsx
        ├── CraftsmanProfilePage.jsx
        ├── BookingPage.jsx
        ├── MyRequestsPage.jsx
        ├── HomeProfilePage.jsx
        ├── WorkerDashboardPage.jsx
        ├── AdminPage.jsx
        ├── AuthPage.jsx
        └── FaqPage.jsx
```

---

## API endpoints (all under `/api`)

The server runs on port `3001`, and the front end calls `/api` and Vite forwards it to the server.
Requests that need permission send a signed session: an `Authorization: Bearer <token>` header
(the token comes back from `/api/auth/register` and `/api/auth/login`) or the `sanayei_session` cookie
which is set automatically. The server verifies the token's signature, and then checks the role,
the permissions and the ownership from the database. Any request without a valid token returns **401**,
and any request from an account that has not confirmed its email returns **403** with the code
`email_verification_required` (except `/api/me`, the auth routes and public browsing).

### Accounts and OTP

| Method | Path | What it does |
|---|---|---|
| POST | `/api/auth/register` | Registering a new account (client or craftsman) + sending an OTP |
| POST | `/api/auth/request-otp` | Requesting a new OTP code (`verify` or `reset`) |
| POST | `/api/auth/verify-otp` | Confirming the code (for registration: it activates the email; for a reset: it returns `resetToken`) |
| POST | `/api/auth/forgot-password` | Requesting a password reset (sends an OTP) |
| POST | `/api/auth/reset-password` | Changing the password with the `resetToken` |
| POST | `/api/auth/login` | Login with the phone or the email + password (unified for everyone — an admin logs in with their normal account) |

### Craftsmen and verification

| Method | Path | What it does |
|---|---|---|
| GET | `/api/craftsmen` | **Verified craftsmen only** (with the rating and the number of jobs) — unverified and banned craftsmen are hidden from the directory, and the public response has no card/selfie images and no phone |
| GET | `/api/craftsmen/:id` | One craftsman — the phone appears only to the record's owner, an admin, or a client who has an accepted request with them; the documents are never returned |
| POST | `/api/craftsmen` | Registering a new craftsman |
| PATCH | `/api/craftsmen/:id` | Editing a craftsman's data (allowed fields only — not `verified`) |
| POST | `/api/verification` | Uploading the card front and back + the selfie (multipart) — and re-uploading from the re-verification status — images only (jpeg/png/webp) up to 5MB, and uploading without login is allowed only for a craftsman who is still `none` with no papers |
| GET | `/api/admin/verifications` | The verification requests (admin — the `verify` permission) — all craftsmen, including those who have not uploaded papers yet |
| POST | `/api/admin/verifications/:id/approve` | Accepting the verification (the verified badge) + releasing any held dues |
| POST | `/api/admin/verifications/:id/reject` | Rejecting the verification |
| POST | `/api/admin/craftsmen/:id/request-reverification` | Requesting re-verification from a verified craftsman (admin — the `verify` permission) — they are suspended until they upload new papers |

### Requests and payment

| Method | Path | What it does |
|---|---|---|
| GET | `/api/requests` | All the requests (optional: `?craftsmanId=` or `?customerId=`) |
| POST | `/api/requests` | A client creates a new request (rejects a booking with an unavailable craftsman) |
| PATCH | `/api/requests/:id` | Accept at a price / reject / start / finish / cancel (logical transitions only — and acceptance is for verified craftsmen only, the price and the craftsman change only inside acceptance, starting the work requires a paid request, finishing releases the payment only if the craftsman is verified, and cancelling after payment = a refund) |
| POST | `/api/requests/:id/pay` | The demo payment (coupon + 10% commission) |
| POST | `/api/requests/:id/client-rating` | The craftsman rates the client (mutual rating) |
| POST | `/api/requests/:id/photos` | Uploading photos of the problem (multipart, the field `photos` up to 5 images — the request owner only and the request still `new`, and the maximum is 5 photos per request) |
| POST | `/api/requests/:id/completion-photos` | Uploading completion photos (multipart, the field `photos` up to 5 images — the request's craftsman only and the request `in_progress` or `done`) |

### Quote comparison

| Method | Path | What it does |
|---|---|---|
| POST | `/api/requests/:id/broadcast` | The request owner sends a request for quotes to the top 5 verified craftsmen in the trade (the request must be `new` and have no craftsman) — returns `{ notified: [craftsmanIds] }` |
| POST | `/api/requests/:id/quotes` | A verified craftsman sends a quote `{ price, note? }` (one quote only per craftsman per request — valid for 24 hours) |
| GET | `/api/requests/:id/quotes` | The request owner sees all the quotes sorted by price, and the craftsman sees their own quote only (anyone else 404) |
| POST | `/api/requests/:id/quotes/:quoteId/accept` | The request owner accepts a quote, so it turns into a booking (`accepted` at the price and the craftsman) and the rest of the quotes are rejected |
| POST | `/api/requests/:id/quotes/:quoteId/reject` | The request owner rejects a pending quote |
| GET | `/api/quotes/open` | The craftsman sees the open broadcast requests in their trade with their quote on each request (`myQuote`) — without the client's data |

A quote expires 24 hours after it is sent, and the expiry is "lazy": the server calculates
`displayStatus` when reading, with no scheduled job, and an expired quote cannot
be accepted. Accepting a quote continues the normal cycle (payment with the warranty, chat, completion, rating).

### Urgent booking and smart matching (Feature 7)

| Method | Path | What it does |
|---|---|---|
| GET | `/api/requests/:id/suggestions` | The request owner sees the top 3 verified craftsmen in the request's trade sorted by cost (anyone else 404) — each recommendation has the craftsman's safe data + the cost detail `{ total, area, rating, availability }` |
| POST | `/api/requests/:id/auto-assign` | The request owner only (anyone else 403). The request must be `new`, urgent and have no craftsman (otherwise 400) — it assigns the first "available now" craftsman in the cost order, and the request stays `new` with no price until the assigned craftsman accepts at their price after seeing the photos of the problem, and the craftsman gets an `auto_assigned` notification. If nobody among the three is available → 409 with the recommendations so the client can choose for themselves |

The cost function (in `server/matching.js` — a pure module with no database):
a different area +30, and the rating `(5 - the average) × 10` (no rating = 50),
and "not available now" +25. A tie is broken by the higher number of finished jobs.
After the automatic assignment the normal cycle continues (payment with the warranty, chat, completion, rating) —
the final price includes the urgency fee, and the 10% commission is calculated from it at payment time like any request.

### Live tracking and arrival time (Feature 8)

| Method | Path | What it does |
|---|---|---|
| POST | `/api/requests/:id/tracking/start` | The craftsman assigned to the request only (anyone else 403). The request must be `accepted` and tracking must not have started yet (otherwise 400) — it starts tracking with an optional expected time `{ etaMinutes }` from 5 to 120 minutes (the default is 30), and the client gets a `craftsman_on_way` notification |
| POST | `/api/requests/:id/tracking/arrive` | The assigned craftsman only (anyone else 403). The request must be `accepted` and tracking running (otherwise 400) — it confirms arrival and the client gets a `craftsman_arrived` notification |

The server stores only 3 fields on the request: `trackingStatus` (`none` /
`on_my_way` / `arrived`), `trackingStartedAt` and `trackingEtaMinutes` — with no
coordinates at all. As soon as the request becomes `in_progress`, `done` or `cancelled`, the tracking
is reset automatically. In the interface, the client sees a Leaflet + OpenStreetMap map
(the `TrackingMap.jsx` component) in the accepted request card: the client's point is fixed in the demo from
their area, and the craftsman's marker moves on a straight line towards it in proportion to the time elapsed out of
the expected time (refreshed every 3 seconds) with a countdown of the remaining minutes — a demo
simulation with no real GPS and no WebSockets. The map needs internet for
the OpenStreetMap tiles. The craftsman starts tracking from their dashboard with the "I'm on my way" button and
the expected time field, and then the "I arrived" button.

### Ratings, chat, complaints and notifications

| Method | Path | What it does |
|---|---|---|
| GET | `/api/reviews` | All the ratings (optional: `?craftsmanId=`) — each rating has `verifiedJob: true` if it is from a finished job |
| POST | `/api/reviews` | Rating a finished job (1–5, once per request) + optional detailed dimensions (`dimensions`: cleanliness/punctuality/tidiness/quality, each dimension 1–5) |
| GET | `/api/requests/:id/messages` | The request's chat messages |
| POST | `/api/requests/:id/messages` | Sending a message (the two parties to the request only) |
| POST | `/api/complaints` | A complaint about a request (inside the warranty period if it is finished) |
| GET | `/api/admin/complaints` | All the complaints (admin) |
| PATCH | `/api/admin/complaints/:id` | Resolving a complaint |
| GET | `/api/notifications?userId=` | A user's notifications |
| PATCH | `/api/notifications/:id/read` | Marking a notification as read |
| POST | `/api/notifications/read-all` | Marking all as read |

### Detailed documented ratings (Checkatrade style)

A rating is not just general stars: after the job is finished the client rates the craftsman
with a general rating (1–5) plus four optional detailed scores — cleanliness, punctuality,
tidiness and manners, and work quality — and each dimension's average is shown on its own on
the craftsman's page (the average is calculated from the ratings that have that dimension only).
And all the ratings are from finished, documented jobs only (the server rejects any rating
for a request that is not `done`), and every rating shows a "verified rating" badge.

### Request photos and completion photos (MyBuilder style)

The client creates the request normally from the booking form, and then uploads up to 5 photos of the problem
from the request card in "My requests" while the request is still new — the photos help the craftsman
price correctly without an inspection, and they appear to them in the worker dashboard. And the craftsman, while the work
is ongoing (or after it is finished), uploads up to 5 photos of the work after finishing from the same
card, as proof of work that helps in paying out the dues. The photos are stored in
`server/uploads/requests/<requestId>/` and are shown as thumbnails that can be opened
at full size, and uploads are restricted to images only (`jpeg/png/webp`) up to 5MB per file.

### Cancellation fees and the reliability score (TaskRabbit style)

Cancellation is free if it is more than 24 hours before the appointment, and if the client cancels a paid request
less than 24 hours before the appointment, a cancellation fee of 20% of the request total after
the discount is deducted (it goes to the craftsman) and the rest goes back to the client — and the client sees the fee
and the refunded amount in the cancellation confirmation before confirming. The craftsman cancelling, or cancelling an
unpaid request, has no fee at all. And every craftsman has a reliability score shown on the card,
their page and the worker dashboard (the ratio of finished jobs out of the total of finished ones and those
the craftsman cancelled themselves — and rejecting a new request does not affect it). The cancellation fee
is added to the craftsman's income in the worker dashboard, with a separate line for it and a tab for the
cancelled requests.

### Coupons, favourites, support and uploads

| Method | Path | What it does |
|---|---|---|
| GET | `/api/coupons/validate?code=` | Validating a discount coupon |
| GET | `/api/admin/coupons` | All the coupons (admin) |
| POST | `/api/admin/coupons` | Creating a coupon (admin) |
| PATCH | `/api/admin/coupons/:id` | Editing/activating a coupon (admin) |
| DELETE | `/api/admin/coupons/:id` | Deleting a coupon (admin) |
| POST | `/api/users/:id/favorites` | Adding a craftsman to favourites |
| DELETE | `/api/users/:id/favorites/:craftsmanId` | Removing from favourites |
| POST | `/api/support` | A technical support message |
| GET | `/api/admin/support` | The support messages (admin) |
| PATCH | `/api/admin/support/:id` | Resolving a support message |
| POST | `/api/upload` | Uploading a single file (returns its link `/uploads/...`) — images only up to 5MB |

### Admin management

| Method | Path | What it does |
|---|---|---|
| GET | `/api/admin/users` | All the users (admin — the `users` permission) — super admins are excluded except for the super admin themselves |
| GET | `/api/admin/users/:id` | One user (the `users` permission) — a super admin's details for a normal admin → 403 |
| PUT | `/api/admin/users/:id` | Editing a user's name (the `users` permission — an empty name → 400; a normal admin editing a super admin → 403; and if it is a craftsman, the name updates in the craftsman profile too) |
| POST | `/api/admin/users/:id/promote` | Promoting a registered account to admin with specific permissions (super admin only; and a banned user cannot be promoted) |
| POST | `/api/admin/users/:id/demote` | Demoting a normal admin to their normal role (super admin only — the super admin cannot be demoted) |
| PATCH | `/api/admin/admins/:id` | Editing an admin's permissions (super admin only) |
| POST | `/api/admin/users/:id/ban` | Banning a user for a mandatory reason (the `users` permission — banning the super admin is not allowed; and banning admins is for the super admin only) |
| POST | `/api/admin/users/:id/unban` | Lifting a user's ban (the `users` permission) |
| GET | `/api/admin/chats` | The conversations list for the administration (the `chats` permission — read only, names only, without emails or phone numbers) |
| GET | `/api/admin/chats/:requestId` | The messages of a single conversation (the `chats` permission — read only) |
| GET | `/api/admin/reports` | Reports (revenue, commissions, jobs, top craftsmen) — refunded requests are excluded from the revenue |
| GET | `/api/me` | The current user's data (for checking the session — 401 if the account is deleted; a banned user returns 200 with `banned` and `banReason`) |

> **Managing admins is for the super admin only:** promotion, demotion, editing permissions
> and banning admins — all are checked on the server (`role === 'super_admin'`),
> and any normal admin who tries them gets 403. Each admin's permissions are independent
> (`verify` / `users` / `requests` / `chats`), set at promotion time and edited afterwards.
> There is no account deletion on the platform — a ban is the alternative: a banned user **logs in normally**
> but sees only a restricted screen with the ban reason and an appeal form to the administration, and all their services
> are suspended (any service request from them is answered with 403 with `banned: true` without the session
> being cleared), and lifting the ban brings the services back automatically.

### Data management

| Method | Path | What it does |
|---|---|---|
| DELETE | `/api/seed` | Deleting the demo data only (super admin only — without login 401, a normal admin 403) |
| DELETE | `/api/data` | Clearing all the data (super admin only — and the two buttons were removed from the footer; and the super admin account remains) |

Try any endpoint from the terminal (with the server running):

```bash
curl http://localhost:3001/api/craftsmen
```

---

## The request lifecycle (Data Flow) — step by step

1. **Booking (client):** the client fills in the booking form (their details are filled in automatically from their account)
   and chooses a preferred time from the craftsman's availability → `POST /api/requests`
   → the server saves the request with status `new` → a notification for the craftsman.
2. **Acceptance (craftsman):** the craftsman sees the request in their dashboard and enters their price
   → `PATCH /api/requests/:id` with the body `{"status":"accepted","price":300,"craftsmanId":"..."}`.
3. **Payment (client):** the client pays when accepting the price (a payment method + an optional coupon)
   → `POST /api/requests/:id/pay` → the server calculates the discount, the commission (10%) and the payout (90%).
4. **Chat:** after acceptance, the client and the craftsman can message each other on the request page.
5. **Starting:** the craftsman presses "I started the work" → a `PATCH` with the status `in_progress`.
6. **Finishing:** the craftsman presses "I finished the job" → a `PATCH` with the status `done`
   → the server sets the completion date and the **7-day warranty** and releases the amount to the craftsman.
7. **Rating (mutual):** the client rates the craftsman with stars, and the craftsman rates the client too.
8. **Receipt:** the client prints a receipt with all the details from "My requests".

Every change after saving makes the front end request the data again (the `refresh` function in `App.jsx`),
and there is an automatic refresh every 20 seconds, so the screen always shows the latest data from the server.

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

## Where is the data saved?

- All the data is saved in a **MongoDB** database (the `sanayei` database) in 11
  collections — you can see it and browse it with **MongoDB Compass** (see the
  "MongoDB database" section above). In Docker the data is in a named volume
  `mongo-data`, so it stays saved even after `docker compose down`.
- The old **`server/db.json`** file stays as an import source for the migration command
  (`npm run migrate`) only — the server no longer reads from it or writes to it.
- The uploaded images are in the **`server/uploads/`** folder — each craftsman has their own folder
  named after them (`<craftsmanId>/`) with their photos and work gallery (`portfolio/`) inside.
- Only the session (the data of the user who logged in) is saved in the browser's localStorage
  under the key `sanayei_user`, without the password — one unified session for the client,
  the craftsman and the admin.
- The language and theme choice is saved in localStorage too (`sanayei_lang` and `sanayei_theme`).

---

## How do you delete the demo data?

The project comes with demo data for the presentation only (11 users + 8 craftsmen + one request),
marked "demo" next to them, so the site does not open empty the first time.

> On the live site (https://sanayei.onrender.com) these two buttons work on the real database, so the
> demo accounts and the demo request disappear for everyone using it. Press them only if you really mean
> to reset the live demo.

> **There is no button for this in the interface.** Earlier versions of this README described two
> buttons, "Delete the demo data" and "Clear all data", at the bottom of the page. They do not exist in
> the app: the pages have no footer and no such control, for a visitor or for an admin. The two
> operations exist only as API endpoints, and only a super admin can call them:

| Endpoint | What it deletes |
|---|---|
| `DELETE /api/seed` | Every row marked as demo (`isSeed: true`) in every collection, and keeps the real rows |
| `DELETE /api/data` | Everything in every collection, **including all the user accounts** |

> About `DELETE /api/data`: it also removes the super admin account. The account comes back on the next
> start-up only if `ADMIN_EMAIL`/`ADMIN_PASSWORD` are set (that is how it is set up on the live site);
> otherwise you have to recreate it with `npm run create-admin`. The session you are using stops working
> as soon as your account is gone.

Both need a super-admin session. Log in, take the `token` from the login response (or the
`sanayei_session` cookie), and call the endpoint:

```bash
curl -X DELETE https://sanayei.onrender.com/api/seed -b "sanayei_session=<token>"
```

---

## Try the site quickly (the demo scenario)

> The same steps work on the live site (https://sanayei.onrender.com) with the same demo accounts.
> On the live site the super admin already exists, so step 8 is only logging in with it.

1. Open the site as a guest and browse the trades, the craftsman directory and a craftsman page, then press "Login / Sign up"
   and log in with the demo account: the phone `01111111111` and the password `123456`.
2. Choose the trade "plumbing" and book with "محمود عبد الله" at an available time.
3. Go to the "My requests" page — you will find your request with the status "new" and the progress bar.
4. Log out, and log in with the account "محمود عبد الله": the phone `01000000002` and the password `123456`
   — the worker dashboard opens straight away, and you will find your request under "new",
   accept it at a price (for example 300 EGP).
5. Log out and log in again with the client and "My requests" — pay (try the payment method, and see the 10% commission).
6. Log in with Mohamed's account again: press "I started the work" then "I finished the job" — and try the chat between them.
7. Log in with the client: print the receipt, and rate the work with stars.
8. **Try the admin:** create the super admin account before the demo with the command
   `npm run create-admin -- admin@sanayei.local "an 8-character password"` (or put
   `ADMIN_EMAIL`/`ADMIN_PASSWORD` in `.env`) and log in with it — you will find the
   "Admin panel" link in the top bar. Open it and see the reports (the revenue
   and the commission), and register a new craftsman from the registration page (an OTP code arrives in
   the "demo mode" box) and upload their card and selfie, then accept the verification from
   the admin panel and see the "verified ✓" badge appear on their profile. And from the
   "Admins" tab, try promoting a registered account to an admin with specific permissions.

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
- **TypeScript (gradual)** — the server's types and its small files were converted (see the next section).
- **Vitest + Supertest** — automated API tests (274 tests against in-memory MongoDB).
- **Docker + nginx** — running the whole project with one command (`docker compose up --build`): front end + back end + MongoDB.

---

## TypeScript in the project (a gradual conversion)

The project is being converted to TypeScript **gradually** — the server first, then the front end.
A gradual conversion means the project stays working at every step, and each file that is converted
is checked on its own before the next one.

### What has been converted?

| File | Status | Notes |
|---|---|---|
| `server/types.ts` | ✅ new | Types for all eleven MongoDB collections (User, Craftsman, Request, Review, ChatMessage, Complaint, Notification, Coupon, SupportMessage, HomeProfile, Quote and Database) + the status types (`RequestStatus`, `PaymentStatus` and `VerificationStatus`) — the type and field names are clear and explained in the study sheet |
| `server/db.ts` | ✅ converted from `db.js` | The MongoDB database layer (connection + load/save + id generation + rating calculation) — typed from `types.ts` |
| `server/models.ts` | ✅ new | Mongoose models for the eleven collections |
| `server/seed.ts` | ✅ new | The demo data (planted if the database is empty) |
| `server/password.ts` | ✅ new | Password hashing with bcrypt + verifying old hashes |
| `server/otp.ts` | ✅ converted from `otp.js` | Exactly the same logic (a 6-digit code, valid for 10 minutes, single use) |
| `server/email.ts` | ✅ converted from `email.js` | Exactly the same logic (SMTP from `.env` + the demo mode that prints the code) |
| `server/server.js` | ⏳ still JavaScript | The big API file (76 endpoints) — it will be converted in the next step |
| `src/` (the front end) | ⏳ still JavaScript | Outside the conversion for now — it will be converted after the server |

### TypeScript settings

The `tsconfig.json` file at the project root:

- `module: NodeNext` and `target: ES2022` — suitable for an ESM project (`"type": "module"`)
- `strict: true` — the maximum precision in type checking
- `include` limited to `server/` only — the front end is not checked for now
- `outDir: server-dist` — the output folder if you convert the `.ts` files to ready-to-run `.js`

An important note: with `NodeNext`, relative imports are written with the `.js` extension
even if the original file is `.ts` — for example: `import { loadDB } from './db.js'`
and TypeScript understands that `db.ts` is meant. This is not a mistake — it is the correct way
in ESM projects.

### TypeScript commands

```bash
npm run typecheck     # check the types without generating files (it must succeed with no errors)
npm run build:server  # convert the .ts files to .js in the server-dist/ folder
npm run dev:server    # run the server with tsx — it runs .ts files directly with no build
```

Normal running is as it is: `npm run dev` runs the server (with `tsx`) and the front end
(with Vite) together, and `npm run build` builds the front end as before.

### The full conversion plan

1. **✅ Phase 1 — the types and the small files (done):** `types.ts` + converting
   `db.ts`, `otp.ts` and `email.ts`, with `tsconfig.json` and the `typecheck`
   and `build:server` scripts, and running the server with `tsx`.
2. **⏳ Phase 2 — the server in full:** converting `server.js` to `server.ts` with Express
   types (`Request` and `Response`) — and that will make `tsc --noEmit` check all
   the 76 API endpoints and reveal any mistake in the shape of the data before running.
   (It will need the `@types/express` and `@types/multer` packages as devDependencies)
3. **⏳ Phase 3 — the front end:** converting `src/` to TypeScript file by file, starting
   with the data files (`src/data/`) and then the components (`src/components/`),
   while widening `tsconfig.json` (or a separate `tsconfig` file for the front end) to include `src/`.

### A note about Docker

The server now depends on `.ts` files and runs with `tsx`, so the back end image
(`Dockerfile.backend`) installs all the dependencies (including `tsx`) and runs
the server with `npx tsx server/server.js` — and plain Node cannot run `.ts` files.
