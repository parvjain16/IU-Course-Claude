import * as cheerio from 'cheerio';
import { normaliseCourseId } from '../../src/core/prereq-parse.js';

/**
 * Degree requirement pages are prose plus tables, and their structure varies by
 * school and by bulletin year. Rather than guess a requirement tree and risk
 * writing a wrong rule into the dataset, this parser extracts a REVIEW REPORT:
 * the headings, the "select N" phrases and the course lists it found on the
 * page, each with the text it came from.
 *
 * A human (or a follow-up commit) turns that report into requirement nodes.
 * Nothing here silently overwrites the requirement tree — see docs/DATA.md.
 */

export interface RequirementBlock {
  heading: string;
  /** Raw text of the block, kept verbatim for auditing. */
  text: string;
  courses: string[];
  /** "Select two of the following", "at least 6 credit hours", ... */
  quantifiers: { phrase: string; count?: number; credits?: number }[];
}

export interface ProgramReport {
  url: string;
  title: string;
  totalCredits?: number;
  minGpa?: number;
  upperDivisionCredits?: number;
  blocks: RequirementBlock[];
}

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
};

export function parseProgramPage(html: string, url: string): ProgramReport {
  const $ = cheerio.load(html);
  $('script, style, nav, footer').remove();

  const title = ($('h1').first().text() || $('title').first().text() || '').trim();
  const pageText = $('body').text().replace(/\s+/g, ' ');

  const blocks: RequirementBlock[] = [];
  $('h2, h3, h4').each((_, element) => {
    const heading = $(element).text().trim();
    if (!heading) return;
    const parts: string[] = [];
    let node = $(element).next();
    while (node.length > 0 && !/^h[234]$/i.test(node.get(0)?.tagName ?? '')) {
      parts.push(node.text());
      node = node.next();
    }
    const text = parts.join('\n').replace(/[ \t]+/g, ' ').trim();
    if (!text) return;
    blocks.push({
      heading,
      text,
      courses: extractCourseIds(text),
      quantifiers: extractQuantifiers(text),
    });
  });

  return {
    url,
    title,
    totalCredits: firstNumber(pageText, /minimum of (\d{2,3}) credit hours/i),
    minGpa: firstFloat(pageText, /grade point average of (\d(?:\.\d+)?)/i),
    upperDivisionCredits: firstNumber(
      pageText,
      /minimum of (\d{2,3}) credit hours in courses at the 300-?400/i,
    ),
    blocks,
  };
}

export function extractCourseIds(text: string): string[] {
  const ids = new Set<string>();
  for (const match of text.matchAll(/[A-Z]{2,5}-[A-Z]\s?\d{3}/g)) {
    ids.add(normaliseCourseId(match[0]));
  }
  return [...ids].sort();
}

export function extractQuantifiers(text: string): RequirementBlock['quantifiers'] {
  const out: RequirementBlock['quantifiers'] = [];
  const patterns: RegExp[] = [
    /(?:select|choose|complete)\s+(one|two|three|four|five|six|seven|eight|nine|ten|\d+)\s+(?:of|from|course)/gi,
    /at least\s+(\d+)\s*cr\.?/gi,
    /(\d+)\s+credit hours?/gi,
  ];
  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      const raw = match[1].toLowerCase();
      const value = NUMBER_WORDS[raw] ?? Number(raw);
      const isCredits = /cr\.?|credit/i.test(match[0]);
      out.push({
        phrase: match[0].trim(),
        count: isCredits ? undefined : value,
        credits: isCredits ? value : undefined,
      });
    }
  }
  return out;
}

function firstNumber(text: string, pattern: RegExp): number | undefined {
  const match = pattern.exec(text);
  return match ? Number(match[1]) : undefined;
}

function firstFloat(text: string, pattern: RegExp): number | undefined {
  const match = pattern.exec(text);
  return match ? Number.parseFloat(match[1]) : undefined;
}
