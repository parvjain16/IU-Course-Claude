/**
 * CourseFinder data refresh.
 *
 *   npm run data:refresh -- --courses            re-parse bulletin course pages
 *   npm run data:refresh -- --schedule           pull term offerings from Course Browser
 *   npm run data:refresh -- --programs           write a requirement REVIEW REPORT
 *   npm run data:refresh -- --all
 *   npm run data:refresh -- --terms 2026F,2027S  which terms to pull schedules for
 *   npm run data:refresh -- --no-cache           ignore data/iu/.raw
 *
 * Requires outbound access to bulletins.iu.edu and
 * utilities.registrar.indiana.edu. Every page fetched is cached under
 * data/iu/.raw so a parse can be re-run and audited offline.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchPage, NotFound, RAW_DIR, throttle } from './http.js';
import { parseCourseBlocks, requisiteTextToDsl } from './parse-courses.js';
import { courseBrowserUrl, parseSections, subjectIndexUrl, toOffering } from './parse-schedule.js';
import { parseProgramPage, type ProgramReport } from './parse-programs.js';
import { parsePrereq } from '../../src/core/prereq-parse.js';
import { loadDataset } from '../../src/core/dataset.js';
import { parseTerm, termLabel } from '../../src/core/terms.js';
import type { Dataset, OfferingRecord, TermRef } from '../../src/core/types.js';

const here = dirname(fileURLToPath(import.meta.url));
const DATA_PATH = resolve(here, '../../data/iu/dataset.json');
const CATALOG_YEAR = process.env.COURSEFINDER_CATALOG_YEAR ?? '2025-2026';

const COURSE_PAGES: { subject: string; url: string }[] = [
  {
    subject: 'CSCI',
    url: `https://bulletins.iu.edu/iub/sice/${CATALOG_YEAR}/undergraduate/courses/computer-science.shtml`,
  },
  {
    subject: 'INFO',
    url: `https://bulletins.iu.edu/iub/sice/${CATALOG_YEAR}/undergraduate/courses/informatics.shtml`,
  },
  {
    subject: 'DSCI',
    url: `https://bulletins.iu.edu/iub/sice/${CATALOG_YEAR}/undergraduate/courses/data-science.shtml`,
  },
  {
    subject: 'ENGR',
    url: `https://bulletins.iu.edu/iub/sice/${CATALOG_YEAR}/undergraduate/courses/intelligent-systems-engineering.shtml`,
  },
];

const PROGRAM_PAGES: string[] = [
  `https://bulletins.iu.edu/iub/sice/${CATALOG_YEAR}/undergraduate/degree-programs/bs-computer-science/index.shtml`,
  `https://bulletins.iu.edu/iub/sice/${CATALOG_YEAR}/undergraduate/degree-programs/bs-computer-science/basic-degree-req.shtml`,
  `https://bulletins.iu.edu/iub/sice/${CATALOG_YEAR}/undergraduate/degree-programs/bs-computer-science/luddy-degree-major-req.shtml`,
  `https://bulletins.iu.edu/iub/sice/${CATALOG_YEAR}/undergraduate/degree-programs/bs-computer-science/specializations.shtml`,
  `https://bulletins.iu.edu/iub/sice/${CATALOG_YEAR}/undergraduate/degree-programs/bs-informatics/basic-degree-req.shtml`,
  `https://bulletins.iu.edu/iub/sice/${CATALOG_YEAR}/undergraduate/degree-programs/bs-informatics/cognates.shtml`,
  `https://bulletins.iu.edu/iub/sice/${CATALOG_YEAR}/undergraduate/degree-programs/bs-data-science/basic-deg-req.shtml`,
  'https://gened.indiana.edu/requirements/index.html',
];

interface Args {
  courses: boolean;
  schedule: boolean;
  programs: boolean;
  cache: boolean;
  terms: TermRef[];
}

function parseArgs(argv: string[]): Args {
  const has = (flag: string) => argv.includes(flag);
  const all = has('--all') || argv.length === 0;
  const termArg = argv[argv.indexOf('--terms') + 1];
  const terms =
    argv.includes('--terms') && termArg
      ? termArg
          .split(',')
          .map((token) => decodeTerm(token.trim()))
          .filter((t): t is TermRef => Boolean(t))
      : defaultTerms();
  return {
    courses: all || has('--courses'),
    schedule: all || has('--schedule'),
    programs: all || has('--programs'),
    cache: !has('--no-cache'),
    terms,
  };
}

/** "2026F" / "Fall 2026" → TermRef */
function decodeTerm(token: string): TermRef | null {
  const compact = /^(\d{4})([FSU])$/i.exec(token);
  if (compact) {
    const season = compact[2].toUpperCase();
    return {
      year: Number(compact[1]),
      season: season === 'F' ? 'Fall' : season === 'S' ? 'Spring' : 'Summer',
    };
  }
  return parseTerm(token);
}

