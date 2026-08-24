import * as cheerio from 'cheerio';
import type { OfferingRecord, SourceRef, TermRef } from '../../src/core/types.js';
import { toStrm } from '../../src/core/terms.js';

/**
 * IU Office of the Registrar Course Browser.
 *
 * Public per-course pages are addressed as
 *   https://utilities.registrar.indiana.edu/course-browser/prl/soc{strm}/{SUBJ}/{SUBJ}-{CATALOG}.shtml
 * e.g. .../prl/soc4212/CSCI/CSCI-C343.shtml for CSCI-C 343 in Spring 2021.
 *
 * A page that exists means the course has at least one section that term; the
 * number of class rows is used as the section count.
 */
export function courseBrowserUrl(courseId: string, term: TermRef): string {
  const [subject, rest] = courseId.split('-');
  const compact = rest.replace(/\s+/g, '');
  return `https://utilities.registrar.indiana.edu/course-browser/prl/soc${toStrm(term)}/${subject}/${subject}-${compact}.shtml`;
}

export function subjectIndexUrl(subject: string, term: TermRef): string {
  return `https://utilities.registrar.indiana.edu/course-browser/prl/soc${toStrm(term)}/${subject}/`;
}

/** Course ids linked from a subject index page for one term. */
export function parseSubjectIndex(html: string): string[] {
  const $ = cheerio.load(html);
  const ids = new Set<string>();
  $('a[href]').each((_, element) => {
    const href = $(element).attr('href') ?? '';
    const match = /([A-Z]{2,5})-([A-Z])(\d{3})\.shtml/.exec(href);
    if (match) ids.add(`${match[1]}-${match[2]} ${match[3]}`);
  });
  return [...ids].sort();
}

export interface ParsedSections {
  sections: number;
  /** Class numbers, useful for spotting cancelled or reserved sections. */
  classNumbers: string[];
}

export function parseSections(html: string): ParsedSections {
  const $ = cheerio.load(html);
  const classNumbers = new Set<string>();

  // Course Browser renders one row per section, with a 5-digit class number.
  $('tr, .class-row, li').each((_, element) => {
    const text = $(element).text();
    // Cell text often runs together ("12345LEC"), so word boundaries are wrong here.
    const match = /(?<!\d)(\d{5})(?!\d)/.exec(text);
    if (match) classNumbers.add(match[1]);
  });

  return { sections: classNumbers.size, classNumbers: [...classNumbers].sort() };
}

export function toOffering(
  courseId: string,
  term: TermRef,
  offered: boolean,
  sections: number | undefined,
  retrievedAt: string,
): OfferingRecord {
  const source: SourceRef = {
    url: courseBrowserUrl(courseId, term),
    label: `IU Course Browser — ${courseId}, ${term.season} ${term.year}`,
    retrievedAt,
    verification: 'source-quoted',
  };
  return { courseId, term, strm: toStrm(term), offered, sections, source };
}
