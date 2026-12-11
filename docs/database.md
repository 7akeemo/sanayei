# MongoDB database — setup and migration

The database is **MongoDB** (through Mongoose), and the models are in `server/models.ts`
(11 collections: users, craftsmen, requests, reviews, messages, complaints,
notifications, coupons, support, homeProfiles and quotes). The server connects to the URL in the
`MONGO_URI` variable (see `.env.example`) and retries if the connection fails at startup.

## How do you see the data? (MongoDB Compass)

- Download **MongoDB Compass** (free from the MongoDB site) and open it.
- Connect to the URL `mongodb://localhost:27017` — you will find a `sanayei` database
  with the eleven collections inside it, and every record is a JSON document you can browse and edit.
- In Docker the `27017` port is published on your machine, so Compass works with the
  `mongo` container at the same URL with no extra configuration.

## Moving your old data from `db.json` (the migration command)

If you have accounts and data in the old `server/db.json` file (from an old Docker version,
for example), move them to MongoDB with one command — without losing any account or role:

```bash
npm run migrate
```

The script (`server/migrate-from-json.js`) reads `db.json` and imports it into MongoDB
while keeping the ids and the roles as they are (the super admin stays a super admin),
and it is safe to re-run (it updates what exists instead of duplicating it). And if the database
is empty to begin with, the server plants the demo data automatically on the first run
(11 users + 8 verified craftsmen + one request).

> The `db.json` file is still in the project as an import source for the migration only —
> the server itself no longer reads from it or writes to it.

## Where is the data saved?

- All the data is saved in a **MongoDB** database (the `sanayei` database) in 11
  collections — you can see it and browse it with **MongoDB Compass** (see the
  "MongoDB database" section above). In Docker the data is in a named volume
  `mongo-data`, so it stays saved even after `docker compose down`.
- The old **`server/db.json`** file stays as an import source for the migration command
  (`npm run migrate`) only — the server no longer reads from it or writes to it.
- The uploaded images are in the **`server/uploads/`** folder — each craftsman has their own folder
  named after them (`<craftsmanId>/`) with their photos and work gallery (`portfolio/`) inside.
- Only the session (the data of the user who logged in) is saved in the browser's localStorage
  under the key `sanayei_user`, without the password — one unified session for the client,
  the craftsman and the admin.
- The language and theme choice is saved in localStorage too (`sanayei_lang` and `sanayei_theme`).

## How do you delete the demo data?

The project comes with demo data (11 users + 8 craftsmen + one request),
marked "demo" next to them, so the site does not open empty the first time.

> On the live site (https://sanayei.onrender.com) these two buttons work on the real database, so the
> demo accounts and the demo request disappear for everyone using it. Press them only if you really mean
> to reset the live demo.

> **There is no button for this in the interface.** Earlier versions of this README described two
> buttons, "Delete the demo data" and "Clear all data", at the bottom of the page. They do not exist in
> the app: the pages have no footer and no such control, for a visitor or for an admin. The two
> operations exist only as API endpoints, and only a super admin can call them:

| Endpoint | What it deletes |
|---|---|
| `DELETE /api/seed` | Every row marked as demo (`isSeed: true`) in every collection, and keeps the real rows |
| `DELETE /api/data` | Everything in every collection, **including all the user accounts** |

> About `DELETE /api/data`: it also removes the super admin account. The account comes back on the next
> start-up only if `ADMIN_EMAIL`/`ADMIN_PASSWORD` are set (that is how it is set up on the live site);
> otherwise you have to recreate it with `npm run create-admin`. The session you are using stops working
> as soon as your account is gone.

Both need a super-admin session. Log in, take the `token` from the login response (or the
`sanayei_session` cookie), and call the endpoint:

```bash
curl -X DELETE https://sanayei.onrender.com/api/seed -b "sanayei_session=<token>"
```
