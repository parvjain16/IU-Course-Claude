import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDataset } from '../../src/core/dataset.js';

const here = dirname(fileURLToPath(import.meta.url));
const path = resolve(here, '../../data/iu/dataset.json');
const { dataset, issues } = loadDataset(JSON.parse(readFileSync(path, 'utf8')));

console.log(`${path}`);
console.log(`  courses ${dataset.courses.length} · programs ${dataset.programs.length} · minors ${dataset.minors.length} · offerings ${dataset.offerings.length}`);
console.log(`  verification ${JSON.stringify(dataset.meta.verificationSummary)}`);

for (const issue of issues) console.log(`  [${issue.level}] ${issue.message}`);

const errors = issues.filter((i) => i.level === 'error');
if (errors.length > 0) {
  console.error(`\n${errors.length} error(s).`);
  process.exit(1);
}
console.log('\nDataset is internally consistent.');
