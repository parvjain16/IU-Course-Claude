# CourseFinder — IU Bloomington course & graduation planner

A full-stack planner for Indiana University Bloomington undergraduates. You enter your
major, catalog year, coursework so far, target graduation date, interests and how much
you want to take each term; it produces a semester-by-semester plan that satisfies the
modelled degree requirements, respects prerequisites, balances workload, prefers
electives that match your interests, and explains every single course it picked.

**The academic logic is deterministic. AI is used only for personalisation and prose.**
The planner is a pure function of the dataset and your profile — it cannot invent a
requirement, a prerequisite or a course. The AI layer receives a finished plan and
rewrites the explanation; anything it says about a course or term that is not in the
plan is stripped before it reaches the screen.

---

## Read this before you trust a plan

This build ships a **seed snapshot** of IU data, not a live scrape.

The environment this was built in blocks outbound access to `bulletins.iu.edu`,
`luddy.iu.edu`, `gened.indiana.edu` and `utilities.registrar.indiana.edu`, so the
ingest pipeline could not be run against the real pages. Every course code, title and
requirement in `data/iu/dataset.json` was compiled from public IU sources, and **every
record carries its own source URL and a verification level**:

| Level | Meaning |
| --- | --- |
| `source-quoted` | Parsed directly out of the cited IU page by `scripts/ingest`. |
| `search-corroborated` | The value appeared in indexed content served from the cited IU page, but the page was not parsed end to end. |
| `needs-verification` | A structural placeholder, shaped like the real rule so the engine can run, **not** confirmed against the cited page. |

The current snapshot contains **0 source-quoted, 91 search-corroborated and 150
needs-verification records.** The UI says so on every screen: a banner at the top, a
badge on every requirement, and a chip on every course card that leans on an unverified
rule. Nothing is presented as authoritative that is not.

To replace the snapshot with parsed IU data, run the pipeline from a machine that can
reach IU:

```bash
npm run data:refresh -- --all
npm run data:validate
```

See [docs/DATA.md](docs/DATA.md) for what each stage does and what it deliberately
refuses to do automatically.

**CourseFinder is a planning aid, not a degree audit.** IU's bulletins and your
academic advisor are authoritative.

---

## Quick start

```bash
npm install
npm run dev          # API on :8787, UI on :5173
```

Open http://127.0.0.1:5173. A sample profile is loaded so there is something to look at
immediately; clear it from the sidebar.

Production build:

```bash
npm run build        # typecheck + bundle the UI into dist/web
npm start            # single server on :8787 serving the API and the UI
```

AI explanations are optional. Copy `.env.example` to `.env` and set `ANTHROPIC_API_KEY`
to enable them. Without a key everything still works — explanations come from the
deterministic narrator instead, and the UI says which one you are reading.

```bash
npm test             # 69 tests
npm run typecheck
```

### Single-file build

```bash
npm run build:standalone     # dist/standalone/coursefinder.html
```

The engine and the IU dataset both ship inside the client bundle, so this one
file is the whole product: planning, What If?, drag-to-pin, exports and every
appearance control work with no server and no network. Only AI narration needs
the API, and that path already falls back to the deterministic narrator.

---

## What it does

**Degree audit.** Your completed and in-progress coursework is matched against the
program's requirement tree. Matching is a real maximum bipartite matching, not a greedy
pass, so a course that could satisfy several requirements is never wasted on the wrong
one. Requirements live in *sharing pools*: a course counts at most once per pool, which
is how double counting between GenEd, the major and a minor is modelled.

**Prerequisite-correct scheduling.** Prerequisites are stored as expression trees
(`and` / `or` / minimum grade / concurrent / class standing / credit threshold /
advisory) and evaluated per term against what you will actually have finished by then.
Consent-of-instructor style requisites never block a plan; they surface as notes.

**Workload balancing, not credit maximising.** Each course carries a difficulty weight.
A term's load is measured in *effective credit hours* — real credits scaled by
difficulty — against a typical 15-credit term. The scheduler paces terms toward your
target date, interleaves hard and easy courses inside a term, and then runs a balancing
pass that moves courses between terms to flatten the peaks. A thin summer term is
dissolved back into the academic year when its courses fit elsewhere.

**Critical path awareness.** Courses are ranked by how much of the degree stacks behind
them, so a course that unlocks four others is never left until senior year. Courses
offered only in one season are placed the first term they are available.

**Interest-driven electives.** Your interests only decide which elective wins among
options that are all equally valid. They can never change whether a requirement is
satisfied.

**Honest failure.** When the target date is not reachable, the planner says so, names
the blockers, and suggests what to change. It never silently overloads a term or drops
a requirement to make the date work.

**What If?** Change the graduation date, credit caps, workload preference, summer
policy or minors and the plan is recomputed instantly with a diff against your current
one — same engine, no approximation, no round trip. The engine runs in the browser.

---

## Interface

Everything is customisable and persists to `localStorage`:

- **Theme** light / dark / system, **8 accent colours**, **3 densities**, **3 corner
  styles**, **3 typefaces**, and a base text-size slider.
- **Three plan layouts** — timeline, board, table.
- **Colour courses by** requirement, subject, workload or interest match.
- **Drag a course onto another term** to pin it there; the planner re-runs and tells you
  if the move breaks a prerequisite.
- Toggle individual panels, card details, and the data-confidence banner.
- Export the plan as JSON or CSV, print to PDF, export/import your appearance settings.
  Exports use a normal download when the page is served directly, and the host's
  file-save capability when it is embedded somewhere sandboxed.

Chart colours are deliberately **not** themeable. The visualisation palette was
validated for colour-vision deficiency and contrast against both surfaces; letting the
accent recolour a chart is how a chart stops being readable. Status is always an icon
plus a word plus a colour, never colour alone.

---

## Layout

```
src/core/          deterministic engine — no I/O, no framework, fully tested
  types.ts           domain model
  terms.ts           IU term arithmetic and PeopleSoft term codes (strm)
  prereq.ts          prerequisite evaluation
  prereq-parse.ts    prerequisite DSL, shared by the seed and the live ingest
  requirements.ts    requirement flattening, matching, progress
  scoring.ts         workload model and interest matching
  planner.ts         course selection, scheduling, balancing, feasibility
  whatif.ts          scenario application and plan diffing
  narrative.ts       template explanations (the no-AI path)
src/server/        Express API + the AI narration layer
src/web/           React UI
data/iu/           the IU snapshot + provenance
scripts/seed/      builds the snapshot from compact authored source
scripts/ingest/    the live refresh pipeline
tests/             69 tests
```

### API

| Route | Purpose |
| --- | --- |
| `GET /api/health` | Liveness, dataset size, whether AI is configured |
| `GET /api/catalog` | Programs, minors, provenance and integrity report |
| `GET /api/dataset` | The whole validated dataset |
| `POST /api/plan` | `{ profile }` → a full plan |
| `POST /api/whatif` | `{ profile, change }` → before, after and the diff |
| `POST /api/narrative` | `{ profile, ai? }` → explanations |

---

## Coverage

Four programs (B.S. Computer Science with five specialisations, B.S. Informatics with
four cognates, B.S. Data Science, B.A. Computer Science), five minors, the General
Education Common Ground requirements, and 133 courses across CSCI, INFO, MATH, STAT,
ECON, COGS, BUS, ENG-W and a spread of GenEd offerings.

Term-specific schedule data is **not** included — `offerings` is intentionally empty, so
the planner falls back to each course's typical offering pattern and labels every such
placement `typical` rather than pretending it confirmed a section.
