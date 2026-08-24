import { useCallback, useEffect, useMemo, useState } from 'react';
import type { StudentProfile, TermRef } from '@core/types';
import { compareTerms, nextTerm } from '@core/terms';

const KEY = 'coursefinder.profile.v1';

function currentTerm(): TermRef {
  const now = new Date();
  const month = now.getMonth() + 1;
  if (month >= 8) return { year: now.getFullYear(), season: 'Fall' };
  if (month >= 5) return { year: now.getFullYear(), season: 'Summer' };
  return { year: now.getFullYear(), season: 'Spring' };
}

function plusYears(term: TermRef, years: number): TermRef {
  return { year: term.year + years, season: 'Spring' };
}

export function defaultProfile(): StudentProfile {
  const start = nextTerm(currentTerm());
  return {
    name: '',
    programId: 'bs-computer-science',
    catalogYear: '2025-2026',
    optionId: 'artificial-intelligence',
    minorIds: [],
    completed: [],
    inProgress: [],
    startTerm: start,
    targetGraduation: plusYears(start, 4),
    creditsMin: 12,
    creditsPreferred: 15,
    creditsMax: 18,
    workloadPreference: 'balanced',
    summerPolicy: 'if-needed',
    interests: [],
    careerGoal: '',
    pinned: [],
    excluded: [],
    additionalCredits: 0,
  };
}

/** An example profile so the app is useful the moment it loads. */
export function sampleProfile(): StudentProfile {
  const base = defaultProfile();
  return {
    ...base,
    name: 'Sample student',
    optionId: 'artificial-intelligence',
    minorIds: ['minor-mathematics'],
    completed: [
      { courseId: 'CSCI-C 211', grade: 'A' },
      { courseId: 'CSCI-C 212', grade: 'B+' },
      { courseId: 'MATH-M 211', grade: 'B' },
      { courseId: 'ENG-W 131', grade: 'A-' },
      { courseId: 'PSY-P 101', grade: 'A' },
    ],
    inProgress: ['CSCI-C 241', 'MATH-M 212'],
    interests: ['machine learning', 'databases', 'algorithms'],
    careerGoal: 'machine learning engineer',
  };
}

function read(): StudentProfile {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return sampleProfile();
    return { ...defaultProfile(), ...(JSON.parse(raw) as StudentProfile) };
  } catch {
    return sampleProfile();
  }
}

export function useProfile() {
  const [profile, setProfile] = useState<StudentProfile>(read);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(profile));
    } catch {
      /* non-fatal */
    }
  }, [profile]);

  const update = useCallback((patch: Partial<StudentProfile>) => {
    setProfile((current) => {
      const next = { ...current, ...patch };
      // Keep the credit bounds sane no matter which slider moved.
      next.creditsMax = Math.max(next.creditsMax, next.creditsMin);
      next.creditsPreferred = Math.min(Math.max(next.creditsPreferred, next.creditsMin), next.creditsMax);
      if (compareTerms(next.targetGraduation, next.startTerm) < 0) {
        next.targetGraduation = next.startTerm;
      }
      return next;
    });
  }, []);

  const isEmpty = useMemo(
    () => profile.completed.length === 0 && profile.inProgress.length === 0,
    [profile],
  );

  return { profile, setProfile, update, isEmpty };
}
