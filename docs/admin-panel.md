# The admin panel

Login is **unified**: the admin logs in with their normal account from the login page, and if their role is
`admin` or `super_admin` the "Admin panel" link appears to them in the top bar.
Non-admins see no admin link at all, and if they try to open `/admin` they are sent back to
the home page. There is no separate admin login page and no seeded admin account.

**The super admin** is created from the server settings (`ADMIN_EMAIL`/`ADMIN_PASSWORD`
or `npm run create-admin` — see [`security.md`](security.md)). The super admin is the only one who promotes
registered accounts to admins from the "Admins" tab
(search by phone or email — and a banned user cannot be promoted, their ban must be
lifted first) and sets each admin's permissions individually:
**identity verification review**, **managing users and craftsmen**, **managing requests
and ratings** — and can edit any admin's permissions afterwards or demote them to their normal
role. No admin can remove or demote another admin, and the super admin himself
cannot be deleted or demoted by anyone.

The panel's sections: verification review (accepting/rejecting the card and the selfie — the list contains all
the craftsmen, even those who have not uploaded papers yet), users (clients and admins only —
craftsmen have their own tab), craftsmen (the verified ones),
requests and ratings, complaints, technical support, discount coupons, reports
(revenue, commissions, jobs per trade, top craftsmen), managing admins.
All the admin endpoints in the API check the role and the permissions on the server.
From the "Users" or "Craftsmen" tab an admin (with the `users` permission) can edit
any account's name with the "Edit" button — and if it is a craftsman, the name updates in the craftsman profile too.

**A security note:** the two clear-data endpoints (`DELETE /api/data` and `DELETE
/api/seed`) are for the super admin only (without login 401, and a normal admin 403) — and the two
clear buttons were removed from the footer for good. And the public craftsmen response (`GET /api/craftsmen`
and `GET /api/craftsmen/:id`) contains no card or selfie images and no phone;
the phone appears to the client only if they have an accepted request (or later) with the craftsman,
and the documents appear in the admin verification endpoint only. And uploads are restricted to images
(jpeg/png/webp) up to 5MB.