function defaultTerms(): TermRef[] {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const start: TermRef =
    month >= 8 ? { year, season: 'Fall' } : month >= 5 ? { year, season: 'Summer' } : { year, season: 'Spring' };
  const out: TermRef[] = [start];
  let cursor = start;
  for (let i = 0; i < 3; i += 1) {
    cursor =
      cursor.season === 'Spring'
        ? { year: cursor.year, season: 'Summer' }
        : cursor.season === 'Summer'
          ? { year: cursor.year, season: 'Fall' }
          : { year: cursor.year + 1, season: 'Spring' };
    out.push(cursor);
  }
  return out;
}

async function refreshCourses(dataset: Dataset, cache: boolean): Promise<number> {
  let updated = 0;
  for (const page of COURSE_PAGES) {
    let html: string;
    try {
      html = await fetchPage(page.url, { cache });
    } catch (error) {
      console.warn(`  ! ${page.subject}: ${String(error)}`);
      continue;
    }
    const parsed = parseCourseBlocks(html);
    console.log(`  ${page.subject}: parsed ${parsed.length} course blocks from ${page.url}`);

    for (const entry of parsed) {
      const existing = dataset.courses.find((c) => c.id === entry.id);
      const source = {
        url: page.url,
        label: `IU Bulletin — ${page.subject} course descriptions`,
        retrievedAt: new Date().toISOString().slice(0, 10),
        catalogYear: CATALOG_YEAR,
        verification: 'source-quoted' as const,
        quote: `${entry.id} ${entry.title} (${entry.credits} cr.)${entry.prereqText ? ` P: ${entry.prereqText}` : ''}`,
      };
      const prereq = parsePrereq(requisiteTextToDsl(entry.prereqText, entry.subject));
      const coreq = parsePrereq(requisiteTextToDsl(entry.coreqText, entry.subject));

      if (existing) {
        // Curated fields (topics, workload, typical terms, GenEd attributes and
        // credit-overlap groups) are kept; everything factual comes from IU.
        existing.title = entry.title;
        existing.credits = entry.credits;
        existing.creditsMax = entry.creditsMax;
        existing.description = entry.description;
        existing.prereq = prereq;
        existing.coreq = coreq;
        existing.source = source;
      } else {
        dataset.courses.push({
          id: entry.id,
          subject: entry.subject,
          catalogNumber: entry.catalogNumber,
          number: entry.number,
          title: entry.title,
          credits: entry.credits,
          creditsMax: entry.creditsMax,
          description: entry.description,
          prereq,
          coreq,
          typicalTerms: [],
          attributes: [],
          excludes: [],
          topics: [],
          workloadIndex: 3,
          source,
        });
      }
      updated += 1;
    }
    await throttle();
  }
  dataset.courses.sort((a, b) => a.id.localeCompare(b.id));
  return updated;
}

