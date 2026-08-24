import * as cheerio from 'cheerio';
import type { Course, SourceRef, TermSeason } from '../../src/core/types.js';
import { normaliseCourseId, parsePrereq } from '../../src/core/prereq-parse.js';

/**
 * IU bulletin course-description pages render each course as a block that looks
 * like:
 *
 *   CSCI-C 343 DATA STRUCTURES (4 cr.) P: CSCI-C 212 and CSCI-C 241.
 *   Systematic study of data structures...
 *
 * The parser below works on the page's text content rather than a specific CSS
 * layout, which is the part of these pages that has stayed stable across
 * bulletin years.
 */

// A course heading is an id, a title with no sentence punctuation, then credits.
// Requiring the title to be period-free and single-line keeps a prerequisite
// clause such as "P: CSCI-C 200 or C 211." from being read as a new course.
const COURSE_HEAD = String.raw`[A-Z]{2,5}-[A-Z]\s?\d{3}\s+[^(.\n]{2,120}?\s*\(\d+`;
const COURSE_BLOCK = new RegExp(
  String.raw`([A-Z]{2,5}-[A-Z]\s?\d{3})\s+([^(.\n]{2,120}?)\s*\((\d+)(?:\s*-\s*(\d+))?\s*cr\.?\)\s*([\s\S]*?)(?=${COURSE_HEAD}|$)`,
  'g',
);

export interface ParsedCourse {
  id: string;
  subject: string;
  catalogNumber: string;
  number: number;
  title: string;
  credits: number;
  creditsMax?: number;
  description: string;
  prereqText: string;
  coreqText: string;
}

export function htmlToText(html: string): string {
  const $ = cheerio.load(html);
  $('script, style, nav, header, footer').remove();
  return $('body')
    .text()
    .replace(/ /g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

export function parseCourseBlocks(html: string): ParsedCourse[] {
  const text = htmlToText(html);
  const out: ParsedCourse[] = [];
  for (const match of text.matchAll(COURSE_BLOCK)) {
    const id = normaliseCourseId(match[1]);
    const [subject, rest] = id.split('-');
    const body = match[5].trim();
    out.push({
      id,
      subject,
      catalogNumber: rest,
      number: Number(rest.slice(-3)),
      title: titleCase(match[2].trim()),
      credits: Number(match[3]),
      creditsMax: match[4] ? Number(match[4]) : undefined,
      description: stripRequisites(body),
      prereqText: extractRequisite(body, 'P'),
      coreqText: extractRequisite(body, 'C'),
    });
  }
  return out;
}

function titleCase(value: string): string {
  if (value !== value.toUpperCase()) return value;
  return value
    .toLowerCase()
    .replace(/\b([a-z])/g, (m) => m.toUpperCase())
    .replace(/\b(And|Or|Of|The|For|To|In|A|An)\b/g, (m) => m.toLowerCase())
    .replace(/^./, (m) => m.toUpperCase());
}

/** Pull the "P:" (prerequisite) or "C:" (corequisite) clause out of a block. */
export function extractRequisite(body: string, kind: 'P' | 'C'): string {
  const match = new RegExp(`(?:^|[\\s.])${kind}:\\s*([^.]*(?:\\.[^A-Z\\s][^.]*)*\\.)`).exec(body);
  return match ? match[1].trim() : '';
}

function stripRequisites(body: string): string {
  return body
    .replace(/(?:^|[\s.])[PCR]:\s*[^.]*\./g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Convert IU's prose prerequisite text into the DSL in
 * src/core/prereq-parse.ts. Bare catalog numbers ("or C 343") inherit the
 * subject of the previous course mentioned, which is how the bulletin writes
 * them.
 */
export function requisiteTextToDsl(text: string, defaultSubject: string): string {
  if (!text.trim()) return '';

  let lastSubject = defaultSubject;
  let working = text
    .replace(/\s+/g, ' ')
    .replace(/\s*\bwith a (?:minimum )?grade of ([A-F][+-]?)/gi, '{$1}')
    .replace(/\s*\bminimum grade of ([A-F][+-]?)/gi, '{$1}')
    .replace(/\bconcurrent(?:ly)?(?: enrollment)?\b/gi, '~')
    .trim();

  // One left-to-right pass, so a bare catalog number ("or C 343") inherits the
  // subject that actually precedes it rather than the last subject on the line.
  working = working.replace(
    /([A-Z]{2,5})-([A-Z])\s?(\d{3})|(?<![A-Za-z-])([A-Z])\s?(\d{3})(?![\d-])/g,
    (_match, subject: string, letter: string, num: string, bareLetter: string, bareNum: string) => {
      if (subject) {
        lastSubject = subject;
        return `${subject}-${letter} ${num}`;
      }
      return `${lastSubject}-${bareLetter} ${bareNum}`;
    },
  );

  // "A, B and C" is a conjunctive list; "A, B or C" is a disjunctive one. The
  // bulletin does not use parentheses, so the trailing connective decides how
  // the separating commas are read.
  const listSeparator = /\bor\b/i.test(working) && !/\band\b/i.test(working) ? ' | ' : ' & ';
  working = working.replace(/,\s*(?=[A-Z]{2,5}-[A-Z]\s\d{3})/g, listSeparator);

  return working
    .replace(/\bconsent of (?:the )?instructor\b/gi, '@consent of instructor')
    .replace(/\bpermission of (?:the )?department\b/gi, '@permission of department')
    .replace(/\b(?:junior|senior|sophomore|freshman) standing\b/gi, (m) => `standing:${cap(m.split(' ')[0])}`)
    .replace(/\bat least (\d+) credit hours\b/gi, 'cr>=$1')
    .replace(/\s*,?\s*\band\b\s*/gi, ' & ')
    .replace(/\s*,?\s*\bor\b\s*/gi, ' | ')
    .replace(/[.;]/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function cap(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
}

export function toCourse(
  parsed: ParsedCourse,
  source: SourceRef,
  defaults: { typicalTerms: TermSeason[]; topics: string[]; workloadIndex: number },
): Course {
  return {
    id: parsed.id,
    subject: parsed.subject,
    catalogNumber: parsed.catalogNumber,
    number: parsed.number,
    title: parsed.title,
    credits: parsed.credits,
    creditsMax: parsed.creditsMax,
    description: parsed.description,
    prereq: parsePrereq(requisiteTextToDsl(parsed.prereqText, parsed.subject)),
    coreq: parsePrereq(requisiteTextToDsl(parsed.coreqText, parsed.subject)),
    typicalTerms: defaults.typicalTerms,
    attributes: [],
    excludes: [],
    topics: defaults.topics,
    workloadIndex: defaults.workloadIndex,
    source,
  };
}
