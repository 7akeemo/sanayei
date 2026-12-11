# The request lifecycle (Data Flow) — step by step

1. **Booking (client):** the client fills in the booking form (their details are filled in automatically from their account)
   and chooses a preferred time from the craftsman's availability → `POST /api/requests`
   → the server saves the request with status `new` → a notification for the craftsman.
2. **Acceptance (craftsman):** the craftsman sees the request in their dashboard and enters their price
   → `PATCH /api/requests/:id` with the body `{"status":"accepted","price":300,"craftsmanId":"..."}`.
3. **Payment (client):** the client pays when accepting the price (a payment method + an optional coupon)
   → `POST /api/requests/:id/pay` → the server calculates the discount, the commission (10%) and the payout (90%).
4. **Chat:** after acceptance, the client and the craftsman can message each other on the request page.
5. **Starting:** the craftsman presses "I started the work" → a `PATCH` with the status `in_progress`.
6. **Finishing:** the craftsman presses "I finished the job" → a `PATCH` with the status `done`
   → the server sets the completion date and the **7-day warranty** and releases the amount to the craftsman.
7. **Rating (mutual):** the client rates the craftsman with stars, and the craftsman rates the client too.
8. **Receipt:** the client prints a receipt with all the details from "My requests".

Every change after saving makes the front end request the data again (the `refresh` function in `App.jsx`),
and there is an automatic refresh every 20 seconds, so the screen always shows the latest data from the server.
