# Sanayei (صنايعي) project documentation — the `docs/` folder

Documentation for the graduation project (DEPI capstone) for the Sanayei website — an Arabic platform for ordering craftsmen.
All the files are in Arabic, and diagram names and technical terms stay in English as they are.

The functional documentation (user stories US-1 to US-10 with acceptance criteria) is in the
[`FUNCTIONAL_DOCS.md`](../FUNCTIONAL_DOCS.md) file at the project root.

## Folder contents

| File | Contents |
|---|---|
| [`proposal.md`](proposal.md) | Project proposal — problem, goals, scope, stakeholders, main features, technologies, timeline |
| [`risks.md`](risks.md) | Risk analysis — 7 risks (security, technical, operational) with probability, impact and a mitigation plan for each |
| [`kpis.md`](kpis.md) | Measurable success KPIs — performance, usage, service quality, business, and documentation/delivery |
| [`diagrams.md`](diagrams.md) | Diagrams in Mermaid — ERD (9 of the 11 collections from `server/models.ts`), DFD (context + level 1), Use Case Diagram, Sequence Diagram (booking and payment), State Diagram (request states), Class Diagram |
| [`test-plan.md`](test-plan.md) | Test plan — 135 numbered test cases (TC-01 to TC-135) with inputs and expected output, tied to the actual API endpoints |
| [`user-manual.md`](user-manual.md) | User manual — separate for each role: client, craftsman, admin (steps in order + demo accounts) |
| [`presentation-outline.md`](presentation-outline.md) | Final presentation outline — 13 numbered slides (problem, solution, architecture, live demo, challenges, future) |

## Other documentation files

| File | Location | Contents |
|---|---|---|
| `FUNCTIONAL_DOCS.md` | Project root | The ten user stories with acceptance criteria |
| `README.md` | Project root | Running the project, demo accounts, API endpoints, demo scenario, file map |
