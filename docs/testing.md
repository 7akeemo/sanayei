# Automated tests (API Tests)

The project has automated tests for the API endpoints using **Vitest + Supertest**,
which test the real back end (Express) without starting a server on the port.

## Running

```bash
npm test
```

The command runs all the tests once and shows the result on the screen —
the test files run sequentially (`--fileParallelism=false`) because each file
starts its own in-memory MongoDB instance.
All the tests must pass (274 tests).

## What do the tests cover?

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

## A test database — your real data stays safe

The tests **never touch the real MongoDB database**:

1. Before running, the tests start MongoDB in memory (`mongodb-memory-server`)
   — a temporary database that is created and deleted with the tests.
2. The server connects to this in-memory database through the environment variable `MONGO_URI`
   (see `server/db.ts`) — and if the variable is not there, the server uses
   `mongodb://localhost:27017/sanayei` as it is.
3. After the tests, the in-memory database is closed automatically.

So you can run `npm test` at any time without worrying about the seeds
or any data you recorded — and you do not need MongoDB installed on your machine
for the tests to run.

## Technical notes

- The server is exported as `export default app` in `server.js`, and `app.listen`
  runs only when the file is executed directly (`npm run dev:server`) — so the tests
  use the app directly with no port, and normal running is as it is.
- The OTP codes in the tests come from demo mode (`demoCode` in the API
  response) — they need no real email and no internet.
- The `vitest.config.js` file maps the server imports (`./db.js` ← `db.ts`...)
  to the real files, because Vitest does not resolve that NodeNext rule on its own.
  That is a test setting only and has no effect on normal running or on the build.
