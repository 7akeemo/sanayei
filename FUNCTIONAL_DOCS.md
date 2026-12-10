# Functional Documentation — Sanayei (صنايعي) project

> **What is this file?**
> This file is the **Functional Documentation** for the Sanayei project — an Arabic website
> that connects clients with craftsmen (carpenter, plumber, electrician...). It documents the project's ten
> user stories, each in its full form with its own acceptance criteria
> (Acceptance Criteria), and each story is tied to the actual API endpoints
> and the actual request statuses in the system.
>
> This file is part of the graduation project documentation (DEPI capstone), the "Functional Documentation"
> item in the checklist: *User Stories + Acceptance Criteria*.
>
> Additional documentation: the [`docs/`](docs/README.md) folder has the project proposal, the risk analysis,
> the success indicators, the diagrams, the test plan, the user manual, and the presentation outline.

---

## Roles in the system

| Role | Description |
|---|---|
| Guest | Browses the site without an account |
| Client | Books craftsmen, pays, rates, complains |
| Craftsman | Accepts requests at a price, starts and finishes the work |
| Admin | Reviews identity verification and manages users, requests and reports (the panel entry appears to admins only) |
| Super Admin | An admin with all permissions + promoting registered accounts to admins, setting each admin's permissions individually and demoting them — created from the server settings (`ADMIN_EMAIL`/`ADMIN_PASSWORD` or `npm run create-admin`), not from sign-up |

## Request States

```
new → accepted → in_progress → done
```

- `new`: a new request waiting for the craftsman's acceptance.
- `accepted`: the craftsman accepted the request at a price.
- `in_progress`: the work has started.
- `done`: the work is finished (with a 7-day warranty).
- `cancelled`: cancelled (from `new` or `accepted`).
- `rejected`: the craftsman rejected the request (from `new`).

Payment statuses (`paymentStatus`): `unpaid` → `paid` → `released` (the amount is released to the craftsman when the job ends).

---

## User Stories

### US-1 — A client signs up and confirms their email

- **As a client** I want to sign up with my email and phone and confirm my account with a code, so that I can book.
- **Acceptance criteria:**
  - Signing up with `POST /api/auth/register` creates the user with `emailVerified:false` and sends a 6-digit OTP valid for 10 minutes.
  - Sign-up gives `client` or `craftsman` only — there is no self-promotion to super admin; the super admin is created from `ADMIN_EMAIL`/`ADMIN_PASSWORD` or `npm run create-admin`.
  - An account with `emailVerified:false` cannot use the site's features: every protected route returns **403** with the code `email_verification_required` (booking, quotes, chat, favourites, home profile, notifications, uploading photos and documents), except `/api/me`, the auth routes and public browsing — and after confirming the code everything opens.
  - The seed accounts and the super admin are created with `emailVerified:true`, so the demo is not affected.
  - A correct `POST /api/auth/verify-otp` sets `emailVerified:true`.
  - A wrong or expired code is rejected.
  - Login is allowed with the phone or the email + password.

### US-2 — A client books with an available craftsman

- **As a client** I want to choose a trade and book with an available craftsman, so that someone comes to fix the broken thing.
- **Acceptance criteria:**
  - `GET /api/craftsmen` returns the craftsmen with their rating and number of jobs.
  - `POST /api/requests` requires `trade`, `description` and `area`.
  - Booking with a craftsman who is `available:false` is rejected with a 400 error.
  - A successful booking has status `new` and a notification reaches the craftsman.

### US-3 — A craftsman accepts the request at a price, starts and finishes

- **As a craftsman** I want to see my requests, accept at a price, start and finish, so that the work moves step by step.
- **Acceptance criteria:**
  - The only allowed transitions are `new → accepted` (requires `price > 0`) → `in_progress` → `done`.
  - Any illogical transition is rejected with a 400 error.
  - Acceptance is for verified craftsmen only: an unverified craftsman accepting a request is rejected with a 403 error and the message "you must verify your identity first to accept requests".
  - On `done`, `completedAt` and `warrantyUntil` = +7 days are recorded, and the payment is released (`released`) only if the craftsman was verified at completion time — otherwise it stays held (`paid`) until they are verified.

