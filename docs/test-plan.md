# Test plan and test cases — Sanayei (صنايعي) project

> **Goal:** make sure all ten user stories (US-1 to US-10) work according to their acceptance
> criteria, and that the API endpoints validate the inputs, the permissions and the request statuses.
>
> **Test environment:** the deployed site is at `https://sanayei.onrender.com` (Render + MongoDB Atlas),
> and the same build runs locally with the server on `http://localhost:3001` and the front end on
> `http://localhost:5173` (the command `npm run dev`). The automated tests are in 16 files
> (`server/server.test.js` + `server/email-verification.test.js` + `server/role-separation.test.js`
> + `server/security-hardening.test.js` + 3 files `server/security-fixes-*.test.js`
> + 7 files `server/features-*.test.js` + `src/lib/chat.test.js` + `src/lib/roles.test.js`), 274 tests in total
> (Vitest + Supertest) and run against **in-memory MongoDB**
> (`mongodb-memory-server`), not the real database — with the command `npm test`
> (the files run sequentially, because each file starts its own MongoDB instance).
>
> **Demo data:** the password for all accounts is `123456` — a client
> (`01111111111` / `client@sanayei.local`), سارة أحمد (`01111111112`),
> علي حسن (`01111111113`), عمر إبراهيم (`01000000001`),
> محمود عبد الله (`01000000002`), كريم عادل (`01000000003`),
> حسن علي (`01000000004`), مصطفى سعيد (`01000000005`),
> طارق محمود (`01000000006`), إسلام أحمد (`01000000007`),
> يوسف خالد (`01000000008`).
> There is no seeded admin account: **the super admin is created from the server settings**
> (`ADMIN_EMAIL`/`ADMIN_PASSWORD` or `npm run create-admin`) — not from sign-up.
> So the administration test cases start with that super admin account + a normal account.

---

## 1. Test strategy

| Type | Tool / method | Coverage |
|---|---|---|
| Automated API testing | Vitest + Supertest (`npm test`) | All the API endpoints — the happy paths and the errors |
| Manual interface testing | The demo scenario in the README | The complete user journey in the browser |
| Acceptance testing (UAT) | The user stories checklist | Every story with its acceptance criteria |
| Regression testing | Re-running `npm test` + the build | Before every delivery — `npm run build` must succeed |

---

## 2. Test cases

### 2.1 Registration, login and OTP (US-1)

| # | Case | Inputs | Expected output | API endpoint |
|---|---|---|---|---|
| TC-01 | A new client registers successfully | `POST /api/auth/register` — `{name, phone: "01122222222", email: "new@test.local", password: "123456", role: "client"}` | 200/201 — the user is created with `emailVerified: false`, and an OTP is sent (or `demoMode: true` + `demoCode`) | `POST /api/auth/register` |
| TC-02 | A correct OTP confirmation | `POST /api/auth/verify-otp` — `{email, code: <the correct one>, purpose: "verify"}` | 200 — `emailVerified: true` and it returns `user` | `POST /api/auth/verify-otp` |
| TC-03 | A wrong OTP confirmation | A wrong 6-digit code | Error (400/401) — `emailVerified` stays `false` | `POST /api/auth/verify-otp` |
| TC-04 | Registration with a duplicate email | The same email as an existing account | Error — an email cannot be registered twice | `POST /api/auth/register` |
| TC-05 | Registration with a duplicate phone | The same phone as an existing account | Error — a phone cannot be registered twice | `POST /api/auth/register` |
| TC-06 | Normal sign-up does not create an admin | `role: "admin"` in the registration body | Rejected — sign-up accepts `client` or `craftsman` only | `POST /api/auth/register` |
| TC-07 | Login with the phone | `POST /api/auth/login` — `{identifier: "01111111111", password: "123456"}` | 200 — returns the user (أحمد محمد) | `POST /api/auth/login` |
| TC-08 | Login with the email | `{identifier: "client@sanayei.local", password: "123456"}` | 200 — returns the user | `POST /api/auth/login` |
| TC-09 | Login with a wrong password | A wrong password | 401 error — no login | `POST /api/auth/login` |
| TC-10 | Password reset | `POST /api/auth/forgot-password` then `verify-otp` with the purpose `reset` then `POST /api/auth/reset-password` with `resetToken` | 200 — the password changes, and logging in with the new one succeeds | `POST /api/auth/forgot-password` / `verify-otp` / `reset-password` |

