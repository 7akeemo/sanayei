# Sanayei (صنايعي) project documentation — the `docs/` folder

Documentation for the graduation project (DEPI capstone) for the Sanayei website — an Arabic platform for ordering craftsmen.
All the files are in Arabic, and diagram names and technical terms stay in English as they are.

The functional documentation (user stories US-1 to US-10 with acceptance criteria) is in the
[`FUNCTIONAL_DOCS.md`](../FUNCTIONAL_DOCS.md) file at the project root. The
[`README.md`](../README.md) at the root is the place to start: it covers running the project, the
live deployment, the demo accounts and the main features.

## The application

How the site works, and how to work on it.

| File | Contents |
|---|---|
| [`api.md`](api.md) | Every API endpoint, grouped by area (accounts and OTP, craftsmen and verification, requests and payment, quotes, tracking, ratings and chat, admin, data management) |
| [`auth.md`](auth.md) | Login and registration: the session, the roles, and the mandatory email confirmation |
| [`admin-panel.md`](admin-panel.md) | The admin panel: creating the super admin, the tabs, and the permissions |
| [`payments.md`](payments.md) | Payment and commission: how the amount, the discount and the 10% commission are calculated |
| [`request-lifecycle.md`](request-lifecycle.md) | The request lifecycle step by step, from booking to rating |
| [`walkthrough.md`](walkthrough.md) | A step-by-step run through the whole flow with the demo accounts |
| [`testing.md`](testing.md) | The automated tests: how to run them, what the 274 tests cover, and the in-memory test database |
| [`database.md`](database.md) | MongoDB: setup, Compass, the `db.json` migration, where the data is saved, and how to delete the demo data |
| [`security.md`](security.md) | What was hardened in this version (sessions, ownership, private documents, OTP) and what is still simulated |
| [`file-map.md`](file-map.md) | Every file in the project and what it does, plus the folder tree |
| [`typescript.md`](typescript.md) | The gradual TypeScript conversion: what is converted, the settings, the commands and the plan |

## The capstone documents

| File | Contents |
|---|---|
| [`proposal.md`](proposal.md) | Project proposal — problem, goals, scope, stakeholders, main features, technologies, phases of work |
| [`risks.md`](risks.md) | Risk analysis — 7 risks (security, technical, operational) with probability, impact and a mitigation plan for each |
| [`kpis.md`](kpis.md) | Measurable success KPIs — performance, usage, service quality, business, and documentation |
| [`diagrams.md`](diagrams.md) | Diagrams in Mermaid — ERD (9 of the 11 collections from `server/models.ts`), DFD (context + level 1), Use Case Diagram, Sequence Diagram (booking and payment), State Diagram (request states), Class Diagram |
| [`test-plan.md`](test-plan.md) | Test plan — 135 numbered test cases (TC-01 to TC-135) with inputs and expected output, tied to the actual API endpoints |
| [`user-manual.md`](user-manual.md) | User manual — separate for each role: client, craftsman, admin (steps in order + demo accounts) |

## Other documentation files

| File | Location | Contents |
|---|---|---|
| `FUNCTIONAL_DOCS.md` | Project root | The ten user stories with acceptance criteria |
| `README.md` | Project root | The entry point: live deployment, screenshots, architecture, quick start, demo accounts, main features, and the index of the documentation |
