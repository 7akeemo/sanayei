# TypeScript in the project (a gradual conversion)

The project is being converted to TypeScript **gradually** — the server first, then the front end.
A gradual conversion means the project stays working at every step, and each file that is converted
is checked on its own before the next one.

## What has been converted?

| File | Status | Notes |
|---|---|---|
| `server/types.ts` | ✅ new | Types for all eleven MongoDB collections (User, Craftsman, Request, Review, ChatMessage, Complaint, Notification, Coupon, SupportMessage, HomeProfile, Quote and Database) + the status types (`RequestStatus`, `PaymentStatus` and `VerificationStatus`) — the type and field names are clear and explained in the study sheet |
| `server/db.ts` | ✅ converted from `db.js` | The MongoDB database layer (connection + load/save + id generation + rating calculation) — typed from `types.ts` |
| `server/models.ts` | ✅ new | Mongoose models for the eleven collections |
| `server/seed.ts` | ✅ new | The demo data (planted if the database is empty) |
| `server/password.ts` | ✅ new | Password hashing with bcrypt + verifying old hashes |
| `server/otp.ts` | ✅ converted from `otp.js` | Exactly the same logic (a 6-digit code, valid for 10 minutes, single use) |
| `server/email.ts` | ✅ converted from `email.js` | Exactly the same logic (SMTP from `.env` + the demo mode that prints the code) |
| `server/server.js` | ⏳ still JavaScript | The big API file (76 endpoints) — it will be converted in the next step |
| `src/` (the front end) | ⏳ still JavaScript | Outside the conversion for now — it will be converted after the server |

## TypeScript settings

The `tsconfig.json` file at the project root:

- `module: NodeNext` and `target: ES2022` — suitable for an ESM project (`"type": "module"`)
- `strict: true` — the maximum precision in type checking
- `include` limited to `server/` only — the front end is not checked for now
- `outDir: server-dist` — the output folder if you convert the `.ts` files to ready-to-run `.js`

An important note: with `NodeNext`, relative imports are written with the `.js` extension
even if the original file is `.ts` — for example: `import { loadDB } from './db.js'`
and TypeScript understands that `db.ts` is meant. This is not a mistake — it is the correct way
in ESM projects.

## TypeScript commands

```bash
npm run typecheck     # check the types without generating files (it must succeed with no errors)
npm run build:server  # convert the .ts files to .js in the server-dist/ folder
npm run dev:server    # run the server with tsx — it runs .ts files directly with no build
```

Normal running is as it is: `npm run dev` runs the server (with `tsx`) and the front end
(with Vite) together, and `npm run build` builds the front end as before.

## The full conversion plan

1. **✅ Phase 1 — the types and the small files (done):** `types.ts` + converting
   `db.ts`, `otp.ts` and `email.ts`, with `tsconfig.json` and the `typecheck`
   and `build:server` scripts, and running the server with `tsx`.
2. **⏳ Phase 2 — the server in full:** converting `server.js` to `server.ts` with Express
   types (`Request` and `Response`) — and that will make `tsc --noEmit` check all
   the 76 API endpoints and reveal any mistake in the shape of the data before running.
   (It will need the `@types/express` and `@types/multer` packages as devDependencies)
3. **⏳ Phase 3 — the front end:** converting `src/` to TypeScript file by file, starting
   with the data files (`src/data/`) and then the components (`src/components/`),
   while widening `tsconfig.json` (or a separate `tsconfig` file for the front end) to include `src/`.

## A note about Docker

The server now depends on `.ts` files and runs with `tsx`, so the back end image
(`Dockerfile.backend`) installs all the dependencies (including `tsx`) and runs
the server with `npx tsx server/server.js` — and plain Node cannot run `.ts` files.