### 2.2 Booking and requests (US-2, US-3)

| # | Case | Inputs | Expected output | API endpoint |
|---|---|---|---|---|
| TC-11 | Fetching the craftsmen | `GET /api/craftsmen` | 200 — the craftsmen list with `rating` and `completedJobs` calculated, and without `idFront`/`idBack`/`selfie`/`phone` | `GET /api/craftsmen` |
| TC-12 | A successful booking with an available craftsman | `POST /api/requests` — `{trade: "plumbing", description: "حنفية بتسرب", area: "المعادي", craftsmanId: "seed-2"}` | 201 — the request is created with status `new`, and a `new_request` notification for the craftsman | `POST /api/requests` |
| TC-13 | A booking with missing data | `POST /api/requests` without `description` | 400 error — `trade`, `description` and `area` are required | `POST /api/requests` |
| TC-14 | A booking with an unavailable craftsman | A `craftsmanId` for a craftsman with `available: false` | 400 error — the booking is rejected | `POST /api/requests` |
| TC-15 | Accepting the request at a price | `PATCH /api/requests/:id` — `{status: "accepted", price: 300, craftsmanId: "seed-2"}` | 200 — the status is `accepted` and the price is 300, and a notification for the client | `PATCH /api/requests/:id` |
| TC-16 | Accepting at a zero or negative price | `{status: "accepted", price: 0}` | 400 error — `price > 0` is required | `PATCH /api/requests/:id` |
| TC-17 | An illogical transition | A request with status `new` moved directly to `done` | 400 error — the transition is rejected | `PATCH /api/requests/:id` |
| TC-18 | Starting the work | An `accepted`, paid request ← `{status: "in_progress"}` | 200 — the status is `in_progress` (starting before payment is rejected — TC-127) | `PATCH /api/requests/:id` |
| TC-19 | Finishing the job | An `in_progress` request ← `{status: "done"}` | 200 — `completedAt` is recorded, and `warrantyUntil` = +7 days, and if paid, `paymentStatus` becomes `released` | `PATCH /api/requests/:id` |
| TC-20 | Cancelling a new request | A `new` request ← `{status: "cancelled"}` | 200 — the status is `cancelled` | `PATCH /api/requests/:id` |
| TC-21 | Rejecting a new request | A `new` request ← `{status: "rejected"}` | 200 — the status is `rejected` | `PATCH /api/requests/:id` |

### 2.3 Payment and coupons (US-4)

| # | Case | Inputs | Expected output | API endpoint |
|---|---|---|---|---|
| TC-22 | A successful payment with no coupon | `POST /api/requests/:id/pay` — `{paymentMethod: "cash"}` on an `accepted` request priced 300 | 200 — `discount: 0`, `commission: 30`, `payout: 270`, `paymentStatus: "paid"` | `POST /api/requests/:id/pay` |
| TC-23 | Payment with a 20% discount coupon | The same request priced 300 + a `couponCode` for a 20% coupon | `discount: 60`, `total: 240`, `commission: 24`, `payout: 216` | `POST /api/requests/:id/pay` |
| TC-24 | Payment with an invalid coupon | A coupon that does not exist or has `active: false` | Error — the coupon is rejected | `POST /api/requests/:id/pay` |
| TC-25 | Payment on a request that is not `accepted` | A request with status `new` | Error — payment only if `accepted` and `unpaid` | `POST /api/requests/:id/pay` |
| TC-26 | Paying twice for the same request | A second payment after `paymentStatus: "paid"` | Error — a request cannot be paid twice | `POST /api/requests/:id/pay` |
| TC-27 | Validating a coupon | `GET /api/coupons/validate?code=XXX` | `{valid: true, percent}` for an active coupon, and `{valid: false}` for any other | `GET /api/coupons/validate` |
| TC-28 | Creating a coupon (admin) | `POST /api/admin/coupons` — `{code: "WELCOME20", percent: 20}` with an admin header carrying the `requests` permission | 201 — the coupon is created | `POST /api/admin/coupons` |
| TC-29 | Creating a coupon with a duplicate code | The same `code` as an existing coupon | Error — the code is unique | `POST /api/admin/coupons` |

### 2.4 Identity verification (US-5)