### US-4 — A client pays and gets a receipt (platform commission 10%)

- **As a client** I want to pay when I accept the craftsman's price and see a receipt with the amount and the commission.
- **Acceptance criteria:**
  - `POST /api/requests/:id/pay` works only if the status is `accepted` and the payment is `unpaid`.
  - The calculation: `discount` from the coupon, `total = price - discount`, `commission = total × 10%`, `payout = total × 90%`.
  - After the job ends, `paymentStatus` becomes `released` (if the craftsman was verified at completion time — otherwise it stays `paid` and held until they are verified, see US-5).
  - The receipt is printable.

### US-5 — A craftsman proves their identity and the admin reviews it

- **As a craftsman** I want to upload my card and a selfie, **and as an admin** I want to accept or reject the verification, so that clients trust verified craftsmen.
- **Acceptance criteria:**
  - `POST /api/verification` uploads `idFront`, `idBack` and `selfie` and sets the status to `pending`.
  - The verification list in the admin panel (`GET /api/admin/verifications`) contains **all craftsmen**, including those who signed up but have not uploaded papers (`verificationStatus: 'none'` — their status is "no documents uploaded yet"), with `pending` first.
  - Only an admin (with the `verify` permission) can accept or reject.
  - Acceptance sets `verified:true` and shows the "verified ✓" badge.
  - **The verification gate (the Khamsat system):** the public directory (`GET /api/craftsmen`) contains verified craftsmen only — an unverified one is completely hidden — the worker dashboard shows a "your account is awaiting verification" banner to the unverified craftsman, and on the direct craftsman page of an unverified craftsman booking is disabled.
  - **Verification is a condition for paying out dues:** when a job is finished and its craftsman is not verified, the payment stays held (`paid`) and the craftsman gets the notification "verify your identity to receive your dues"; the admin's approval of the verification releases any held dues automatically, and dues released before are not withdrawn.
  - **Re-verification at the admin's request:** an admin (with the `verify` permission) can request re-verification from a verified craftsman (`POST /api/admin/craftsmen/:id/request-reverification`), so they are suspended (`reverification_required`, hidden and unable to accept requests) until they upload new papers and the admin accepts them, and they become verified again — and if the request was made by mistake, the admin can cancel it with the "Cancel re-verification request" button in the verification panel, and the craftsman becomes verified again with the same old papers without uploading new ones.
  - Normal sign-up can never create an admin account (the role is decided by the server — and any `role: 'admin'` in the request body is rejected).

### US-6 — A client and a craftsman communicate in the chat

- **As a client or a craftsman** I want to talk to the other party inside the request, so that we agree on the details.
- **Acceptance criteria:**
  - The chat is open only when the request is `accepted`, `in_progress` or `done`.
  - The sender must be the request's client or its craftsman.
  - The other party gets a `new_message` notification.

### US-7 — A client rates and complains inside the warranty

- **As a client** I want to rate the craftsman after they finish, and if there is a problem, complain inside the warranty period.
- **Acceptance criteria:**
  - Rating (`POST /api/reviews`) requires a `rating` from 1 to 5, the request to be `done`, and no earlier rating for the same request.
  - A complaint is accepted only if the request is `accepted/in_progress` or `done` inside `warrantyUntil`.
  - The admin sees the complaints and resolves them.

### US-8 — An admin manages users and views the reports

