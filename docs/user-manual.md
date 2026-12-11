# User manual — Sanayei (صنايعي) project

> A separate guide for each role: **client**, **craftsman**, **admin**.
> The deployed site: **https://sanayei.onrender.com** (Render + MongoDB Atlas; the free instance sleeps after
> 15 minutes without traffic, so the first request can take about 50 seconds).
> To run it locally: `npm run dev` from the project folder, then open `http://localhost:5173`
> (the server is on `http://localhost:3001`).

---

## Demo accounts (the password for all accounts: `123456`)

| Account | Phone / email | Role |
|---|---|---|
| أحمد محمد | `01111111111` / `client@sanayei.local` | Client |
| سارة أحمد | `01111111112` / `sara@sanayei.local` | Client (for trying admin promotion) |
| علي حسن | `01111111113` / `ali@sanayei.local` | Client (for trying admin promotion) |
| عمر إبراهيم | `01000000001` / `omar@sanayei.local` | Craftsman |
| محمود عبد الله | `01000000002` / `mahmoud@sanayei.local` | Craftsman (has a demo request in his inbox) |
| كريم عادل | `01000000003` / `karim@sanayei.local` | Craftsman |
| حسن علي | `01000000004` / `hassan@sanayei.local` | Craftsman |
| مصطفى سعيد | `01000000005` / `mostafa@sanayei.local` | Craftsman |
| طارق محمود | `01000000006` / `tarek@sanayei.local` | Craftsman |
| إسلام أحمد | `01000000007` / `eslam@sanayei.local` | Craftsman |
| يوسف خالد | `01000000008` / `youssef@sanayei.local` | Craftsman |

> There is no seeded demo admin account, and signing up never creates an admin — **the super admin
> is created from the server settings**: `npm run create-admin -- admin@sanayei.local
> "an 8-character password"` or `ADMIN_EMAIL`/`ADMIN_PASSWORD` in `.env` before running.

---

## Part one: the client guide

### 1. Creating an account and logging in

1. Press "Login / Sign up" in the top bar.
2. Choose "Sign up" and fill in: name, phone, email, password, and choose the role **client**.
3. A 6-digit OTP code will arrive by email — enter it on the confirmation screen
   (the code is valid for 10 minutes). In demo mode the code appears in the
   "demo mode" box on the site itself.
4. After that you can log in with the phone **or** the email + password.
5. Forgot your password? From the login screen press "Forgot password", enter your email,
   confirm the code that arrives, and set a new password.

### 2. Searching for a craftsman

1. From the home page, choose a trade from the grid of eight trades, or open the "Craftsmen" page.
2. Use search and filtering: by trade and area, and sort by highest rated or
   nearest to your area.
3. Press any craftsman to see their page: the bio, the ratings with client comments,
   the work gallery, working hours, and the "verified ✓" badge if their identity has been verified.
4. Press the heart to add the craftsman to your favourites (and you can remove them with the same button).

### 3. Booking

1. From the craftsman's page press "Book with him", or from the booking page make a general request for any craftsman
   in the trade.
2. Fill in the form: trade, description of the problem, area, address, and choose a preferred time
   from the craftsman's available times, and tick "Urgent?" if the case is urgent.
   (Your details are filled in automatically from your account.)
3. Press "Send request" — the request appears in "My requests" with status "new", and the craftsman
   gets a notification.
4. Note: a booking is rejected automatically with a craftsman who is unavailable — choose another craftsman or change the time.

### 4. Following the request and paying

1. Open "My requests" — you will find all your requests with a progress bar showing the current stage.
2. When the craftsman accepts at a price, the price and **the craftsman's number** appear, along with the payment box.
3. Pay: choose the payment method (cash / Vodafone Cash / card) and if you have a discount coupon
   enter it — the discount, the commission (10%) and the final amount appear before confirmation.
4. After acceptance you can message the craftsman in the chat inside the request page.
5. When the craftsman starts and finishes, the request status updates automatically (there is also an automatic refresh
   every 20 seconds).

### 5. After the job is finished

1. From "My requests" press "Print receipt" — the receipt has the amount, the discount, the commission,
   the craftsman's payout and the payment method.
2. Rate the craftsman with stars (1–5) and write a comment — one rating per request.
3. If there is a problem with the work, press "Complaint" **inside the warranty period (7 days)** from the completion
   date — the admin will review it.
4. Liked the work? Press "Book with him again" from the request page.

---

## Part two: the craftsman guide

### 1. Creating a craftsman account

1. Press "Login / Sign up" and choose "Sign up", then the role **craftsman**.
2. Fill in your details and add: trade, area, and years of experience.
3. Confirm your account with the OTP code that arrives by email.
4. As soon as you sign up, the server creates a **craftsman profile** for you in the directory automatically
   (so you appear to clients straight away).

### 2. Identity verification (to get the "verified ✓" badge)

1. From the worker dashboard, open the "Identity verification" section.
2. Upload a photo of the card **front and back**, and take a **live selfie** with the camera
   (or upload a selfie photo).
3. Your status will be "under review" until the admin reviews the documents.
4. If accepted: the "verified ✓" badge appears on your profile and you get a notification.
   If rejected: you get a rejection notification and you can upload documents again.

### 3. Managing requests

1. Open the "Worker dashboard" — you will find your statistics: new requests, in progress,
   completed jobs, total income, and the rating.
