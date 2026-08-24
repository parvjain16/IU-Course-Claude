import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COURSES } from './courses.js';
import { PROGRAMS } from './programs.js';
import { MINORS } from './minors.js';
import { GENED } from './gened.js';
import { CATALOG_YEAR, RETRIEVED } from './sources.js';
import { loadDataset } from '../../src/core/dataset.js';
import type { Dataset } from '../../src/core/types.js';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(here, '../../data/iu');

const dataset: Dataset = {
  meta: {
    campus: 'Indiana University Bloomington',
    generatedAt: RETRIEVED,
    catalogYear: CATALOG_YEAR,
    scheduleTerms: [],
    ingestPipeline: 'scripts/ingest — run `npm run data:refresh` to replace this seed with parsed IU data',
    notes: [
      'SEED SNAPSHOT. Course codes, titles and the requirement structure were compiled from public IU pages, but the bulletin pages themselves were not parsed by the ingest pipeline in this build.',
      'Every record carries a `source` with a `verification` level. Anything marked `needs-verification` is a structural placeholder and must be confirmed against the cited IU page before a student registers.',
      'No term-specific schedule data is included. `offerings` is intentionally empty, so the planner falls back to each course\'s typical offering pattern and labels those placements accordingly.',
      'Run `npm run data:refresh` from a machine with access to bulletins.iu.edu and utilities.registrar.indiana.edu to replace this file with parsed, source-quoted data.',
    ],
  },
  courses: COURSES,
  programs: PROGRAMS,
  minors: MINORS,
  genEd: GENED,
  offerings: [],
};

const { dataset: validated, issues } = loadDataset(dataset);

mkdirSync(outDir, { recursive: true });
writeFileSync(resolve(outDir, 'dataset.json'), `${JSON.stringify(validated, null, 2)}\n`);

const errors = issues.filter((i) => i.level === 'error');
const warnings = issues.filter((i) => i.level === 'warning');

console.log(`Wrote ${resolve(outDir, 'dataset.json')}`);
console.log(`  courses:   ${validated.courses.length}`);
console.log(`  programs:  ${validated.programs.length}`);
console.log(`  minors:    ${validated.minors.length}`);
console.log(`  gen ed:    ${validated.genEd.length}`);
console.log(`  verification: ${JSON.stringify(validated.meta.verificationSummary)}`);
if (warnings.length) {
  console.log(`\n${warnings.length} warning(s):`);
  warnings.forEach((w) => console.log(`  - ${w.message}`));
}
if (errors.length) {
  console.error(`\n${errors.length} error(s):`);
  errors.forEach((e) => console.error(`  - ${e.message}`));
  process.exit(1);
}
