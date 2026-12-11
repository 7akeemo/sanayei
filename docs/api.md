# API endpoints (all under `/api`)

The server runs on port `3001`, and the front end calls `/api` and Vite forwards it to the server.
Requests that need permission send a signed session: an `Authorization: Bearer <token>` header
(the token comes back from `/api/auth/register` and `/api/auth/login`) or the `sanayei_session` cookie
which is set automatically. The server verifies the token's signature, and then checks the role,
the permissions and the ownership from the database. Any request without a valid token returns **401**,
and any request from an account that has not confirmed its email returns **403** with the code
`email_verification_required` (except `/api/me`, the auth routes and public browsing).

## Accounts and OTP

| Method | Path | What it does |
|---|---|---|
| POST | `/api/auth/register` | Registering a new account (client or craftsman) + sending an OTP |
| POST | `/api/auth/request-otp` | Requesting a new OTP code (`verify` or `reset`) |
| POST | `/api/auth/verify-otp` | Confirming the code (for registration: it activates the email; for a reset: it returns `resetToken`) |
| POST | `/api/auth/forgot-password` | Requesting a password reset (sends an OTP) |
| POST | `/api/auth/reset-password` | Changing the password with the `resetToken` |
| POST | `/api/auth/login` | Login with the phone or the email + password (unified for everyone — an admin logs in with their normal account) |

## Craftsmen and verification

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

## Requests and payment

| Method | Path | What it does |
|---|---|---|
| GET | `/api/requests` | All the requests (optional: `?craftsmanId=` or `?customerId=`) |
| POST | `/api/requests` | A client creates a new request (rejects a booking with an unavailable craftsman) |
| PATCH | `/api/requests/:id` | Accept at a price / reject / start / finish / cancel (logical transitions only — and acceptance is for verified craftsmen only, the price and the craftsman change only inside acceptance, starting the work requires a paid request, finishing releases the payment only if the craftsman is verified, and cancelling after payment = a refund) |
| POST | `/api/requests/:id/pay` | The demo payment (coupon + 10% commission) |
| POST | `/api/requests/:id/client-rating` | The craftsman rates the client (mutual rating) |
| POST | `/api/requests/:id/photos` | Uploading photos of the problem (multipart, the field `photos` up to 5 images — the request owner only and the request still `new`, and the maximum is 5 photos per request) |
| POST | `/api/requests/:id/completion-photos` | Uploading completion photos (multipart, the field `photos` up to 5 images — the request's craftsman only and the request `in_progress` or `done`) |

## Quote comparison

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

## Urgent booking and smart matching (Feature 7)

| Method | Path | What it does |
|---|---|---|
| GET | `/api/requests/:id/suggestions` | The request owner sees the top 3 verified craftsmen in the request's trade sorted by cost (anyone else 404) — each recommendation has the craftsman's safe data + the cost detail `{ total, area, rating, availability }` |
| POST | `/api/requests/:id/auto-assign` | The request owner only (anyone else 403). The request must be `new`, urgent and have no craftsman (otherwise 400) — it assigns the first "available now" craftsman in the cost order, and the request stays `new` with no price until the assigned craftsman accepts at their price after seeing the photos of the problem, and the craftsman gets an `auto_assigned` notification. If nobody among the three is available → 409 with the recommendations so the client can choose for themselves |

The cost function (in `server/matching.js` — a pure module with no database):
a different area +30, and the rating `(5 - the average) × 10` (no rating = 50),
and "not available now" +25. A tie is broken by the higher number of finished jobs.
After the automatic assignment the normal cycle continues (payment with the warranty, chat, completion, rating) —
the final price includes the urgency fee, and the 10% commission is calculated from it at payment time like any request.

## Live tracking and arrival time (Feature 8)

| Method | Path | What it does |
|---|---|---|
| POST | `/api/requests/:id/tracking/start` | The craftsman assigned to the request only (anyone else 403). The request must be `accepted` and tracking must not have started yet (otherwise 400) — it starts tracking with an optional expected time `{ etaMinutes }` from 5 to 120 minutes (the default is 30), and the client gets a `craftsman_on_way` notification |
| POST | `/api/requests/:id/tracking/arrive` | The assigned craftsman only (anyone else 403). The request must be `accepted` and tracking running (otherwise 400) — it confirms arrival and the client gets a `craftsman_arrived` notification |

The server stores only 3 fields on the request: `trackingStatus` (`none` /
`on_my_way` / `arrived`), `trackingStartedAt` and `trackingEtaMinutes` — with no
coordinates at all. As soon as the request becomes `in_progress`, `done` or `cancelled`, the tracking
is reset automatically. In the interface, the client sees a Leaflet + OpenStreetMap map
(the `TrackingMap.jsx` component) in the accepted request card: the client's point is fixed from
their area, and the craftsman's marker moves on a straight line towards it in proportion to the time elapsed out of
the expected time (refreshed every 3 seconds) with a countdown of the remaining minutes — a demo
simulation with no real GPS and no WebSockets. The map needs internet for
the OpenStreetMap tiles. The craftsman starts tracking from their dashboard with the "I'm on my way" button and
the expected time field, and then the "I arrived" button.

## Ratings, chat, complaints and notifications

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

## Detailed documented ratings (Checkatrade style)

A rating is not just general stars: after the job is finished the client rates the craftsman
with a general rating (1–5) plus four optional detailed scores — cleanliness, punctuality,
tidiness and manners, and work quality — and each dimension's average is shown on its own on
the craftsman's page (the average is calculated from the ratings that have that dimension only).
And all the ratings are from finished, documented jobs only (the server rejects any rating
for a request that is not `done`), and every rating shows a "verified rating" badge.

## Request photos and completion photos (MyBuilder style)

The client creates the request normally from the booking form, and then uploads up to 5 photos of the problem
from the request card in "My requests" while the request is still new — the photos help the craftsman
price correctly without an inspection, and they appear to them in the worker dashboard. And the craftsman, while the work
is ongoing (or after it is finished), uploads up to 5 photos of the work after finishing from the same
card, as proof of work that helps in paying out the dues. The photos are stored in
`server/uploads/requests/<requestId>/` and are shown as thumbnails that can be opened
at full size, and uploads are restricted to images only (`jpeg/png/webp`) up to 5MB per file.

## Cancellation fees and the reliability score (TaskRabbit style)

Cancellation is free if it is more than 24 hours before the appointment, and if the client cancels a paid request
less than 24 hours before the appointment, a cancellation fee of 20% of the request total after
the discount is deducted (it goes to the craftsman) and the rest goes back to the client — and the client sees the fee
and the refunded amount in the cancellation confirmation before confirming. The craftsman cancelling, or cancelling an
unpaid request, has no fee at all. And every craftsman has a reliability score shown on the card,
their page and the worker dashboard (the ratio of finished jobs out of the total of finished ones and those
the craftsman cancelled themselves — and rejecting a new request does not affect it). The cancellation fee
is added to the craftsman's income in the worker dashboard, with a separate line for it and a tab for the
cancelled requests.

## Coupons, favourites, support and uploads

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

## Admin management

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

## Data management

| Method | Path | What it does |
|---|---|---|
| DELETE | `/api/seed` | Deleting the demo data only (super admin only — without login 401, a normal admin 403) |
| DELETE | `/api/data` | Clearing all the data (super admin only — and the two buttons were removed from the footer; and the super admin account remains) |

Try any endpoint from the terminal (with the server running):

```bash
curl http://localhost:3001/api/craftsmen
```
