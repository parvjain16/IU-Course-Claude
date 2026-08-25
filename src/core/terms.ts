import type { TermRef, TermSeason, SummerPolicy } from './types.js';

export const SEASON_ORDER: Record<TermSeason, number> = { Spring: 0, Summer: 1, Fall: 2 };

/**
 * IU PeopleSoft term code (strm).
 *
 * Verified against public IU Course Browser URLs: `soc4208` is Fall 2020 and
 * `soc4212` is Spring 2021, giving strm = 4000 + (year - 2000) * 10 + season,
 * where Spring = 2, Summer = 5, Fall = 8.
 * https://utilities.registrar.indiana.edu/course-browser/
 */
export function toStrm(term: TermRef): number {
  const seasonDigit = term.season === 'Spring' ? 2 : term.season === 'Summer' ? 5 : 8;
  return 4000 + (term.year - 2000) * 10 + seasonDigit;
}

export function fromStrm(strm: number): TermRef {
  const seasonDigit = strm % 10;
  const year = 2000 + Math.floor((strm - 4000) / 10);
  const season: TermSeason = seasonDigit === 2 ? 'Spring' : seasonDigit === 5 ? 'Summer' : 'Fall';
  return { year, season };
}

/** Monotonic ordinal so terms can be compared and subtracted. */
export function termOrdinal(term: TermRef): number {
  return term.year * 3 + SEASON_ORDER[term.season];
}

export function compareTerms(a: TermRef, b: TermRef): number {
  return termOrdinal(a) - termOrdinal(b);
}

export function termsEqual(a: TermRef, b: TermRef): boolean {
  return a.year === b.year && a.season === b.season;
}

export function nextTerm(term: TermRef): TermRef {
  if (term.season === 'Spring') return { year: term.year, season: 'Summer' };
  if (term.season === 'Summer') return { year: term.year, season: 'Fall' };
  return { year: term.year + 1, season: 'Spring' };
}

export function termLabel(term: TermRef): string {
  return `${term.season} ${term.year}`;
}

export function parseTerm(value: string): TermRef | null {
  const match = /^(Fall|Spring|Summer)\s+(\d{4})$/i.exec(value.trim());
  if (!match) return null;
  const season = (match[1][0].toUpperCase() + match[1].slice(1).toLowerCase()) as TermSeason;
  return { season, year: Number(match[2]) };
}

/**
 * Every term from `start` through `end` inclusive, filtered by summer policy.
 * `if-needed` keeps summers in the sequence but the planner only fills them
 * once fall/spring capacity is exhausted.
 */
export function termSequence(start: TermRef, end: TermRef, summerPolicy: SummerPolicy): TermRef[] {
  const out: TermRef[] = [];
  let cursor = { ...start };
  let guard = 0;
  while (compareTerms(cursor, end) <= 0 && guard < 60) {
    if (cursor.season !== 'Summer' || summerPolicy !== 'never') out.push({ ...cursor });
    cursor = nextTerm(cursor);
    guard += 1;
  }
  return out;
}

/** Terms remaining, counting only fall/spring, useful for pacing messages. */
export function countPrimaryTerms(terms: TermRef[]): number {
  return terms.filter((t) => t.season !== 'Summer').length;
}