| # | Case | Inputs | Expected output | API endpoint |
|---|---|---|---|---|
| TC-30 | Uploading the verification documents | `POST /api/verification` — multipart (`idFront`, `idBack`, `selfie`, `craftsmanId`) | 200 — `verificationStatus: "pending"` and the files saved in `/uploads` | `POST /api/verification` |
| TC-31 | Accepting the verification (admin) | `POST /api/admin/verifications/:id/approve` with an admin header carrying the `verify` permission | 200 — `verified: true`, a `verified` notification for the craftsman, and the "verified ✓" badge appears | `POST /api/admin/verifications/:id/approve` |
| TC-32 | Rejecting the verification (admin) | `POST /api/admin/verifications/:id/reject` | 200 — `verified: false`, and a `verification_rejected` notification | `POST /api/admin/verifications/:id/reject` |
| TC-33 | Accepting a verification without the permission | An admin without the `verify` permission tries to accept | 403 error — not allowed | `POST /api/admin/verifications/:id/approve` |
| TC-34 | Changing `verified` through the craftsman PATCH | `PATCH /api/craftsmen/:id` — `{verified: true}` | Rejected — `verified` and `verificationStatus` are not among the allowed fields | `PATCH /api/craftsmen/:id` |

### 2.5 Chat (US-6)

| # | Case | Inputs | Expected output | API endpoint |
|---|---|---|---|---|
| TC-35 | Sending a message in an accepted request | `POST /api/requests/:id/messages` — `{senderId: <the request's client>, text: "هتيجي إمتى؟"}` | 201 — the message is saved, and a `new_message` notification for the other party | `POST /api/requests/:id/messages` |
| TC-36 | A message in a `new` request | The same call on a request that is still `new` | Error — the chat is open only for `accepted/in_progress/done` | `POST /api/requests/:id/messages` |
| TC-37 | A message from a user who is not a party to the request | A `senderId` for a third user | 403 error — the sender must be the request's client or its craftsman | `POST /api/requests/:id/messages` |
| TC-38 | Reading the request messages | `GET /api/requests/:id/messages` on a `done` request | 200 — the list of messages | `GET /api/requests/:id/messages` |

### 2.6 Rating and complaints (US-7)

| # | Case | Inputs | Expected output | API endpoint |
|---|---|---|---|---|
| TC-39 | Rating a finished job | `POST /api/reviews` — `{requestId, craftsmanId, rating: 5, comment: "ممتاز"}` on a `done` request | 201 — the rating is saved | `POST /api/reviews` |
| TC-40 | Rating with an out-of-range value | `rating: 6` or `rating: 0` | 400 error — it must be 1 to 5 | `POST /api/reviews` |
| TC-41 | Rating a request that is not finished | An `in_progress` request | Error — rating is only for a `done` request | `POST /api/reviews` |
| TC-42 | A second rating for the same request | A second rating for the same `requestId` | Error — only one rating per request | `POST /api/reviews` |
| TC-43 | Rating the client from the craftsman (mutual) | `POST /api/requests/:id/client-rating` — `{rating: 4, comment: "عميل محترم"}` on a `done` request | 200 — `clientRating` is recorded | `POST /api/requests/:id/client-rating` |
| TC-44 | A complaint on a finished request inside the warranty | `POST /api/complaints` — `{requestId, customerId, text}` and `warrantyUntil` has not passed yet | 201 — the complaint is saved with status `open` | `POST /api/complaints` |
| TC-45 | A complaint after the warranty ends | A `done` request whose `warrantyUntil` has passed | Error — the complaint is rejected after the warranty | `POST /api/complaints` |
| TC-46 | Resolving a complaint (admin) | `PATCH /api/admin/complaints/:id` — `{status: "resolved"}` with the `requests` permission | 200 — the status is `resolved` | `PATCH /api/admin/complaints/:id` |

### 2.7 Administration and reports (US-8)

