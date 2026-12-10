# Final presentation outline — Sanayei (صنايعي) project

> The slide outline for the final presentation (4 December 2026 — per the DEPI guide).
> Suggested presentation length: **15–20 minutes** (10 minutes of explanation + 5–10 minutes of live demo and questions).

---

## Slide 1 — Title

- Project name: **"Sanayei" — an Arabic platform for ordering craftsmen**
- The student's name and team (as decided) — DEPI capstone graduation project
- The project logo (SVG) + one sentence: "A trusted craftsman... at a clear price... with a 7-day warranty"

## Slide 2 — Problem Statement

- Difficulty reaching a trusted craftsman (relying on acquaintances and paper ads).
- No price transparency — haggling is the norm.
- No warranty and no way to complain if the work turns out badly.
- The craftsman too: their work depends on luck, and there is no place to show their work.
- (A quick statistic if available: the size of the home maintenance services market in Egypt)

## Slide 3 — Solution

- One platform that brings together the client, the craftsman and the admin.
- 8 trades, search, filtering and sorting (rating / nearest).
- Identity verification (card + selfie) and a "verified ✓" badge.
- Payment through the platform with a 10% commission + receipt + 7-day warranty.
- Chat, notifications, mutual rating, complaints.

## Slide 4 — Users and user stories

- The four roles: visitor / client / craftsman / admin (+ super admin).
- Example user stories: US-2 (booking with an available craftsman), US-4 (payment and receipt),
  US-5 (identity verification) — from `FUNCTIONAL_DOCS.md` (10 full stories).
- Use Case diagram (from `docs/diagrams.md`).

## Slide 5 — Architecture

- The architecture drawing: React (front end) ↔ Express REST API (back end) ↔ MongoDB.
- Technologies: React 18 + Vite + React Router, Node.js + Express,
  MongoDB (11 collections), bcrypt, OTP + nodemailer, multer.
- Why MongoDB? The `db.ts` layer isolates the database, and the old `db.json` data was moved over with
  `npm run migrate`.
- Level 1 DFD (from `docs/diagrams.md`).

## Slide 6 — Database Design

- The ERD (9 of the 11 collections) from `docs/diagrams.md`.
- The central table: `requests` — linked to the client, the craftsman and the coupon, and linked to it
  are the ratings, messages, complaints and notifications.
- Request statuses: `new → accepted → in_progress → done` + payment
  `unpaid → paid → released` (State Diagram).

## Slide 7 — Live Demo — Part 1: the client

Demo scenario (with demo accounts — the password is `123456` for all of them):

1. Browse as a guest: the trades, the craftsman directory and a craftsman page.
2. Log in as the demo client (`01111111111`).
3. Book with "محمود عبد الله" at an available time → the request has status "new".
4. (Switch account) Log in as Mohamed (`01000000002`) — accept the request at a price of 300 EGP.
5. (Back to the client) Pay with a coupon — show the discount, the 10% commission and the 90% payout.

## Slide 8 — Live Demo — Part 2: completion and the admin

6. Log in as Mohamed: "I started the work" then "I finished the job" — try the chat between them.
7. Log in as the client: print the receipt, rate with stars.
8. Log in as the admin: the super admin account was created before the demo with
   `npm run create-admin` — log in with it, and the "Admin panel" link appears in the top bar:
   the reports (revenue and commission), and an identity verification review (accept → "verified ✓" badge).

## Slide 9 — Testing & QA

- Test plan: 135 numbered test cases (registration, OTP, booking, acceptance, payment, completion,
  rating, complaints, administration) — `docs/test-plan.md`.
- Automated API tests: Vitest + Supertest (`npm test`) against a test copy
  of the database.
- `npm run build` succeeds 100%, and payment calculation accuracy is 100%.

## Slide 10 — Challenges

| Challenge | Solution |
|---|---|
| The admin panel should be visible only to admins | Unified login + the panel entry appears to admins only + a role guard on `/admin` and permission checks on the server |
| OTP needs a real email during the demo | A demo mode (the code appears on the site) + SMTP configurable from `.env` |
| Real payment needs a company and a bank account | Demo payment that records the amounts and the commission accurately, with the production path documented (Paymob) |
| A database with no configuration | The old JSON file was migrated to MongoDB with `npm run migrate`, and `db.ts` keeps the data layer isolated |
| Arabic/English with RTL/LTR | A custom translation system with no library + a dynamic `dir` |

## Slide 11 — Risks

- The top 3 risks from `docs/risks.md` and where each one stands: the old `x-user-id` authentication is now
  signed JWT sessions (mitigated), the JSON-file database is now MongoDB (mitigated), and ID photos without
  encryption is still open — with a mitigation plan for each.
- Message: the risks are documented frankly, and each one has a clear path to production.

## Slide 12 — Future Work

- A real payment gateway (Paymob) + a transaction log.
- Periodic MongoDB backups.
- An AI assistant that recommends a craftsman from a description of the problem.
- A mobile app + GPS tracking for real "nearest".
- TypeScript for the front end and the rest of the server (capstone checklist item in progress).

## Slide 13 — Summary and thank you

- 10 user stories implemented and documented, 76 API endpoints, 11 collections, 135 test cases.
- The project runs with one command: `npm run dev`.
- Questions? (GitHub link + documentation links)

---

## Presentation notes

- **Before the demo:** make sure `npm run dev` is running, and that the demo data is there
  (do not delete it), and run the demo scenario through once in full.
- **During the demo:** use the ready-made demo accounts (password `123456`),
  and keep the server screen visible in case you need an OTP code in demo mode.
- **If something breaks:** go back to the original demo data (restart the server),
  and continue from the next point — do not stop at a single step.
