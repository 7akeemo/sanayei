# Project file map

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

## The project's shape (Tree)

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