| # | Case | Inputs | Expected output | API endpoint |
|---|---|---|---|---|
| TC-47 | Sign-up never creates an admin | `POST /api/auth/register` as the first account in an empty database (no super admin) | 201 — the role is `client` or `craftsman` only and `permissions: []`; there is no self-promotion | `POST /api/auth/register` |
| TC-48 | The super admin is created from the server | `npm run create-admin -- admin@sanayei.local "12345678"` (or `ADMIN_EMAIL`/`ADMIN_PASSWORD` when starting the server) | The account is created/promoted to `super_admin` with all permissions and `emailVerified: true` | `server/create-admin.js` · `server/adminBootstrap.ts` |
| TC-49 | Unified admin login | `POST /api/auth/login` with the super admin account | 200 — returns the user with the role `super_admin` (there is no separate admin login) | `POST /api/auth/login` |
| TC-50 | A non-admin gets 403 on the admin endpoints | `GET /api/admin/users` with a normal client's header | 403 error | `GET /api/admin/users` |
| TC-51 | Promoting a user to admin (super admin) | `POST /api/admin/users/:id/promote` — `{permissions: ["verify"]}` with a super admin header | 200 — the user becomes `admin` with these permissions | `POST /api/admin/users/:id/promote` |
| TC-52 | Promotion by a normal admin | The same call with a non-super admin's header | 403 error — promotion is for the super admin only | `POST /api/admin/users/:id/promote` |
| TC-53 | An admin with one permission is refused outside it | `GET /api/admin/users` with an admin header carrying the `verify` permission only | 403 error | `GET /api/admin/users` |
| TC-54 | Editing an admin's permissions (super admin) | `PATCH /api/admin/admins/:id` — `{permissions: ["users","verify"]}` | 200 — the permissions are changed | `PATCH /api/admin/admins/:id` |
| TC-55 | A normal admin cannot demote or ban another admin | `POST /api/admin/users/:id/demote` and `POST /api/admin/users/:id/ban` with a normal admin header on another admin | 403 error in both cases | `POST /api/admin/users/:id/demote` · `POST /api/admin/users/:id/ban` |
| TC-56 | Demoting or banning the super admin | `POST /api/admin/users/:id/demote` and `POST /api/admin/users/:id/ban` on the super admin | 400 error — rejected for everyone | `POST /api/admin/users/:id/demote` · `POST /api/admin/users/:id/ban` |
| TC-57 | Demoting a normal admin (by the super admin) | `POST /api/admin/users/:id/demote` with a super admin header | 200 — the admin goes back to their normal role with no permissions | `POST /api/admin/users/:id/demote` |
| TC-58 | The admin reports | `GET /api/admin/reports` with an admin header | 200 — `totalRevenue`, `totalCommission`, `totalPayout`, `jobsByTrade`, `topCraftsmen` and `counts` | `GET /api/admin/reports` |
| TC-59 | Fetching the users without the permission | `GET /api/admin/users` with an admin header without the `users` permission | 403 error | `GET /api/admin/users` |
| TC-60 | Clearing the data restores the first-signup behaviour | `DELETE /api/data` with a super admin header then `POST /api/auth/register` | The first sign-up after the clear becomes `super_admin` again | `DELETE /api/data` |

### 2.8 Favourites, notifications and support (US-9, US-10)

| # | Case | Inputs | Expected output | API endpoint |
|---|---|---|---|---|
| TC-61 | Adding a craftsman to favourites | `POST /api/users/:id/favorites` — `{craftsmanId}` | 200 — the craftsman is in `favorites` | `POST /api/users/:id/favorites` |
| TC-62 | Removing from favourites | `DELETE /api/users/:id/favorites/:craftsmanId` | 200 — the craftsman is removed from `favorites` | `DELETE /api/users/:id/favorites/:craftsmanId` |
| TC-63 | Fetching a user's notifications | `GET /api/notifications?userId=seed-user-1` | 200 — the notifications newest first | `GET /api/notifications` |
| TC-64 | Marking a notification as read | `PATCH /api/notifications/:id/read` | 200 — `read: true` | `PATCH /api/notifications/:id/read` |
| TC-65 | A technical support message (public) | `POST /api/support` — `{name, contact, message}` without login | 201 — the message is saved with status `open` | `POST /api/support` |
| TC-66 | Public browsing without login | `GET /api/craftsmen` with no session cookie and no `Authorization` token | 200 — the directory is open to visitors | `GET /api/craftsmen` |
| TC-67 | Uploading a file | `POST /api/upload` — multipart with the field `file` | 200 — `{url: "/uploads/..."}` and the file exists in `server/uploads/` | `POST /api/upload` |

### 2.9 Super admin privacy, conversations, the session and banning (US-8)

