# Payment and commission (demo)

Payment happens **through the platform** (a demo payment — it records the amounts with no real payment gateway):

1. The craftsman accepts the request at a price (for example 300 EGP).
2. The client pays when accepting the price (before the work starts) — they choose the payment method
   (cash / Vodafone Cash / card) and can apply a discount coupon.
3. The platform takes a **10% commission**, and the craftsman is owed **90%**.
   Example: 300 EGP − a 20% discount (60) = 240; the commission is 24 and the craftsman gets 216.
4. After the job ends, the amount is released to the craftsman (the status becomes `released`)
   and it appears in their income and in the admin reports.
5. The client can print a **receipt** with all the details (the amount, the discount, the commission, the payout, the payment method).

> **Two rules:** the craftsman cannot start the work before the client pays (the transition
> `accepted → in_progress` is rejected with 400 if the request is unpaid, and the button is disabled in
> the craftsman's dashboard). And if the client cancels a paid request, the amount is refunded (`paymentStatus`
> becomes `refunded`) and it is excluded from the revenue reports and the craftsman's income, with a notification
> to both parties.

> Note: the payment timing (on accepting the price) is the default choice in this version,
> and if you would like to change it (payment after the job ends instead), the change is in two places:
> the payment condition in `POST /api/requests/:id/pay` in `server/server.js`
> (accept `done` instead of `accepted`), and the appearance of the payment box in `MyRequestsPage.jsx`.
