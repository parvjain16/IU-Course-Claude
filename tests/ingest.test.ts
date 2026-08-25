import { describe, expect, it } from 'vitest';
import {
  extractRequisite,
  parseCourseBlocks,
  requisiteTextToDsl,
} from '../scripts/ingest/parse-courses.js';
import { courseBrowserUrl, parseSections, parseSubjectIndex } from '../scripts/ingest/parse-schedule.js';
import { extractCourseIds, extractQuantifiers, parseProgramPage } from '../scripts/ingest/parse-programs.js';
import { parsePrereq } from '../src/core/prereq-parse.js';

/**
 * NOTE: these fixtures are SYNTHETIC. They reproduce the documented shape of IU
 * bulletin and Course Browser markup so the parsers can be exercised offline.
 * They are not captured IU responses, and the selectors should be re-checked on
 * the first real run of `npm run data:refresh`.
 */
const bulletinHtml = `
<html><body>
<h2>Computer Science</h2>
<p>CSCI-C 212 INTRODUCTION TO SOFTWARE SYSTEMS (4 cr.) P: CSCI-C 200 or C 211.
Design of computer software systems and introduction to programming in the large.</p>
<p>CSCI-C 343 DATA STRUCTURES (4 cr.) P: CSCI-C 212 and C 241.
Systematic study of data structures and the accompanying algorithms.</p>
<p>CSCI-B 403 INTRODUCTION TO ALGORITHM DESIGN AND ANALYSIS (3 cr.) P: CSCI-C 241, C 343 and MATH-M 212.
Analysis of algorithms.</p>
<p>CSCI-Y 390 UNDERGRADUATE INDEPENDENT STUDY (1-3 cr.) P: consent of instructor.
Independent research.</p>
</body></html>`;

describe('bulletin course parsing', () => {
  const parsed = parseCourseBlocks(bulletinHtml);

  it('finds every course block with credits', () => {
    expect(parsed.map((p) => p.id)).toEqual(['CSCI-C 212', 'CSCI-C 343', 'CSCI-B 403', 'CSCI-Y 390']);
    expect(parsed[0].credits).toBe(4);
    expect(parsed[3].credits).toBe(1);
    expect(parsed[3].creditsMax).toBe(3);
  });

  it('title-cases shouty bulletin titles', () => {
    expect(parsed[1].title).toBe('Data Structures');
  });

  it('separates the prerequisite clause from the description', () => {
    expect(parsed[1].prereqText).toBe('CSCI-C 212 and C 241.');
    expect(parsed[1].description).toContain('Systematic study');
    expect(parsed[1].description).not.toContain('P:');
  });

  it('pulls the requisite marker out of a body', () => {
    expect(extractRequisite('X. P: CSCI-C 212. More text.', 'P')).toBe('CSCI-C 212.');
    expect(extractRequisite('No requisites here.', 'P')).toBe('');
  });
});

describe('prose prerequisites to DSL', () => {
  it('expands bare catalog numbers using the surrounding subject', () => {
    expect(requisiteTextToDsl('CSCI-C 212 and C 241.', 'CSCI')).toBe('CSCI-C 212 & CSCI-C 241');
  });

  it('handles alternatives', () => {
    const dsl = requisiteTextToDsl('CSCI-C 200 or C 211.', 'CSCI');
    expect(dsl).toBe('CSCI-C 200 | CSCI-C 211');
    expect(parsePrereq(dsl)).toEqual({
      op: 'or',
      of: [
        { op: 'course', course: 'CSCI-C 200' },
        { op: 'course', course: 'CSCI-C 211' },
      ],
    });
  });

  it('keeps a cross-subject prerequisite intact', () => {
    expect(requisiteTextToDsl('CSCI-C 241, C 343 and MATH-M 212.', 'CSCI')).toBe(
      'CSCI-C 241 & CSCI-C 343 & MATH-M 212',
    );
  });

  it('turns consent and standing into non-blocking or structured nodes', () => {
    expect(parsePrereq(requisiteTextToDsl('consent of instructor.', 'CSCI'))).toEqual({
      op: 'advisory',
      note: 'consent of instructor',
    });
    expect(parsePrereq(requisiteTextToDsl('junior standing.', 'INFO'))).toEqual({
      op: 'standing',
      min: 'Junior',
    });
  });

  it('captures minimum grades', () => {
    expect(requisiteTextToDsl('CSCI-C 212 with a minimum grade of C-.', 'CSCI')).toBe('CSCI-C 212{C-}');
  });

  it('returns nothing for empty text', () => {
    expect(requisiteTextToDsl('', 'CSCI')).toBe('');
  });
});

describe('course browser', () => {
  it('builds the documented per-course URL', () => {
    expect(courseBrowserUrl('CSCI-C 343', { year: 2021, season: 'Spring' })).toBe(
      'https://utilities.registrar.indiana.edu/course-browser/prl/soc4212/CSCI/CSCI-C343.shtml',
    );
  });

  it('reads course ids off a subject index', () => {
    const html = `<ul>
      <li><a href="CSCI-C343.shtml">C 343</a></li>
      <li><a href="CSCI-B403.shtml">B 403</a></li>
      <li><a href="/other/page.html">Other</a></li>
    </ul>`;
    expect(parseSubjectIndex(html)).toEqual(['CSCI-B 403', 'CSCI-C 343']);
  });

  it('counts sections by class number', () => {
    const html = `<table>
      <tr><td>12345</td><td>LEC</td></tr>
      <tr><td>12346</td><td>LAB</td></tr>
      <tr><td>Notes</td><td>none</td></tr>
    </table>`;
    expect(parseSections(html).sections).toBe(2);
  });
});

describe('program review report', () => {
  const html = `<html><body>
    <h1>B.S. in Computer Science</h1>
    <p>Students must successfully complete a minimum of 120 credit hours. Students must have a
    minimum cumulative grade point average of 2.0 (C). Students must complete a minimum of 30
    credit hours in courses at the 300-400 (junior-senior) level.</p>
    <h3>Computer Science Core</h3>
    <ul><li>CSCI-C 212</li><li>CSCI-C 241</li><li>CSCI-C 343</li></ul>
    <h3>Mathematics</h3>
    <p>Select two of the following: MATH-M 212, MATH-M 301.</p>
  </body></html>`;

  const report = parseProgramPage(html, 'https://bulletins.iu.edu/test');

  it('extracts degree-level numbers', () => {
    expect(report.totalCredits).toBe(120);
    expect(report.minGpa).toBe(2.0);
    expect(report.upperDivisionCredits).toBe(30);
  });

  it('groups requirement blocks under their headings with the courses they list', () => {
    const core = report.blocks.find((b) => b.heading === 'Computer Science Core');
    expect(core?.courses).toEqual(['CSCI-C 212', 'CSCI-C 241', 'CSCI-C 343']);
  });

  it('records select-N phrasing for human review rather than guessing', () => {
    const math = report.blocks.find((b) => b.heading === 'Mathematics');
    expect(math?.quantifiers.some((q) => q.count === 2)).toBe(true);
  });

  it('finds course ids and quantifiers in free text', () => {
    expect(extractCourseIds('take CSCI-C 343 and MATH-M 212')).toEqual(['CSCI-C 343', 'MATH-M 212']);
    expect(extractQuantifiers('at least 6 cr.').some((q) => q.credits === 6)).toBe(true);
  });
});
