import type { Plan, StudentProfile, TermRef } from './types.js';
import { generatePlan } from './planner.js';
import type { Dataset } from './types.js';
import { termLabel, termOrdinal } from './terms.js';

/** A single knob the student can turn in the What If? panel. */
export interface WhatIfChange {
  targetGraduation?: TermRef;
  creditsMin?: number;
  creditsPreferred?: number;
  creditsMax?: number;
  workloadPreference?: StudentProfile['workloadPreference'];
  summerPolicy?: StudentProfile['summerPolicy'];
  minorIds?: string[];
  optionId?: string;
  interests?: string[];
  excluded?: string[];
  pinned?: StudentProfile['pinned'];
}

export function applyWhatIf(profile: StudentProfile, change: WhatIfChange): StudentProfile {
  return { ...profile, ...change };
}

export interface PlanDiff {
  added: { courseId: string; term: string }[];
  removed: { courseId: string; term: string }[];
  moved: { courseId: string; from: string; to: string }[];
  creditDelta: number;
  termDelta: number;
  graduationChange: { from: string | null; to: string | null; earlier: boolean; later: boolean };
  workloadSpreadDelta: number;
}

export function diffPlans(before: Plan, after: Plan): PlanDiff {
  const placementOf = (plan: Plan) => {
    const map = new Map<string, string>();
    for (const term of plan.terms) {
      for (const course of term.courses) map.set(course.courseId, term.label);
    }
    return map;
  };

  const a = placementOf(before);
  const b = placementOf(after);

  const added: PlanDiff['added'] = [];
  const removed: PlanDiff['removed'] = [];
  const moved: PlanDiff['moved'] = [];

  for (const [courseId, term] of b) {
    const previous = a.get(courseId);
    if (previous === undefined) added.push({ courseId, term });
    else if (previous !== term) moved.push({ courseId, from: previous, to: term });
  }
  for (const [courseId, term] of a) {
    if (!b.has(courseId)) removed.push({ courseId, term });
  }

  const grad = (plan: Plan) => plan.feasibility.projectedGraduation;
  const from = grad(before);
  const to = grad(after);

  return {
    added: added.sort((x, y) => x.courseId.localeCompare(y.courseId)),
    removed: removed.sort((x, y) => x.courseId.localeCompare(y.courseId)),
    moved: moved.sort((x, y) => x.courseId.localeCompare(y.courseId)),
    creditDelta: after.stats.totalPlannedCredits - before.stats.totalPlannedCredits,
    termDelta: after.stats.termCount - before.stats.termCount,
    graduationChange: {
      from: from ? termLabel(from) : null,
      to: to ? termLabel(to) : null,
      earlier: Boolean(from && to && termOrdinal(to) < termOrdinal(from)),
      later: Boolean(from && to && termOrdinal(to) > termOrdinal(from)),
    },
    workloadSpreadDelta:
      Math.round((after.stats.workloadStdDev - before.stats.workloadStdDev) * 10) / 10,
  };
}

/** Convenience: regenerate and diff in one call. */
export function runWhatIf(
  dataset: Dataset,
  baseline: Plan,
  change: WhatIfChange,
): { plan: Plan; diff: PlanDiff; profile: StudentProfile } {
  const profile = applyWhatIf(baseline.profile, change);
  const plan = generatePlan(dataset, profile);
  return { plan, diff: diffPlans(baseline, plan), profile };
}
