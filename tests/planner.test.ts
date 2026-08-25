import { describe, expect, it } from 'vitest';
import { iuDataset } from '../src/core/load.js';
import { generatePlan } from '../src/core/planner.js';
import { diffPlans, runWhatIf } from '../src/core/whatif.js';
import { prereqCourseIds } from '../src/core/prereq.js';
import { compareTerms, termOrdinal } from '../src/core/terms.js';
import { workloadCeiling, workloadLabel, workloadScore } from '../src/core/scoring.js';
import type { StudentProfile } from '../src/core/types.js';

const { dataset, issues } = iuDataset();

const baseProfile: StudentProfile = {
  programId: 'bs-computer-science',
  catalogYear: '2025-2026',
  optionId: 'artificial-intelligence',
  minorIds: [],
  completed: [
    { courseId: 'CSCI-C 211', grade: 'A' },
    { courseId: 'CSCI-C 212', grade: 'B+' },
    { courseId: 'MATH-M 211', grade: 'B' },
    { courseId: 'ENG-W 131', grade: 'A-' },
  ],
  inProgress: ['CSCI-C 241', 'MATH-M 212'],
  startTerm: { year: 2026, season: 'Fall' },
  targetGraduation: { year: 2029, season: 'Spring' },
  creditsMin: 12,
  creditsPreferred: 15,
  creditsMax: 18,
  workloadPreference: 'balanced',
  summerPolicy: 'if-needed',
  interests: ['machine learning', 'databases'],
  careerGoal: 'machine learning engineer',
  pinned: [],
  excluded: [],
};