async function refreshSchedule(dataset: Dataset, terms: TermRef[], cache: boolean): Promise<OfferingRecord[]> {
  const retrievedAt = new Date().toISOString().slice(0, 10);
  const offerings: OfferingRecord[] = [];
  const subjects = [...new Set(dataset.courses.map((c) => c.subject))].sort();

  for (const term of terms) {
    console.log(`  ${termLabel(term)}`);
    for (const subject of subjects) {
      // The subject index tells us which courses run at all, which avoids one
      // request per course in the catalogue.
      let indexed: Set<string> | null = null;
      try {
        const html = await fetchPage(subjectIndexUrl(subject, term), { cache });
        const { parseSubjectIndex } = await import('./parse-schedule.js');
        indexed = new Set(parseSubjectIndex(html));
      } catch {
        indexed = null;
      }

      for (const course of dataset.courses.filter((c) => c.subject === subject)) {
        if (indexed && !indexed.has(course.id)) {
          offerings.push(toOffering(course.id, term, false, 0, retrievedAt));
          continue;
        }
        try {
          const html = await fetchPage(courseBrowserUrl(course.id, term), { cache });
          const { sections } = parseSections(html);
          offerings.push(toOffering(course.id, term, sections > 0, sections, retrievedAt));
        } catch (error) {
          if (error instanceof NotFound) {
            offerings.push(toOffering(course.id, term, false, 0, retrievedAt));
          }
        }
        await throttle(150);
      }
    }
  }
  return offerings;
}

async function reviewPrograms(cache: boolean): Promise<ProgramReport[]> {
  const reports: ProgramReport[] = [];
  for (const url of PROGRAM_PAGES) {
    try {
      const html = await fetchPage(url, { cache });
      const report = parseProgramPage(html, url);
      reports.push(report);
      console.log(`  ${url} → ${report.blocks.length} requirement block(s)`);
    } catch (error) {
      console.warn(`  ! ${url}: ${String(error)}`);
    }
    await throttle();
  }
  return reports;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const raw = JSON.parse(readFileSync(DATA_PATH, 'utf8'));
  const { dataset } = loadDataset(raw);

  console.log(`CourseFinder data refresh — catalog year ${CATALOG_YEAR}`);

  if (args.courses) {
    console.log('\nCourses');
    const count = await refreshCourses(dataset, args.cache);
    console.log(`  ${count} course record(s) refreshed from the bulletin`);
  }

  if (args.schedule) {
    console.log(`\nSchedule of Classes (${args.terms.map(termLabel).join(', ')})`);
    const offerings = await refreshSchedule(dataset, args.terms, args.cache);
    dataset.offerings = offerings;
    dataset.meta.scheduleTerms = args.terms;
    console.log(`  ${offerings.length} offering record(s); ${offerings.filter((o) => o.offered).length} offered`);
  }

  if (args.programs) {
    console.log('\nDegree requirement review report');
    const reports = await reviewPrograms(args.cache);
    mkdirSync(RAW_DIR, { recursive: true });
    const path = resolve(RAW_DIR, 'program-report.json');
    writeFileSync(path, `${JSON.stringify(reports, null, 2)}\n`);
    console.log(`  wrote ${path}`);
    console.log('  Requirement trees are NOT overwritten automatically — see docs/DATA.md.');
  }

  dataset.meta.generatedAt = new Date().toISOString().slice(0, 10);
  dataset.meta.catalogYear = CATALOG_YEAR;

  const { dataset: validated, issues } = loadDataset(dataset);
  const errors = issues.filter((i) => i.level === 'error');
  for (const issue of issues) console.log(`  [${issue.level}] ${issue.message}`);
  if (errors.length > 0) {
    console.error(`\nRefusing to write: ${errors.length} referential error(s).`);
    process.exit(1);
  }

  writeFileSync(DATA_PATH, `${JSON.stringify(validated, null, 2)}\n`);
  console.log(`\nWrote ${DATA_PATH}`);
  console.log(`  verification: ${JSON.stringify(validated.meta.verificationSummary)}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