| # | Case | Inputs | Expected output | API endpoint |
|---|---|---|---|---|
| TC-68 | A normal admin requests the user list | `GET /api/admin/users` with an admin header carrying the `users` permission | 200 — the list contains no super admin | `GET /api/admin/users` |
| TC-69 | A normal admin requests the super admin's details | `GET /api/admin/users/:id` (super admin) with a normal admin header | 403 error | `GET /api/admin/users/:id` |
| TC-70 | The super admin requests the list | `GET /api/admin/users` with a super admin header | 200 — sees everyone, including themselves | `GET /api/admin/users` |
| TC-71 | The super admin's verification profile is hidden from a normal admin | `GET /api/admin/verifications` with an admin header carrying the `verify` permission (the super admin registered as a craftsman and uploaded documents) | 200 — the super admin's profile is not in the list; and accepting it → 403 | `GET /api/admin/verifications` · `POST /api/admin/verifications/:id/approve` |
| TC-72 | The super admin's complaints are hidden from a normal admin | `GET /api/admin/complaints` with an admin header carrying the `requests` permission | 200 — the super admin's complaints are not in the list | `GET /api/admin/complaints` |
| TC-73 | The super admin does not appear in "top craftsmen" for a normal admin | `GET /api/admin/reports` with a normal admin header | 200 — `topCraftsmen` without the super admin's profile | `GET /api/admin/reports` |
| TC-74 | An admin without the chats permission opens the conversations | `GET /api/admin/chats` and `GET /api/admin/chats/:requestId` with an admin header without `chats` | 403 error in both cases | `GET /api/admin/chats` · `GET /api/admin/chats/:requestId` |
| TC-75 | An admin with the chats permission sees the conversations | `GET /api/admin/chats` with an admin header carrying the `chats` permission | 200 — the normal conversations are visible and the super admin's conversations are hidden, and names only, without emails or phone numbers | `GET /api/admin/chats` |
| TC-76 | The super admin sees all the conversations | `GET /api/admin/chats` with a super admin header | 200 — all the conversations are visible | `GET /api/admin/chats` |
| TC-77 | Session validation | `GET /api/me` with an existing user's header / without a header / with a non-existent user's header | 200 / 401 / 401 | `GET /api/me` |
| TC-78 | Banning with no reason | `POST /api/admin/users/:id/ban` without a `reason` or with an empty reason | 400 error | `POST /api/admin/users/:id/ban` |
| TC-79 | Banning a user | `POST /api/admin/users/:id/ban` — `{reason}` with the `users` permission | 200 — `banned: true` and `banReason`, `bannedAt` and `bannedBy`; the banned user's login **succeeds normally** (200 with `banned` and `banReason`) and `GET /api/me` with their header → 200 with `banned: true` | `POST /api/admin/users/:id/ban` · `POST /api/auth/login` · `GET /api/me` |
| TC-80 | Lifting the ban | `POST /api/admin/users/:id/unban` with the `users` permission | 200 — the ban fields are cleared and login works again | `POST /api/admin/users/:id/unban` |
| TC-97 | A banned user logs in and `GET /api/me` works | Ban a user, then `POST /api/auth/login` with their credentials and `GET /api/me` with their header | 200 in both cases — the response contains `banned: true` and `banReason` | `POST /api/auth/login` · `GET /api/me` |
| TC-98 | A banned user gets 403 on the services | A banned user calls `POST /api/requests`, `PATCH /api/requests/:id` (accept), `POST /api/requests/:id/pay`, `POST /api/reviews`, `POST /api/requests/:id/messages` and `POST /api/users/:id/favorites` | 403 every time with the body `{ error: 'حسابك محظور: <السبب>', banned: true, banReason }` — and the session is not cleared (not 401) | the service endpoints |
| TC-99 | A banned user sends a support message and the admin sees it | A banned user sends `POST /api/support`, then the admin opens `GET /api/admin/support` | 201 — the message is saved with `userId`; the admin's list contains the message with `senderBanned: true` and a "banned" mark | `POST /api/support` · `GET /api/admin/support` |
| TC-100 | A banned craftsman is hidden from the directory | Ban a verified craftsman's account then `GET /api/craftsmen` | 200 — the banned craftsman is not in the list (and lifting the ban brings them back) | `GET /api/craftsmen` |
| TC-101 | Lifting the ban restores the services | A banned user is unbanned then calls `POST /api/requests` | 200 — the request is created normally | `POST /api/admin/users/:id/unban` · `POST /api/requests` |
| TC-102 | The banned screen in the interface (manual) | A banned user logs in from the browser | A restricted screen: a notice with the ban reason + an appeal form to the administration (sending it → a confirmation message) + a logout button — and no access to booking, requests, the worker dashboard or the admin panel | `src/components/BannedScreen.jsx` |
| TC-103 | Banning/unbanning takes effect without logging in again (manual) | A logged-in user is banned by the admin, and then unbanned | After the periodic check (20 seconds) the interface switches to the restricted screen without clearing the session, and after the ban is lifted the normal interface comes back automatically | `GET /api/me` (periodic check) |
| TC-104 | An admin with the users permission changes the name | `PUT /api/admin/users/:id` — `{name}` with an admin header carrying the `users` permission | 200 — the user updated with the new name | `PUT /api/admin/users/:id` |
| TC-105 | Editing data without the users permission | `PUT /api/admin/users/:id` and `PUT /api/admin/craftsmen/:id` with an admin header without `users` | 403 error | `PUT /api/admin/users/:id` and `PUT /api/admin/craftsmen/:id` |
| TC-106 | Editing a user's data with an empty name | `PUT /api/admin/users/:id` — `{name: '   '}` | 400 error | `PUT /api/admin/users/:id` |
| TC-107 | A normal admin cannot edit the super admin's name | `PUT /api/admin/users/:id` (super admin) with a normal admin header carrying the `users` permission | 403 error | `PUT /api/admin/users/:id` |
| TC-108 | Editing a craftsman's name updates both records | `PUT /api/admin/users/:id` for a craftsman user, then `GET /api/craftsmen/:id` | 200 — the new name is in the user record and the craftsman record together | `PUT /api/admin/users/:id` · `GET /api/craftsmen/:id` |
| TC-109 | The "Users" tab is clients and admins only (manual) | An admin opens the "Users" tab in the admin panel | The list contains clients and admins only — no account with the `craftsman` role | `src/pages/AdminPage.jsx` |
| TC-110 | The "Edit" button works in the craftsmen tab (manual) | An admin opens the "Craftsmen" tab, presses "Edit" on a craftsman and saves a new name | The name updates in the table and in the craftsman record; and the "Admins" tab still shows all the users | `src/pages/AdminPage.jsx` · `PUT /api/admin/users/:id` |
| TC-111 | A registered craftsman with no papers appears in the verification tab | A craftsman who signed up without uploading documents (`none`) + a craftsman who uploaded their papers (`pending`), then `GET /api/admin/verifications` with a super admin header | 200 — both are in the list: the first with status `none` ("no documents uploaded yet") and the second `pending` — with pending first | `GET /api/admin/verifications` |

