import { describe, expect, it } from 'vitest';
import {
  compareTerms,
  fromStrm,
  nextTerm,
  parseTerm,
  termLabel,
  termSequence,
  toStrm,
} from '../src/core/terms.js';

describe('IU term codes', () => {
  it('matches the codes used in public IU Course Browser URLs', () => {
    // soc4208 = Fall 2020 and soc4212 = Spring 2021 on utilities.registrar.indiana.edu
    expect(toStrm({ year: 2020, season: 'Fall' })).toBe(4208);
    expect(toStrm({ year: 2021, season: 'Spring' })).toBe(4212);
    expect(toStrm({ year: 2026, season: 'Fall' })).toBe(4268);
    expect(toStrm({ year: 2026, season: 'Summer' })).toBe(4265);
  });

  it('round-trips', () => {
    for (const term of [
      { year: 2026, season: 'Fall' as const },
      { year: 2027, season: 'Spring' as const },
      { year: 2027, season: 'Summer' as const },
    ]) {
      expect(fromStrm(toStrm(term))).toEqual(term);
    }
  });
});

describe('term sequencing', () => {
  it('advances spring → summer → fall → spring', () => {
    expect(nextTerm({ year: 2026, season: 'Spring' })).toEqual({ year: 2026, season: 'Summer' });
    expect(nextTerm({ year: 2026, season: 'Summer' })).toEqual({ year: 2026, season: 'Fall' });
    expect(nextTerm({ year: 2026, season: 'Fall' })).toEqual({ year: 2027, season: 'Spring' });
  });

  it('omits summers when the student rules them out', () => {
    const withSummer = termSequence({ year: 2026, season: 'Fall' }, { year: 2027, season: 'Fall' }, 'if-needed');
    const without = termSequence({ year: 2026, season: 'Fall' }, { year: 2027, season: 'Fall' }, 'never');
    expect(withSummer.map(termLabel)).toEqual(['Fall 2026', 'Spring 2027', 'Summer 2027', 'Fall 2027']);
    expect(without.map(termLabel)).toEqual(['Fall 2026', 'Spring 2027', 'Fall 2027']);
  });

  it('orders terms chronologically', () => {
    expect(compareTerms({ year: 2026, season: 'Fall' }, { year: 2027, season: 'Spring' })).toBeLessThan(0);
    expect(compareTerms({ year: 2027, season: 'Summer' }, { year: 2027, season: 'Spring' })).toBeGreaterThan(0);
  });

  it('parses human-typed terms', () => {
    expect(parseTerm('spring 2029')).toEqual({ year: 2029, season: 'Spring' });
    expect(parseTerm('nonsense')).toBeNull();
  });
});
