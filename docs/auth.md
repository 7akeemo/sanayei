# Login and registration (Auth)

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
  and the seed accounts and the super admin are confirmed from the start, so existing accounts are not affected.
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