### 2.10 The Khamsat-style verification system (US-3, US-5)

| # | Case | Inputs | Expected output | API endpoint |
|---|---|---|---|---|
| TC-81 | The directory contains verified craftsmen only | `GET /api/craftsmen` while an unverified craftsman is registered | 200 — the unverified craftsman is not in the list | `GET /api/craftsmen` |
| TC-82 | An unverified craftsman accepts a request | `PATCH /api/requests/:id` — `{status: "accepted", price: 200}` for an unverified craftsman | 403 error — "you must verify your identity first to accept requests", and the request stays `new` | `PATCH /api/requests/:id` |
| TC-83 | Finishing a job whose craftsman is not verified | `PATCH /api/requests/:id` — `{status: "done"}` on a paid request whose craftsman is not verified | 200 — `status: "done"` and `paymentStatus` stays `"paid"` (held), and a `payout_held` notification for the craftsman | `PATCH /api/requests/:id` |
| TC-84 | Approving the verification releases the held dues | `POST /api/admin/verifications/:id/approve` for a craftsman with a `done`, paid, held request | 200 — `verified: true`, and the request becomes `paymentStatus: "released"` | `POST /api/admin/verifications/:id/approve` |
| TC-85 | A re-verification request | `POST /api/admin/craftsmen/:id/request-reverification` with an admin header carrying the `verify` permission on a verified craftsman | 200 — `verificationStatus: "reverification_required"` and `verified: false`, and a `reverification_required` notification; the craftsman is hidden from the directory and their accepting requests → 403 | `POST /api/admin/craftsmen/:id/request-reverification` |
| TC-86 | Re-uploading + approval | `POST /api/verification` from the `reverification_required` status then approve | 200 — the upload returns the status to `pending`, and the approval returns `verified: true` and releases the held dues | `POST /api/verification` · `POST /api/admin/verifications/:id/approve` |
| TC-87 | Released dues are not withdrawn | `POST /api/admin/craftsmen/:id/request-reverification` for a craftsman with a `done` and `released` request | 200 — the request stays `paymentStatus: "released"` (there is no retroactive clawback) | `POST /api/admin/craftsmen/:id/request-reverification` |