- **As an admin** I want to manage users, craftsmen and requests and view the revenue reports, so that the platform stays under control.
- **Acceptance criteria:**
  - Only the super admin promotes registered accounts to admins and sets each admin's permissions individually (`verify` / `users` / `requests` / `chats`), and can edit any admin's permissions afterwards or demote them to their normal role.
  - No admin can remove or demote another admin — managing admins (promote/demote/edit permissions/ban an admin) is for the super admin only, and the check is on the server (403 for anyone else).
  - Banning or demoting the super admin is not allowed.
  - Login is unified: an admin logs in with their normal account from the login page, the panel entry appears to admins only, and non-admins are blocked from `/admin`.
  - `GET /api/admin/reports` returns `totalRevenue`, `totalCommission`, `totalPayout` and the jobs by trade.
  - **Super admin privacy:** super admin accounts never appear to any normal admin — not in the user list, not in the details, not in verification, complaints, conversations and top craftsmen — and the filtering is on the server, not only in the interface.
  - **Viewing conversations:** the super admin (or an admin with the `chats` permission) sees the request conversations read only — names only, without emails or phone numbers.
  - **A ban instead of deletion:** there is no account deletion — the admin bans a user for a mandatory reason (`POST /api/admin/users/:id/ban`), and the banned user **logs in normally** but sees only a restricted screen with the ban reason and an appeal form to the administration, and all their services are suspended (any service request from them is answered with 403 with `banned: true` without the session being cleared), a banned craftsman is hidden from the directory, and lifting the ban brings the services back automatically.
  - **The session:** `GET /api/me` returns the current user's data, or 401 if the account is deleted (a banned user returns 200 with `banned`), and the interface checks the session on open and every 20 seconds — if it returns `banned: true` it switches to the restricted screen without clearing the session, and if the ban is lifted the normal interface comes back automatically — and it only sends the user to the login page on a 401.
  - **Editing data:** an admin (with the `users` permission) can edit any user's full data — name, email, phone and area (`PUT /api/admin/users/:id`) from the "Users" tab, and any craftsman's full data — name, email, phone, area, trade, bio and years of experience (`PUT /api/admin/craftsmen/:id`) from the "Craftsmen" tab. An empty name → 400, an email or phone already registered to another account → 400, an invalid trade or experience outside 0–60 → 400, a normal admin editing a super admin → 403, and the shared data (name and phone) is synchronised between the user record and the craftsman record.
  - **Separating the tabs:** the "Users" tab shows clients and admins only (any role that is not `craftsman`), the "Craftsmen" tab shows verified craftsmen, and the "Edit" name button works in both tabs according to the role.

### US-9 — A client finds the right craftsman quickly

- **As a client** I want to search by trade, area and nearest, and save craftsmen to favourites.
- **Acceptance criteria:**
  - The directory is sorted by nearest.
  - The craftsman page has their rating, their previous work and their work gallery.
  - Favourites are added and removed with `POST/DELETE /api/users/:id/favorites`.

### US-10 — A visitor browses without an account

- **As a visitor** I want to see the home page, the craftsman directory and the FAQ without signing up, so that I can decide.
- **Acceptance criteria:**
  - Public browsing is open without login.
  - Booking, "My requests" and the worker dashboard need a login.

---

## Coverage summary

| Story | Role | Main API endpoints | Status |
|---|---|---|---|
| US-1 | Client | `POST /api/auth/register`, `POST /api/auth/verify-otp`, `POST /api/auth/login` | ✅ implemented |
| US-2 | Client | `GET /api/craftsmen`, `POST /api/requests` | ✅ implemented |
| US-3 | Craftsman | `PATCH /api/requests/:id` | ✅ implemented |
| US-4 | Client | `POST /api/requests/:id/pay` | ✅ implemented |
| US-5 | Craftsman / admin | `POST /api/verification`, `POST /api/admin/verifications/:id/approve|reject`, `POST /api/admin/craftsmen/:id/request-reverification` | ✅ implemented |
| US-6 | Client / craftsman | `GET/POST /api/requests/:id/messages` | ✅ implemented |
| US-7 | Client | `POST /api/reviews`, `POST /api/complaints` | ✅ implemented |
| US-8 | Admin | `POST /api/admin/users/:id/promote`, `POST /api/admin/users/:id/demote`, `PATCH /api/admin/admins/:id`, `GET /api/admin/users`, `GET /api/admin/users/:id`, `PUT /api/admin/users/:id`, `POST /api/admin/users/:id/ban`, `POST /api/admin/users/:id/unban`, `GET /api/admin/chats`, `GET /api/admin/chats/:requestId`, `GET /api/admin/reports`, `GET /api/me` | ✅ implemented |
| US-9 | Client | `GET /api/craftsmen/:id`, `POST/DELETE /api/users/:id/favorites` | ✅ implemented |
| US-10 | Visitor | `GET /api/craftsmen` (public), public pages | ✅ implemented |

> **Note:** all ten user stories are implemented and working in the project. The test cases
> tied to each story are in [`docs/test-plan.md`](docs/test-plan.md).
