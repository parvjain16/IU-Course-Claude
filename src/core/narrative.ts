import type { Plan, PlannedCourse, PlannedTerm } from './types.js';
import { termLabel } from './terms.js';

/**
 * Deterministic, template-generated prose. This is what the product ships with
 * when no AI key is configured, and it is also the factual skeleton the AI layer
 * is allowed to rewrite. The AI never sees a blank page and never picks courses.
 */

export function explainCourse(course: PlannedCourse): string {
  const primary = course.reasons.filter((r) => r.weight > 0).slice(0, 3);
  if (primary.length === 0) return 'Counts toward the credit hours required for the degree.';
  return primary.map((r) => r.text).join(' ');
}

export function explainTerm(term: PlannedTerm): string {
  if (term.courses.length === 0) {
    return `${term.label} is empty in this plan. ${term.notes.join(' ')}`.trim();
  }
  const heaviest = [...term.courses].sort((a, b) => b.workloadIndex - a.workloadIndex)[0];
  const critical = term.courses.filter((c) => c.criticalPathDepth >= 2);
  const parts = [
    `${term.label}: ${term.credits} credit hours across ${term.courses.length} course${term.courses.length === 1 ? '' : 's'}, a ${term.workloadLabel.toLowerCase()} load (${term.workloadScore}% of a typical full semester).`,
  ];
  if (critical.length > 0) {
    parts.push(
      `${critical.map((c) => c.courseId).join(' and ')} ${critical.length === 1 ? 'is' : 'are'} on the critical path — everything downstream waits on ${critical.length === 1 ? 'it' : 'them'}.`,
    );
  }
  parts.push(`${heaviest.courseId} is the heaviest single course this term.`);
  if (term.notes.length > 0) parts.push(term.notes.join(' '));
  return parts.join(' ');
}

export function explainPlan(plan: Plan): string {
  const { feasibility, stats, progress } = plan;
  const parts: string[] = [];

  if (feasibility.projectedGraduation) {
    parts.push(
      feasibility.meetsTarget
        ? `This plan finishes every modelled requirement by ${termLabel(feasibility.projectedGraduation)}, meeting your target of ${termLabel(feasibility.targetGraduation)}.`
        : `This plan runs through ${termLabel(feasibility.projectedGraduation)}, which is past your target of ${termLabel(feasibility.targetGraduation)}.`,
    );
  } else {
    parts.push('This plan could not place every remaining requirement — see the blockers below.');
  }

  parts.push(
    `${stats.totalPlannedCredits} credit hours are scheduled across ${stats.termCount} term${stats.termCount === 1 ? '' : 's'}, averaging ${stats.averageCredits} credits, with a workload spread of ${stats.workloadStdDev} points between the lightest and heaviest terms.`,
  );

  parts.push(
    `You have ${progress.creditsCompleted} credit hours completed and ${progress.creditsInProgress} in progress toward ${progress.totalCreditsRequired}.`,
  );

  if (stats.interestCoverage > 0) {
    parts.push(
      `${Math.round(stats.interestCoverage * 100)}% of the scheduled courses touch something you said you care about.`,
    );
  }

  if (stats.unverifiedRequirementCount > 0) {
    parts.push(
      `${stats.unverifiedRequirementCount} requirement${stats.unverifiedRequirementCount === 1 ? '' : 's'} in this plan are marked NEEDS VERIFICATION in the dataset. Treat those as provisional.`,
    );
  }

  return parts.join(' ');
}

/** Compact, machine-readable brief handed to the AI layer. */
export function planBrief(plan: Plan): Record<string, unknown> {
  return {
    projectedGraduation: plan.feasibility.projectedGraduation
      ? termLabel(plan.feasibility.projectedGraduation)
      : null,
    targetGraduation: termLabel(plan.feasibility.targetGraduation),
    meetsTarget: plan.feasibility.meetsTarget,
    interests: plan.profile.interests,
    careerGoal: plan.profile.careerGoal,
    workloadPreference: plan.profile.workloadPreference,
    terms: plan.terms.map((term) => ({
      label: term.label,
      credits: term.credits,
      workload: term.workloadLabel,
      courses: term.courses.map((course) => ({
        id: course.courseId,
        title: course.title,
        credits: course.credits,
        satisfies: course.satisfies.map((s) => s.requirementTitle),
        unlocks: course.unlocks,
        criticalPathDepth: course.criticalPathDepth,
        facts: course.reasons.map((r) => r.text),
      })),
    })),
  };
}