### 2.8 Password hashing with bcrypt (US-1)

| # | Case | Inputs | Expected output | API endpoint |
|---|---|---|---|---|
| TC-88 | A new registration stores a bcrypt hash | `POST /api/auth/register` with a new user | 200/201 — `passwordHash` starts with `$2b$10$` and is 60 characters long | `POST /api/auth/register` |
| TC-89 | Login with an old SHA-256 hash + transparent upgrade | A user with an old SHA-256 hash logs in with the correct password | 200 — the login succeeds, the stored hash becomes bcrypt after the login, and logging in again with the new hash works | `POST /api/auth/login` |
| TC-90 | A wrong password is rejected for both hash types | A wrong password for a bcrypt account and for an old SHA-256 account | 401 error in both cases — and the old hash stays old (the upgrade happens only on a successful login) | `POST /api/auth/login` |

### 2.9 Per-craftsman upload folders (US-5)

| # | Case | Inputs | Expected output | API endpoint |
|---|---|---|---|---|
| TC-91 | Verification documents in the craftsman's folder | `POST /api/verification` with card and selfie files | 200 — the paths `/uploads/<craftsmanId>/id-front.jpg`, `id-back.jpg` and `selfie.jpg`, and the files are served at the same paths (200) | `POST /api/verification` |
| TC-92 | Uploading a work gallery into the craftsman's folder | `POST /api/upload` with a craftsman's header | 200 — the URL in the form `/uploads/<craftsmanId>/portfolio/<file>` and the file is served | `POST /api/upload` |
| TC-93 | Uploading with no craftsman record | `POST /api/upload` or `/api/verification` with a client account (no craftsman record) | 400 error — "there is no craftsman record linked to your account" | `POST /api/upload` · `POST /api/verification` |
| TC-94 | The old flat files are still served | `GET /uploads/<old-file>` at the root of the upload folder | 200 — the files uploaded before the reorganisation still work from their place | `GET /uploads/*` |

### 2.10 Migrating the database to MongoDB

| # | Case | Inputs | Expected output | API endpoint |
|---|---|---|---|---|
| TC-95 | Importing `db.json` preserves the data and the roles | The command `npm run migrate` on a copy of the real `db.json` | The counts match (11 users, 8 craftsmen, one request), the ids and roles are as they were (the super admin stays a super admin), and re-running does not duplicate the data | `npm run migrate` |
| TC-96 | The seeds on an empty database | Starting the server on an empty MongoDB | The seeds are planted automatically: 11 users + 8 verified craftsmen + one request, and the password `123456` with a bcrypt hash | — (startup) |

### 2.11 Security audit fixes (21 November)

