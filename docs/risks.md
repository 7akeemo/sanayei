# Risk analysis and mitigation plan — Sanayei (صنايعي) project

> Probability and impact scale: **low / medium / high**.
> Priority = probability × impact.

---

## R1 — Authentication with an `x-user-id` header and no secure token (security) — ✅ mitigated

> **Update (current version):** the header is gone entirely. Authentication is now a signed JWT
> (HS256 with `AUTH_SECRET`) in an `Authorization: Bearer` header and an `HttpOnly` cookie,
> and every route now checks ownership. Details are in the "Security" section of `README.md`.

- **Description:** the front end sent `x-user-id` in the header, and the server trusted it without a
  signed token (no JWT). Anyone who knew another user's ID could impersonate them.
- **Probability:** medium — **Impact:** high — **Priority:** high
- **Mitigation:**
  - In the current project scope (local run and demo): accepted and documented as a known limitation — roles
    and permissions are decided by the server, not the front end, and normal sign-up can never create an admin.
  - For production: replace the header with a signed JWT (or server-side sessions) with an expiry,
    and add `HttpOnly cookies` instead of localStorage.

## R2 — Passwords hashed with SHA-256 without a salt (security) — ✅ mitigated

- **Status:** mitigated — new passwords are hashed
  with bcrypt (cost 10, with an automatic salt) in `server/password.ts`,
  and old hashes (SHA-256) keep working and are upgraded to bcrypt automatically
  on the first successful login (transparent upgrade).
- **Description (before mitigation):** SHA-256 is fast and unsalted, so weak or repeated passwords are exposed
  to dictionary attacks and rainbow tables if the data file leaks.
- **Probability:** low (local file) — **Impact:** high — **Priority:** medium
- **Mitigation:**
  - In the current project: accepted as an educational project, and the demo account passwords
    (`123456`) are only for the demo accounts.
  - For production: switch to bcrypt or Argon2 with an automatic salt, and enforce a minimum
    password length (at least 8 characters).

## R3 — Data store durability (technical) — ✅ mitigated

- **Status:** mitigated — the app now runs on **MongoDB through Mongoose** (11 collections, models in
  `server/models.ts`), reached through the single isolated layer `server/db.ts`. The old JSON store
  (`server/db.json`) is no longer read or written by the server; it survives only as the import source for
  `npm run migrate`, so the file-store failure modes below no longer apply to live data.
- **Description (the old JSON store):** all the data was in `server/db.json`, and reads/writes happened on the whole
  file. Concurrent writes from two requests could lose data, the file could be corrupted if
  the server stopped mid-write, and there was no automatic backup.
- **Probability:** low, now that the data lives in MongoDB — **Impact:** high (data loss) — **Priority:** medium
- **Mitigation:**
  - Done: the data was migrated to MongoDB with per-document writes, and `server/db.ts` keeps
    the data layer isolated so it can be backed up or swapped in one place.
  - Still to do for production: scheduled backups of the MongoDB data and a restore run-through.

## R4 — OTP codes in "demo mode" appear in the interface (security / operational)

- **Description:** if the SMTP variables are not set up, the code is printed in the server screen and appears in
  a "demo mode" box on the site — anyone who sees the screen can confirm any account.
- **Probability:** high in the demo environment — **Impact:** medium — **Priority:** medium
- **Mitigation:**
  - Demo mode is for the local demo only, and is clearly documented in the README.
  - Before any public deployment: make SMTP configuration mandatory (or disable demo mode with an environment variable),
    and the OTP is valid for 10 minutes and single-use.

## R5 — ID photos and selfies stored without encryption (security / privacy)

- **Description:** ID cards and selfies are saved as ordinary files in `server/uploads/`
  and served at `/uploads` — sensitive data without encryption or precise access control.
- **Probability:** low locally — **Impact:** high (identity data) — **Priority:** medium
- **Mitigation:**
  - The `uploads/` folder is outside the repo (it is not pushed to GitHub) — the demo data
    contains no real ID photos.
  - For production: encrypted storage, image access through an API with admin permission only (not a public link),
    deleting the photos after the verification review or after a set period, and a clear privacy policy.

## R6 — Demo payment with no real gateway (operational)

- **Description:** payment records amounts only, with no actual money transfer — if it is understood as
  real payment, the client or the craftsman may expect money that will not arrive.
- **Probability:** low (clearly documented) — **Impact:** medium — **Priority:** low
- **Mitigation:**
  - The payment screen and the receipt state that it is "demo payment", and the README explains that
    real payment needs a gateway (Paymob), a registered company and a bank account.
  - For production: integrate an approved payment gateway + an audit log for every transaction.

## R7 — Scope pressure (operational)

- **Description:** the scope is wide (two roles plus an admin panel, payments, chat, notifications and maps)
  and the effort available for it is limited — a late feature or a regression in the running app puts the
  rest of the scope at risk.
- **Probability:** medium — **Impact:** high — **Priority:** high
- **Mitigation:**
  - A ready, tested usage scenario (in the README) with fixed demo accounts.
  - Built-in demo data (11 accounts + 8 craftsmen + one request), so the site does not open empty.
  - Running locally with one command (`npm run dev`) with no external configuration, and the OTP has a
    demo mode, so a local run does not depend on a real email; the deployed site has its own SMTP account
    (Brevo), so codes arrive by email there.
  - A test plan (`test-plan.md`) that is kept up to date and executed on every change.

---

## Risk summary

| # | Risk | Probability | Impact | Priority |
|---|---|---|---|---|
| R1 | `x-user-id` authentication with no JWT — ✅ mitigated (JWT sessions) | medium | high | high |
| R2 | SHA-256 without a salt — ✅ mitigated (bcrypt) | low | high | medium |
| R3 | Data store durability (JSON file) — ✅ mitigated (MongoDB) | low | high | medium |
| R4 | OTP visible in demo mode | high | medium | medium |
| R5 | ID photos without encryption | low | high | medium |
| R6 | Demo payment understood as real | low | medium | low |
| R7 | Scope pressure on the build | medium | high | high |