2. The requests box is split: **new** / **in progress** / **completed**.
3. For a new request: press "Accept" and write your price (it must be greater than zero), or "Reject".
4. After the client pays, press "I started the work" when you begin, and "I finished the job" when you finish.
5. After completion: the amount is released to you (it appears in your income), and you can rate the client
   (mutual rating).

### 4. Managing your profile

- **Available / unavailable:** a button in your dashboard — when you are unavailable, clients cannot
  book with you.
- **Availability:** set your working days and hours — the client can only book at your available times.
- **Work gallery:** upload photos of your work so clients see them on your page.
- **Edit profile:** edit the bio, the indicative prices and the area from your dashboard.
- **Chat:** message the client inside the request page after acceptance.
- **Ratings:** see the ratings you have received from clients in your dashboard.

---

## Part three: the admin guide

### 1. Logging in to the panel

Login is **unified** — there is no separate admin login page:

1. Log in with the super admin account created with `npm run create-admin` (or
   with your account if you were promoted to admin before) — from the normal "Login / Sign up" page.
2. After logging in, the "Admin panel" link appears in the top bar (it shows
   to admins only — non-admins see no admin link at all).
3. If your account is not an admin and you try to open `/admin`, you are sent back to the home page.

### 2. Reviewing identity verification

1. Open the "Verification review" section — you will find **all craftsmen**, including those who signed up
   but have not uploaded papers yet (their status is "no documents uploaded yet"), and the craftsmen who uploaded
   documents (status "under review") appear first.
2. Open any craftsman's profile and look at the card front and back and the selfie.
3. Press "Accept" (they get the "verified ✓" badge and a notification) or "Reject"
   (they get a rejection notification).
4. This section needs the **identity verification review** permission — an admin without
   this permission cannot accept or reject.

### 3. Managing users and craftsmen

1. The "Users" section: **clients and admins only** accounts (without passwords) —
   craftsmen have their own tab. You can **edit the name** of any account with the "Edit" button,
   and ban a user for a mandatory reason (the super admin cannot be banned, and banning admins
   is for the super admin only). A banned user **logs in normally** but sees a restricted screen with the
   ban reason and an appeal form to the administration — and all their services are suspended (booking/accepting/paying/
   rating/chat) until you lift their ban from the same place. There is no account deletion — a ban
   is the alternative.
2. The "Craftsmen" section: the verified craftsmen's profiles and their verification statuses — and you can edit
   any craftsman's name from here too (the name updates in their account and their profile together).
3. Needs the **manage users and craftsmen** permission.

### 4. Managing requests, complaints and support

1. The "Requests and ratings" section: all requests with their statuses, and the ratings.
2. The "Complaints" section: client complaints — open the complaint and read it, and press "Resolve complaint"
   after you have dealt with it (the status becomes `resolved`).
3. The "Technical support" section: support messages from visitors and clients — reply to them and resolve them.
   Appeal messages from banned users appear with them marked "banned".
4. Needs the **manage requests and ratings** permission for complaints.

### 5. Viewing conversations

1. The "Conversations" section: a list of the request chats — press any conversation to see its messages.
2. Viewing is **read only** — an admin does not send messages in other people's conversations.
3. Only names are shown — without the participants' emails or phone numbers.
4. This section needs the **view conversations** permission (`chats`) — the super admin has all permissions.

### 6. Discount coupons

1. The "Discount coupons" section: create a coupon with a code and a discount percentage (the code is unique — it cannot repeat).
2. You can activate or stop any coupon, or delete it.
3. Clients apply the coupon at payment time.

### 7. Reports

1. The "Reports" section shows:
   - Total revenue (`totalRevenue`) — the sum of the amounts paid after the discount.
   - Total commissions (`totalCommission`) — 10% of every job.
   - Total payout to craftsmen (`totalPayout`) — 90%.
   - Jobs by trade, the top craftsmen, and the number of users, requests and completed requests.

### 8. Managing admins (super admin only)

1. The "Admins" section is available to the super admin only — a normal admin does not see this tab at all.
2. Promote a registered account to admin: search for it by phone, email or name,
   and set its permissions (each admin's permissions are independent of the others):
   - **Identity verification review** (`verify`)
   - **Manage users and craftsmen** (`users`)
   - **Manage requests and ratings** (`requests`)
   - **View conversations** (`chats`)
3. You can edit any admin's permissions afterwards from the same tab, or demote them to their normal
   role, or ban them for a reason. No admin can remove or demote another admin, and the super
   admin himself cannot be banned or demoted by anyone.

---

## Frequently asked questions (from the FAQ page on the site)

- **Do I have to sign up to browse?** No — browsing, the craftsman directory and the FAQ
  are open without an account. Signing up is required only for booking, "My requests" and the worker dashboard.
- **I got banned — what happens?** You log in to your account normally, but you see a screen with the ban
  reason and all your services are suspended (no booking, no requests, no chat). You can send an appeal
  to the administration from the same screen, and if the admin lifts your ban the services come back on their own without
  you logging in again.
- **How do I cancel a request?** From "My requests" — cancelling is available while the request is still "new" or "accepted".
- **How long is the warranty?** 7 days from the job's completion date — you can complain within it.
- **When do I pay?** The client pays when they accept the craftsman's price (before the work starts), and the platform
  holds the amount until the job is finished and then releases it to the craftsman.
- **How much is the commission?** The platform takes 10%, and the craftsman is owed 90%.
