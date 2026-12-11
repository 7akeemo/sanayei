# Try the site quickly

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
8. **Try the admin:** create the super admin account with the command
   `npm run create-admin -- admin@sanayei.local "an 8-character password"` (or put
   `ADMIN_EMAIL`/`ADMIN_PASSWORD` in `.env`) and log in with it — you will find the
   "Admin panel" link in the top bar. Open it and see the reports (the revenue
   and the commission), and register a new craftsman from the registration page (an OTP code arrives in
   the "demo mode" box) and upload their card and selfie, then accept the verification from
   the admin panel and see the "verified ✓" badge appear on their profile. And from the
   "Admins" tab, try promoting a registered account to an admin with specific permissions.
