import { describe, expect, it } from 'vitest';
import { parsePrereq, normaliseCourseId } from '../src/core/prereq-parse.js';
import {
  evaluatePrereq,
  requiredPrereqCourseIds,
  describePrereq,
  standingForCredits,
  meetsMinGrade,
  type PrereqContext,
} from '../src/core/prereq.js';

const ctx = (completed: string[], extra: Partial<PrereqContext> = {}): PrereqContext => ({
  completed: new Set(completed),
  concurrent: new Set(),
  credits: 60,
  standing: 'Junior',
  courseIndex: new Map(),
  grades: new Map(),
  ...extra,
});

describe('prerequisite DSL', () => {
  it('parses a conjunction', () => {
    expect(parsePrereq('CSCI-C 212 & CSCI-C 241')).toEqual({
      op: 'and',
      of: [
        { op: 'course', course: 'CSCI-C 212' },
        { op: 'course', course: 'CSCI-C 241' },
      ],
    });
  });

  it('respects parentheses and precedence', () => {
    const node = parsePrereq('(CSCI-A 310 | CSCI-C 343) & MATH-M 212');
    expect(node.op).toBe('and');
    expect((node as any).of[0].op).toBe('or');
  });

  it('parses grade minimums, concurrency, credits and standing', () => {
    expect(parsePrereq('CSCI-C 212{C-}')).toEqual({
      op: 'course',
      course: 'CSCI-C 212',
      minGrade: 'C-',
    });
    expect(parsePrereq('CSCI-C 241~')).toEqual({
      op: 'course',
      course: 'CSCI-C 241',
      concurrent: true,
    });
    expect(parsePrereq('cr>=26')).toEqual({ op: 'credits', min: 26 });
    expect(parsePrereq('standing:Junior')).toEqual({ op: 'standing', min: 'Junior' });
  });

  it('keeps unrecognised text as an advisory instead of dropping it', () => {
    expect(parsePrereq('@consent of instructor')).toEqual({
      op: 'advisory',
      note: 'consent of instructor',
    });
  });

  it('normalises course ids written without a space', () => {
    expect(normaliseCourseId('CSCI-C343')).toBe('CSCI-C 343');
  });

  it('round-trips through a description', () => {
    expect(describePrereq(parsePrereq('CSCI-C 212 & (MATH-M 211 | MATH-M 212)'))).toBe(
      'CSCI-C 212 and (MATH-M 211 or MATH-M 212)',
    );
  });
});

describe('prerequisite evaluation', () => {
  it('blocks when a required course is missing', () => {
    const result = evaluatePrereq(parsePrereq('CSCI-C 212 & CSCI-C 241'), ctx(['CSCI-C 212']));
    expect(result.satisfied).toBe(false);
    expect(result.missing).toContain('CSCI-C 241');
  });

  it('accepts either branch of an or', () => {
    expect(evaluatePrereq(parsePrereq('CSCI-C 200 | CSCI-C 211'), ctx(['CSCI-C 211'])).satisfied).toBe(true);
  });

  it('honours concurrent enrolment only when the course is in the same term', () => {
    const node = parsePrereq('CSCI-C 241~');
    expect(evaluatePrereq(node, ctx([])).satisfied).toBe(false);
    expect(
      evaluatePrereq(node, ctx([], { concurrent: new Set(['CSCI-C 241']) })).satisfied,
    ).toBe(true);
  });

  it('enforces minimum grades when a grade is on file', () => {
    const node = parsePrereq('CSCI-C 212{C-}');
    const withD = ctx(['CSCI-C 212'], { grades: new Map([['CSCI-C 212', 'D']]) });
    const withB = ctx(['CSCI-C 212'], { grades: new Map([['CSCI-C 212', 'B']]) });
    expect(evaluatePrereq(node, withD).satisfied).toBe(false);
    expect(evaluatePrereq(node, withB).satisfied).toBe(true);
  });

  it('never blocks on an advisory, but reports it', () => {
    const result = evaluatePrereq(parsePrereq('@consent of instructor'), ctx([]));
    expect(result.satisfied).toBe(true);
    expect(result.advisories).toEqual(['consent of instructor']);
  });

  it('treats only the intersection of an or as genuinely required', () => {
    expect(requiredPrereqCourseIds(parsePrereq('CSCI-C 200 | CSCI-C 211'))).toEqual([]);
    expect(requiredPrereqCourseIds(parsePrereq('CSCI-C 212 & CSCI-C 241')).sort()).toEqual([
      'CSCI-C 212',
      'CSCI-C 241',
    ]);
  });

  it('derives class standing from credit hours', () => {
    expect(standingForCredits(10)).toBe('Freshman');
    expect(standingForCredits(30)).toBe('Sophomore');
    expect(standingForCredits(60)).toBe('Junior');
    expect(standingForCredits(90)).toBe('Senior');
  });

  it('passes a missing grade rather than failing the student', () => {
    expect(meetsMinGrade(undefined, 'C-')).toBe(true);
    expect(meetsMinGrade('D', 'C-')).toBe(false);
  });
});
