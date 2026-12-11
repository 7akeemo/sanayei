# Success indicators (KPIs) — Sanayei (صنايعي) project

> Every indicator here is **measurable** — it has a numeric target, a measurement method and a clear data source.
> The indicators are split into four categories: performance, usage, service quality, and business success.

---

## 1. Performance indicators

| # | Indicator | Target | Measurement method |
|---|---|---|---|
| KPI-1 | API response time (average) | Under 200ms for normal requests (locally) | Measure `fetch` time in the browser, or `curl -w` on `/api/craftsmen` and `/api/requests` |
| KPI-2 | First page load time (LCP) | Under 2.5 seconds on a normal connection | Browser tools (Lighthouse) on the `build` version |
| KPI-3 | Build success rate | 100% — `npm run build` succeeds without errors | Run `npm run build` before every delivery |
| KPI-4 | API test success rate | 100% of the test plan cases pass | Execute `test-plan.md` + run `npm test` (Vitest + Supertest) |

## 2. Adoption & Usage indicators

| # | Indicator | Target (for the demo) | Measurement method |
|---|---|---|---|
| KPI-5 | Registration completion | 100% of valid registration attempts create an account and confirm the OTP successfully | Scenario US-1 in the test plan |
| KPI-6 | Successful booking rate | 100% of valid bookings with an available craftsman create a request with status `new` | Scenario US-2 |
| KPI-7 | Feature usage | Every main feature (chat, favourites, coupon, warranty) is tried at least once in the demo | Demo scenario checklist in the README |

## 3. Service Quality indicators

| # | Indicator | Target | Measurement method |
|---|---|---|---|
| KPI-8 | Request completion rate | 100% of the requests accepted in the demo scenario reach `done` | Track request statuses in `db.json` / the admin panel |
| KPI-9 | Verification review time | Under 24 hours from uploading the documents to the admin decision (operational target) | The gap between the verification's `createdAt` and the decision date — measured in actual operation |
| KPI-10 | Payment calculation accuracy | 100% — the discount, the commission (10%) and the payout (90%) are correct in every transaction | Cases TC-12 to TC-15 in the test plan |
| KPI-11 | Complaint resolution rate | 100% of the complaints opened in the demo are resolved from the admin panel | `GET /api/admin/complaints` — status `resolved` |
| KPI-12 | User satisfaction (rating) | An average rating of at least 4 out of 5 in the demo data | Average `rating` in the `reviews` table |

## 4. Business indicators

| # | Indicator | Target | Measurement method |
|---|---|---|---|
| KPI-13 | Revenue report accuracy | `totalRevenue`, `totalCommission` and `totalPayout` in `GET /api/admin/reports` match a manual calculation from the paid requests | Manual comparison in the demo scenario |
| KPI-14 | Trade coverage | 8 trades available in the directory, and at least one craftsman per trade in the demo data | `GET /api/craftsmen` — number of trades covered |
| KPI-15 | Verified craftsmen rate | 100% of the demo craftsmen are verified (`verified: true`) | The `craftsmen` table in `db.json` |

## 5. Documentation and delivery indicators (Capstone)

| # | Indicator | Target | Measurement method |
|---|---|---|---|
| KPI-16 | User story coverage | 10/10 user stories documented with acceptance criteria | `FUNCTIONAL_DOCS.md` |
| KPI-17 | Documentation completeness | Every section of the DEPI guide is covered (proposal, risks, KPIs, diagrams, testing, user manual, presentation) | The `docs/` folder |
| KPI-18 | Meeting the deadlines | Implementation before 30 November 2026, and the presentation and reports on 12 December 2026 | The DEPI guide dates (the presentation was moved to Saturday 12 December 2026) |

---

## Quick summary — the 5 most important indicators for the demo

| Indicator | Target |
|---|---|
| API response time | < 200ms |
| Request completion rate in the demo | 100% |
| Payment calculation accuracy (discount / 10% commission / 90% payout) | 100% |
| User stories implemented and documented | 10/10 |
| API test success | 100% |