| # | Case | Inputs | Expected output | API endpoint |
|---|---|---|---|---|
| TC-112 | Clearing the data without login | `DELETE /api/data` with no session cookie and no `Authorization` token | 401 error — the endpoint is protected | `DELETE /api/data` |
| TC-113 | Clearing the data with a normal admin | `DELETE /api/seed` with a non-super admin header | 403 error — clearing is for the super admin only | `DELETE /api/seed` |
| TC-114 | Clearing the seeds with a super admin | `DELETE /api/seed` with a super admin header | 200 — the rows marked `isSeed` are deleted and the real accounts are as they were | `DELETE /api/seed` |
| TC-115 | Clearing all the data with a super admin | `DELETE /api/data` with a super admin header | 200 — all the tables are cleared | `DELETE /api/data` |
| TC-116 | The public directory without sensitive fields | `GET /api/craftsmen` | 200 — no `idFront`/`idBack`/`selfie`/`phone` in any item | `GET /api/craftsmen` |
| TC-117 | A craftsman's details without documents or a phone for a visitor | `GET /api/craftsmen/:id` without login | 200 — no documents and no phone | `GET /api/craftsmen/:id` |
| TC-118 | The phone is visible to the client only after acceptance | `GET /api/craftsmen/:id` with the header of a client who has an `accepted` request with the craftsman, with a stranger client's header, and without login | The phone is visible to the client who is a party only, and hidden from the stranger and the visitor; and the record's owner and the admin see it | `GET /api/craftsmen/:id` |
| TC-119 | The admin verification endpoint with the full fields | `GET /api/admin/verifications` with an admin header (the `verify` permission) | 200 — it contains `phone` and the card and selfie images for review | `GET /api/admin/verifications` |
| TC-120 | Changing the price/craftsman with no status transition | `PATCH /api/requests/:id` with the body `{price: 999}` and no `status` | 200 — but the price is not changed (the change happens only inside acceptance) | `PATCH /api/requests/:id` |
| TC-121 | Changing the craftsman to an unverified one at acceptance time | `PATCH /api/requests/:id` — `{status: "accepted", price: 200, craftsmanId: <unverified>}` | Rejected — acceptance is for verified craftsmen only, and the request stays `new` | `PATCH /api/requests/:id` |
| TC-122 | Uploading a file that is not an image | `POST /api/verification` with a `.txt` or `.html` file | 400 error — images only | `POST /api/verification` |
| TC-123 | Uploading a file larger than 5MB | `POST /api/verification` with a 6MB image | 400 error — the limit is 5MB | `POST /api/verification` |
| TC-124 | Uploading a verification without login for a craftsman who has documents | `POST /api/verification` with a `craftsmanId` from the body and no header, where the craftsman's status is not `none` | 400 error — the fallback is allowed only for a `none` craftsman with no documents | `POST /api/verification` |
| TC-125 | Registering with an area saves it | `POST /api/auth/register` with `area` | 201 — `user.area` is saved and appears in `/api/me` | `POST /api/auth/register` |
| TC-126 | Promoting a banned user | `POST /api/admin/users/:id/promote` for a banned user with a super admin header | 400 error — "a banned user cannot be promoted" | `POST /api/admin/users/:id/promote` |
| TC-127 | Starting the work before payment | `PATCH /api/requests/:id` — `{status: "in_progress"}` on an `accepted` request that is unpaid | 400 error — "you cannot start the work before the client pays" | `PATCH /api/requests/:id` |
| TC-128 | Starting the work after payment | The same call on an `accepted`, paid request | 200 — the status is `in_progress` | `PATCH /api/requests/:id` |
| TC-129 | Cancelling a paid request = a refund | `PATCH /api/requests/:id` — `{status: "cancelled"}` on a paid request | 200 — `paymentStatus` becomes `refunded`, and a `payment_refunded` notification reached the client and the craftsman | `PATCH /api/requests/:id` |
| TC-130 | Refunds are excluded from the revenue reports | `GET /api/admin/reports` while a `refunded` request exists | 200 — `totalRevenue`, `totalCommission` and `totalPayout` do not include the refunded amount | `GET /api/admin/reports` |
| TC-131 | Editing a user's full data | `PUT /api/admin/users/:id` — new name, email, phone and area | The four fields are updated, and the phone is synchronised in the craftsman record if the user is a craftsman | `PUT /api/admin/users/:id` |
| TC-132 | Editing a user's data with a registered email | `PUT /api/admin/users/:id` — another account's email | 400 error and the user's data is not changed | `PUT /api/admin/users/:id` |
| TC-133 | Editing a craftsman's full data | `PUT /api/admin/craftsmen/:id` — new trade, bio, experience, area, phone and email | The fields are updated in the craftsman record, and the name, phone, email and area are synchronised with the user account | `PUT /api/admin/craftsmen/:id` |
| TC-134 | Editing a craftsman's data with a wrong trade or out-of-range experience | `PUT /api/admin/craftsmen/:id` — a trade that does not exist or 99 years of experience | 400 error | `PUT /api/admin/craftsmen/:id` |
| TC-135 | Cancelling a re-verification request from the admin | `POST /api/admin/verifications/:id/approve` on a craftsman whose status is `reverification_required` | 200 — the craftsman becomes verified again (`verified=true`) and appears in the directory without uploading new papers | `POST /api/admin/verifications/:craftsmanId/approve` |

---

## 3. Exit Criteria

- All 135 test cases pass (or any failure is documented in a bug report with its cause).
- `npm run build` succeeds without errors.
- The full demo scenario (README — "try the site quickly") runs without errors.
- No security test case fails (TC-06, TC-33, TC-34, TC-37, TC-50, TC-52, TC-53, TC-55, TC-56, TC-59).
