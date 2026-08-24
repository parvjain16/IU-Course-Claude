# The IU dataset

Everything academic in CourseFinder comes from `data/iu/dataset.json`. The engine reads
that file and nothing else — there is no hard-coded requirement anywhere in the code.
This document explains how the file is produced, what its provenance fields mean, and
what the refresh pipeline deliberately refuses to do on its own.

## Provenance is not optional

Every course, every requirement node, every offering record and every program carries a
`source`:

```json
{
  "url": "https://bulletins.iu.edu/iub/sice/2025-2026/undergraduate/degree-programs/bs-computer-science/basic-degree-req.shtml",
  "label": "IU Bulletin — B.S. Computer Science, Basic Degree Requirements",
  "retrievedAt": "2026-08-24",
  "catalogYear": "2025-2026",
  "verification": "search-corroborated",
  "quote": "Students must successfully complete a minimum of 120 credit hours…"
}
```

`verification` is the field that matters:

- **`source-quoted`** — the value was parsed out of the cited page by
  `scripts/ingest`. The `quote` field holds the text it came from.
- **`search-corroborated`** — the value appeared in indexed content served from the
  cited page, but the page itself was not parsed end to end.
- **`needs-verification`** — a structural placeholder. It is shaped like the real rule
  so the engine can run and so a plan is not silently short, but it has **not** been
  confirmed. The planner counts these, warns about them, and the UI marks every course
  that depends on one.

`loadDataset()` recomputes a `verificationSummary` on every load, so the counts in the
UI are never stale.

## Referential integrity

`loadDataset()` also cross-checks the file: a requirement that names a course the
dataset does not have is an **error** (it would silently under-count a degree), and a
prerequisite pointing at a missing course is a **warning** (the planner degrades to
treating it as satisfied, which is visible but not fatal). `npm run data:validate`
prints both and exits non-zero on any error. The refresh pipeline refuses to write a
dataset that fails this check.

## Building the seed

```bash
npx tsx scripts/seed/build.ts
```

`scripts/seed/` holds the authored source in a compact form — courses as tuples,
requirements built through small helpers — and emits the validated JSON. Prerequisites
are written in the DSL from `src/core/prereq-parse.ts`:

```
CSCI-C 212 & CSCI-C 241          both required
CSCI-C 200 | CSCI-C 211          either one
CSCI-C 212{C-}                   minimum grade
CSCI-C 241~                      may be taken concurrently
cr>=26                           credit-hour threshold
standing:Junior                  class standing
@consent of instructor           advisory; never blocks a plan
```

The seed also encodes **credit-overlap groups** ("credit given for only one of…"), which
is what stops the planner scheduling an intro programming course for a student who has
already passed the advanced one.

## Refreshing from IU

```bash
npm run data:refresh -- --courses     # re-parse bulletin course descriptions
npm run data:refresh -- --schedule    # pull term offerings from the Course Browser
npm run data:refresh -- --programs    # write a requirement REVIEW REPORT
npm run data:refresh -- --all
npm run data:refresh -- --terms 2026F,2027S
npm run data:refresh -- --no-cache
```

Requires outbound access to `bulletins.iu.edu` and
`utilities.registrar.indiana.edu`. Every page fetched is cached under
`data/iu/.raw/` (git-ignored) so a parse can be re-run and audited without hitting IU
servers again. Requests are throttled and carry an identifying user agent.

### Courses

Bulletin course pages render each course as a block:

```
CSCI-C 343 DATA STRUCTURES (4 cr.) P: CSCI-C 212 and C 241.
Systematic study of data structures…
```

The parser works on the page's text rather than a CSS layout — that is the part of
these pages that has been stable across bulletin years. Prose prerequisites are
converted to the DSL above, with bare catalog numbers ("or C 343") inheriting the
subject that precedes them, and comma lists read as conjunctive or disjunctive
depending on the trailing connective.

Refreshing courses **overwrites** the factual fields (title, credits, description,
prerequisites, corequisites, source) and **preserves** the curated ones (topic tags,
workload weight, typical offering pattern, GenEd attributes, credit-overlap groups) —
those are judgements, not facts, and IU does not publish them.

### Schedule of classes

The IU Course Browser exposes public per-course, per-term pages:

```
https://utilities.registrar.indiana.edu/course-browser/prl/soc{strm}/{SUBJ}/{SUBJ}-{CATALOG}.shtml
```

`strm` is IU's PeopleSoft term code: `4000 + (year - 2000) * 10 + season`, where Spring
is 2, Summer is 5 and Fall is 8. This is verified against public URLs — `soc4208` is
Fall 2020 and `soc4212` is Spring 2021 — and is covered by a test.

The subject index is fetched first so the crawl does not need one request per course in
the catalogue. A page that exists means the course runs that term; the number of class
rows becomes the section count. Offering records are written with
`verification: "source-quoted"`, and the planner then labels those placements
`scheduled` rather than `typical`.

### Degree requirements — read this part

Requirement pages are prose plus tables, and their structure varies by school and by
bulletin year. Guessing a requirement tree from them is exactly the failure mode this
product exists to avoid, so **the pipeline does not write requirement trees.**

`--programs` produces a **review report** at `data/iu/.raw/program-report.json`: the
headings it found, the verbatim text under each, the course ids in each block, and the
"select two of the following" / "at least 6 cr." phrases, each with the text it came
from. A human turns that into requirement nodes and bumps the verification level. That
is a deliberate speed-for-correctness trade.

## Known gaps in the current snapshot

- No term-specific schedule data. `offerings` is empty; every placement is labelled
  `typical` or `unknown`.
- The GenEd World Languages and Cultures rule is a placeholder. IU satisfies it either
  through language proficiency to the second semester **or** through approved
  culture-studies courses; only the course-count shape is modelled.
- The College of Arts and Sciences CASE structure behind the B.A. is represented as a
  single 18-credit breadth block so B.A. plans are not silently short. It is not the
  real rule and is labelled as such.
- Specialisation and cognate course lists are built from real IU course codes but their
  composition is not confirmed.
- GenEd attributes on courses (`GENED:AH`, `GENED:NM`, …) are not confirmed against the
  live approved-course search, which changes per term.

The parsers in `scripts/ingest/` are covered by unit tests, but those tests run against
**synthetic fixtures** that reproduce the documented markup shape — not captured IU
responses. Expect to adjust selectors on the first real run.
