# Project proposal — Sanayei (صنايعي)

> Graduation project (DEPI capstone) — Web development track (React).
> The project: an Arabic platform that connects clients with craftsmen (carpenter, plumber, electrician, painter...).

---

## 1. Problem Statement

When something breaks at home — a leaking tap, a faulty power socket, a door that will not close — the client
faces real problems:

- **Difficulty reaching a trusted craftsman:** relying on acquaintances or paper ads stuck up in the street,
  with no ratings and no record of previous work.
- **No price transparency:** the price is set by haggling, and the client does not know the fair price
  before the craftsman arrives.
- **No warranty:** if the work turns out badly, the client has no way to complain or get their money back.
- **The craftsman suffers too:** their work depends on relationships and luck, and there is no place to show
  their work and availability and to receive requests regularly.

The existing solutions (Facebook groups, paper ads) are disorganised and have no ratings, no payment
and no request tracking — which is what Sanayei solves.

## 2. Objectives

1. **One platform** that brings clients and craftsmen together across 8 trades, with search, filtering and sorting by
   nearest, rating and price.
2. **Trust through verification:** identity verification for the craftsman (ID card front and back + a live selfie) reviewed by an admin,
   and a "verified ✓" badge on accepted profiles.
3. **Transparency in price and payment:** the craftsman accepts at a clear price, and the client pays through
   the platform with a fixed 10% commission and a printable receipt.
4. **Full request tracking:** from booking to completion (new → accepted → in_progress → done)
   with in-request chat, notifications and a progress bar.
5. **Client protection:** a 7-day warranty on the job, and complaints inside the warranty reviewed by the admin.
6. **Full platform management:** an admin panel (its entry point shows to admins only) with permissions (verification, users, requests)
   and revenue and commission reports.
7. **A complete Arabic experience:** an Arabic RTL interface with English LTR, dark mode, and a simple
   design that works on mobile and desktop.

## 3. Scope

### In Scope

- Registration and login (client / craftsman) with email OTP confirmation and password reset.
- Craftsman directory (8 trades) with search, filtering and sorting, and craftsman pages with ratings and a work gallery.
- Booking (with a specific craftsman or a general request) with a preferred time and an "urgent" option.
- Full request lifecycle + chat + notifications + mutual rating + complaints + 7-day warranty.
- Demo payment through the platform (cash / Vodafone Cash / card) + discount coupons + receipt.
- Identity verification (card + selfie) with admin review.
- Admin panel: verification, users, craftsmen, requests, complaints, support, coupons, reports.
- Arabic/English, dark mode, favourites, craftsman availability calendar.

### Out of Scope

- **Real payment:** the current payment is a demo (recording amounts with no payment gateway) — a real payment
  gateway (such as Paymob) needs a registered company and a bank account, so it is outside the scope of the graduation project.
- **Native mobile app:** the project is responsive web only.
- **Live location tracking (GPS):** sorting "by nearest" relies on the text area,
  not GPS coordinates.
- **AI assistant:** postponed to a later phase (needs an API key and internet during the demo).
- **External database:** the data runs on MongoDB through Mongoose (11 collections). The old JSON store
  (`server/db.json`) is only a historical fallback and the import source for `npm run migrate`, and
  `server/db.ts` keeps the data layer isolated.

## 4. Stakeholders

| Stakeholder | Their need | Their role in the project |
|---|---|---|
| **Client** | A trusted craftsman, a clear price and a warranty | The main user — books, pays and rates |
| **Craftsman** | Regular requests and clear income | The service provider — accepts and carries out requests |
| **Admin** | Control of the platform and trust in it | Verification review, user management and reports |
| **Super admin** | Managing the administration team | Promoting registered accounts to admins and setting each admin's permissions |
| **Project team (Hakeem)** | A complete, presentable graduation project | Development, documentation and the presentation |
| **DEPI evaluator / the doctor** | A project that covers the capstone checklist | The final assessment |
| **Visitor** | Decides before signing up | Browses the directory and the FAQ |

## 5. Main features

| Category | Features |
|---|---|
| **Accounts** | Client/craftsman registration, email OTP (6 digits / 10 minutes), login with phone or email, password reset, password hashed with bcrypt |
| **Craftsmen** | 8 trades, search, filtering and sorting (rating / nearest), craftsman page (bio, ratings, work gallery, availability), identity verification (card + selfie) |
| **Requests** | Booking with a craftsman or a general request, preferred time, urgent, statuses `new → accepted → in_progress → done` + cancel/reject, progress bar |
| **Payment** | Payment on accepting the price, 3 payment methods, discount coupons, 10% commission / 90% payout, releasing the amount after completion, printable receipt |
| **Communication** | In-request chat, notifications (bell), the craftsman's number appears after acceptance |
| **Trust** | Mutual rating (1–5 stars), 7-day warranty, complaints inside the warranty, technical support |
| **Administration** | Admin panel, verification review, managing users/craftsmen/requests, complaints and support, coupons, reports (revenue, commissions, jobs per trade) |
| **Experience** | Arabic RTL / English LTR, dark mode, favourites, automatic refresh every 20 seconds |

## 6. Technology Stack

| Layer | Technology |
|---|---|
| Front end | React 18 + Vite + React Router (HashRouter) |
| Back end | Node.js + Express (port 3001) |
| Database | MongoDB (through Mongoose) — 11 collections |
| Authentication | Signed JWT session (`Authorization: Bearer` header + `HttpOnly` cookie) + bcrypt for passwords + email OTP (nodemailer) |
| File uploads | multer (cards, selfies, work gallery) |
| Design | CSS with variables + dark mode + SVG icons drawn in code |
| Tests | Vitest + Supertest (automated API tests — `server.test.js`) |

## 7. Milestones

| Phase | Date (per the DEPI guide) |
|---|---|
| Planning and requirements gathering | 16 October 2026 |
| Analysis and design | 6 November 2026 |
| Implementation (code and running) | 30 November 2026 |
| Final presentation and reports — all documents on GitHub | 12 December 2026 |

## 8. Success Criteria

- All ten user stories (US-1 to US-10 in `FUNCTIONAL_DOCS.md`) implemented and working.
- The project runs locally with one command (`npm run dev`) with no external configuration; the deployed
  version (https://sanayei.onrender.com) needs only the environment variables for the database, the session
  secret and the SMTP account.
- The full demo scenario (booking → acceptance → payment → start → completion → rating → receipt)
  runs without errors.
- The test plan (`test-plan.md`) passes all its cases.