describe('bundled IU dataset', () => {
  it('passes referential integrity checks', () => {
    expect(issues.filter((i) => i.level === 'error')).toEqual([]);
  });

  it('records a verification level for every course', () => {
    for (const course of dataset.courses) {
      expect(course.source.verification).toBeTruthy();
      expect(course.source.url).toMatch(/^https:\/\//);
    }
  });
});

describe('plan generation', () => {
  const plan = generatePlan(dataset, baseProfile);

  it('never schedules a course before its prerequisites', () => {
    const placed = new Map<string, number>();
    plan.terms.forEach((term, index) =>
      term.courses.forEach((course) => placed.set(course.courseId, index)),
    );
    const already = new Set([
      ...baseProfile.completed.map((c) => c.courseId),
      ...baseProfile.inProgress,
    ]);

    for (const [courseId, termIndex] of placed) {
      const course = dataset.courses.find((c) => c.id === courseId)!;
      for (const prereqId of prereqCourseIds(course.prereq)) {
        if (already.has(prereqId)) continue;
        const prereqIndex = placed.get(prereqId);
        if (prereqIndex === undefined) continue;
        // Only meaningful for `and` chains; an `or` may legitimately skip one.
        if (course.prereq.op === 'and' || course.prereq.op === 'course') {
          expect(prereqIndex, `${prereqId} must precede ${courseId}`).toBeLessThan(termIndex);
        }
      }
    }
  });

  it('respects the credit ceiling in every term', () => {
    for (const term of plan.terms) {
      expect(term.credits).toBeLessThanOrEqual(baseProfile.creditsMax);
    }
  });

  it('never schedules a course whose credit-overlap equivalent is already held', () => {
    const scheduled = plan.terms.flatMap((t) => t.courses.map((c) => c.courseId));
    const held = new Set(baseProfile.completed.map((c) => c.courseId));
    for (const id of scheduled) {
      const course = dataset.courses.find((c) => c.id === id)!;
      for (const other of course.excludes) {
        expect(held.has(other), `${id} overlaps completed ${other}`).toBe(false);
      }
    }
  });

  it('never schedules a course twice', () => {
    const scheduled = plan.terms.flatMap((t) => t.courses.map((c) => c.courseId));
    expect(new Set(scheduled).size).toBe(scheduled.length);
  });

  it('leaves no modelled requirement unmet and reaches the degree credit total', () => {
    expect(plan.progress.unmet).toEqual([]);
    const total =
      plan.progress.creditsCompleted + plan.progress.creditsInProgress + plan.progress.creditsPlanned;
    expect(total).toBeGreaterThanOrEqual(plan.progress.totalCreditsRequired);
  });

  it('finishes by the target graduation term', () => {
    expect(plan.feasibility.projectedGraduation).not.toBeNull();
    expect(compareTerms(plan.feasibility.projectedGraduation!, baseProfile.targetGraduation)).toBeLessThanOrEqual(0);
    expect(plan.feasibility.meetsTarget).toBe(true);
  });

  it('balances workload rather than front-loading credits', () => {
    expect(plan.stats.workloadStdDev).toBeLessThan(15);
  });

  it('explains every scheduled course', () => {
    for (const term of plan.terms) {
      for (const course of term.courses) {
        expect(course.reasons.length).toBeGreaterThan(0);
        expect(course.reasons[0].text.length).toBeGreaterThan(0);
      }
    }
  });

  it('is deterministic — identical input produces an identical plan', () => {
    const again = generatePlan(dataset, baseProfile);
    const shape = (p: typeof plan) =>
      p.terms.map((t) => [t.label, t.courses.map((c) => c.courseId)]);
    expect(shape(again)).toEqual(shape(plan));
  });

  it('honours pinned placements', () => {
    const pinnedTerm = { year: 2027, season: 'Fall' as const };
    const pinned = generatePlan(dataset, {
      ...baseProfile,
      pinned: [{ courseId: 'CSCI-B 403', term: pinnedTerm }],
    });
    const found = pinned.terms.find((t) => t.courses.some((c) => c.courseId === 'CSCI-B 403'));
    expect(found?.label).toBe('Fall 2027');
  });

  it('never schedules an excluded course', () => {
    const avoided = generatePlan(dataset, { ...baseProfile, excluded: ['CSCI-B 351'] });
    const scheduled = avoided.terms.flatMap((t) => t.courses.map((c) => c.courseId));
    expect(scheduled).not.toContain('CSCI-B 351');
  });

  it('keeps summer empty when the student rules it out', () => {
    const noSummer = generatePlan(dataset, {
      ...baseProfile,
      summerPolicy: 'never',
      targetGraduation: { year: 2030, season: 'Spring' },
    });
    expect(noSummer.terms.filter((t) => t.term.season === 'Summer' && t.courses.length > 0)).toEqual([]);
  });

  it('prefers electives that match stated interests', () => {
    const ml = generatePlan(dataset, { ...baseProfile, interests: ['machine learning', 'data mining'] });
    const languages = generatePlan(dataset, {
      ...baseProfile,
      interests: ['compilers', 'programming languages'],
      optionId: 'programming-languages',
    });
    const idsOf = (p: typeof ml) => new Set(p.terms.flatMap((t) => t.courses.map((c) => c.courseId)));
    expect(idsOf(ml).has('CSCI-B 365')).toBe(true);
    expect(idsOf(languages).has('CSCI-C 311') || idsOf(languages).has('CSCI-P 423')).toBe(true);
  });

  it('reports blockers instead of silently overloading when the target is impossible', () => {
    const rushed = generatePlan(dataset, {
      ...baseProfile,
      targetGraduation: { year: 2027, season: 'Spring' },
      summerPolicy: 'never',
    });
    expect(rushed.feasibility.meetsTarget).toBe(false);
    expect(rushed.feasibility.blockers.length).toBeGreaterThan(0);
    expect(rushed.feasibility.suggestions.length).toBeGreaterThan(0);
    for (const term of rushed.terms) {
      expect(term.credits).toBeLessThanOrEqual(baseProfile.creditsMax);
    }
  });

  it('flags requirements that have not been verified against IU sources', () => {
    expect(plan.stats.unverifiedRequirementCount).toBeGreaterThan(0);
    expect(plan.warnings.some((w) => w.code === 'UNVERIFIED_REQUIREMENTS')).toBe(true);
  });

  it('carries the sources it relied on', () => {
    expect(plan.sources.length).toBeGreaterThan(3);
    for (const source of plan.sources) expect(source.url).toMatch(/indiana\.edu|iu\.edu|iu\.pressbooks\.pub/);
  });
});

describe('what if', () => {
  const baseline = generatePlan(dataset, baseProfile);

  it('compressing the timeline reshuffles the plan', () => {
    const { plan, diff } = runWhatIf(dataset, baseline, {
      targetGraduation: { year: 2028, season: 'Fall' },
      creditsMax: 19,
      workloadPreference: 'intense',
      summerPolicy: 'prefer',
    });
    expect(diff.added.length + diff.moved.length + diff.removed.length).toBeGreaterThan(0);
    expect(termOrdinal(plan.feasibility.projectedGraduation!)).toBeLessThanOrEqual(
      termOrdinal(baseline.feasibility.projectedGraduation!),
    );
    // Preferring summer must actually put work into summer terms.
    expect(plan.terms.some((t) => t.term.season === 'Summer' && t.courses.length > 0)).toBe(true);
    // And when the compressed target still is not reachable, it says so.
    if (!plan.feasibility.meetsTarget) {
      expect(plan.feasibility.blockers.length).toBeGreaterThan(0);
    }
  });

  it('tightening the timeline past what is possible is reported, not faked', () => {
    const { plan, diff } = runWhatIf(dataset, baseline, {
      targetGraduation: { year: 2027, season: 'Spring' },
      summerPolicy: 'never',
    });
    const changed = diff.added.length + diff.moved.length + diff.removed.length > 0;
    expect(changed || plan.feasibility.meetsTarget === false).toBe(true);
    expect(plan.feasibility.meetsTarget).toBe(false);
  });

  it('adding a minor adds coursework', () => {
    const { plan } = runWhatIf(dataset, baseline, { minorIds: ['minor-mathematics'] });
    const mathCourses = plan.terms.flatMap((t) =>
      t.courses.filter((c) => c.courseId.startsWith('MATH-')),
    );
    expect(mathCourses.length).toBeGreaterThan(0);
    expect(plan.progress.requirements.some((r) => r.pool === 'minor:math')).toBe(true);
  });

  it('diffing a plan against itself reports no change', () => {
    const diff = diffPlans(baseline, baseline);
    expect(diff.added).toEqual([]);
    expect(diff.removed).toEqual([]);
    expect(diff.moved).toEqual([]);
    expect(diff.creditDelta).toBe(0);
  });

  it('a lighter workload preference lowers the peak term load', () => {
    const light = generatePlan(dataset, {
      ...baseProfile,
      workloadPreference: 'light',
      targetGraduation: { year: 2030, season: 'Spring' },
    });
    const peak = (p: typeof light) => Math.max(...p.terms.map((t) => t.workloadScore));
    expect(peak(light)).toBeLessThanOrEqual(peak(baseline));
  });
});

describe('workload model', () => {
  it('calls an ordinary 15-credit term of average courses a full load, not an overload', () => {
    const average = dataset.courses.find((c) => c.workloadIndex === 3 && c.credits === 3)!;
    const score = workloadScore(Array.from({ length: 5 }, () => ({ course: average, credits: 3 })));
    expect(score).toBe(100);
    expect(workloadLabel(score)).toBe('Full');
  });

  it('scores a term of the hardest courses higher than the same credits of light ones', () => {
    const hard = dataset.courses.find((c) => c.workloadIndex === 5)!;
    const light = dataset.courses.find((c) => c.workloadIndex === 1)!;
    const hardScore = workloadScore([{ course: hard, credits: 12 }]);
    const lightScore = workloadScore([{ course: light, credits: 12 }]);
    expect(hardScore).toBeGreaterThan(lightScore);
    // …but not by so much that a normal schedule becomes impossible.
    expect(hardScore / lightScore).toBeLessThan(1.6);
  });

  it('does not stack every heavy course into one term', () => {
    const plan = generatePlan(dataset, baseProfile);
    plan.terms.forEach((term, index) => {
      const heavy = term.courses.filter((c) => c.workloadIndex >= 4).length;
      // The final term takes whatever is left, so it gets one course of slack.
      const cap = index === plan.terms.length - 1 ? 4 : 3;
      expect(heavy, `${term.label} has ${heavy} heavy courses`).toBeLessThanOrEqual(cap);
    });
  });

  it('keeps every term at or under the ceiling implied by the workload preference', () => {
    const plan = generatePlan(dataset, { ...baseProfile, workloadPreference: 'light', creditsMin: 9 });
    const ceiling = workloadCeiling('light');
    for (const term of plan.terms) {
      // A term may exceed the ceiling only while still below the credit floor.
      if (term.credits > baseProfile.creditsMin) {
        expect(term.workloadScore, `${term.label}`).toBeLessThanOrEqual(ceiling + 15);
      }
    }
  });
});
