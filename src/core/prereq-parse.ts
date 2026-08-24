import type { PrereqNode } from './types.js';

/**
 * A small grammar for prerequisite expressions.
 *
 *   CSCI-C 212 & CSCI-C 241
 *   (CSCI-A 310 | CSCI-C 343) & MATH-M 212
 *   CSCI-C 212{C-}            course with a minimum grade
 *   CSCI-C 241~               may be taken concurrently
 *   cr>=26                    credit-hour threshold
 *   standing:Junior           class standing
 *   @consent of instructor    advisory note, never blocks planning
 *
 * The ingest pipeline uses the same parser on prerequisite text pulled from the
 * IU bulletin, so the seed data and freshly-scraped data are shaped identically.
 */
export function parsePrereq(input: string): PrereqNode {
  const text = input.trim();
  if (!text) return { op: 'none' };
  const tokens = tokenize(text);
  if (tokens.length === 0) return { op: 'none' };
  const parser = new Parser(tokens);
  const node = parser.parseOr();
  return node;
}

type Token =
  | { t: '(' }
  | { t: ')' }
  | { t: '&' }
  | { t: '|' }
  | { t: 'course'; id: string; minGrade?: string; concurrent?: boolean }
  | { t: 'credits'; min: number }
  | { t: 'standing'; min: 'Freshman' | 'Sophomore' | 'Junior' | 'Senior' }
  | { t: 'advisory'; note: string };

const COURSE_RE = /^([A-Z]{2,5}-[A-Z]\s?\d{3})(\{([A-F][+-]?)\})?(~)?/;

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < input.length) {
    const rest = input.slice(i);
    const ch = rest[0];
    if (/\s/.test(ch)) { i += 1; continue; }
    if (ch === '(') { tokens.push({ t: '(' }); i += 1; continue; }
    if (ch === ')') { tokens.push({ t: ')' }); i += 1; continue; }
    if (ch === '&') { tokens.push({ t: '&' }); i += 1; continue; }
    if (ch === '|') { tokens.push({ t: '|' }); i += 1; continue; }
    if (ch === '@') {
      const end = rest.indexOf(';');
      const note = (end === -1 ? rest.slice(1) : rest.slice(1, end)).trim();
      tokens.push({ t: 'advisory', note });
      i += end === -1 ? rest.length : end + 1;
      continue;
    }
    const creditMatch = /^cr>=(\d+)/.exec(rest);
    if (creditMatch) {
      tokens.push({ t: 'credits', min: Number(creditMatch[1]) });
      i += creditMatch[0].length;
      continue;
    }
    const standingMatch = /^standing:(Freshman|Sophomore|Junior|Senior)/.exec(rest);
    if (standingMatch) {
      tokens.push({ t: 'standing', min: standingMatch[1] as 'Junior' });
      i += standingMatch[0].length;
      continue;
    }
    const courseMatch = COURSE_RE.exec(rest);
    if (courseMatch) {
      const id = normaliseCourseId(courseMatch[1]);
      tokens.push({
        t: 'course',
        id,
        minGrade: courseMatch[3],
        concurrent: Boolean(courseMatch[4]),
      });
      i += courseMatch[0].length;
      continue;
    }
    // Unrecognised text is treated as an advisory note rather than silently dropped.
    const chunk = /^[^&|()]+/.exec(rest)?.[0] ?? rest;
    tokens.push({ t: 'advisory', note: chunk.trim() });
    i += chunk.length;
  }
  return tokens;
}

export function normaliseCourseId(raw: string): string {
  const match = /^([A-Z]{2,5})-([A-Z])\s?(\d{3})$/.exec(raw.trim());
  if (!match) return raw.trim();
  return `${match[1]}-${match[2]} ${match[3]}`;
}

class Parser {
  private pos = 0;
  constructor(private readonly tokens: Token[]) {}

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  parseOr(): PrereqNode {
    const parts = [this.parseAnd()];
    while (this.peek()?.t === '|') {
      this.pos += 1;
      parts.push(this.parseAnd());
    }
    return parts.length === 1 ? parts[0] : { op: 'or', of: parts };
  }

  private parseAnd(): PrereqNode {
    const parts = [this.parseAtom()];
    while (this.peek()?.t === '&') {
      this.pos += 1;
      parts.push(this.parseAtom());
    }
    return parts.length === 1 ? parts[0] : { op: 'and', of: parts };
  }

  private parseAtom(): PrereqNode {
    const token = this.peek();
    if (!token) return { op: 'none' };
    this.pos += 1;
    switch (token.t) {
      case '(': {
        const inner = this.parseOr();
        if (this.peek()?.t === ')') this.pos += 1;
        return inner;
      }
      case 'course':
        return {
          op: 'course',
          course: token.id,
          ...(token.minGrade ? { minGrade: token.minGrade } : {}),
          ...(token.concurrent ? { concurrent: true } : {}),
        };
      case 'credits':
        return { op: 'credits', min: token.min };
      case 'standing':
        return { op: 'standing', min: token.min };
      case 'advisory':
        return { op: 'advisory', note: token.note };
      default:
        return { op: 'none' };
    }
  }
}
