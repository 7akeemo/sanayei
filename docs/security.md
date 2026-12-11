# Security (what was fixed in this version)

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
