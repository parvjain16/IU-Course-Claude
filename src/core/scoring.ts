import type { Course, StudentProfile, WorkloadPreference } from './types.js';

/**
 * Reference load for a typical full-time term: 15 credit hours of average
 * difficulty. Load is measured in "effective credit hours" — real credit hours
 * scaled by how demanding the course is — so a 15-credit term of average
 * courses scores exactly 100.
 *
 * The scale is deliberately gentle (0.8x for the lightest course, 1.2x for the
 * heaviest). An earlier version multiplied credits by the raw 1-5 index, which
 * declared an ordinary 15-credit computer science semester "overloaded".
 */
export const BASE_TERM_LOAD = 15;

export function difficultyMultiplier(workloadIndex: number): number {
  return 0.7 + 0.1 * workloadIndex;
}

export function courseLoad(course: Course, credits = course.credits): number {
  return credits * difficultyMultiplier(course.workloadIndex);
}

export function workloadScore(courses: { course: Course; credits: number }[]): number {
  const load = courses.reduce((sum, c) => sum + courseLoad(c.course, c.credits), 0);
  return Math.round((load / BASE_TERM_LOAD) * 100);
}

export function workloadLabel(score: number): 'Light' | 'Moderate' | 'Full' | 'Heavy' | 'Overloaded' {
  if (score < 60) return 'Light';
  if (score < 85) return 'Moderate';
  if (score < 110) return 'Full';
  if (score < 135) return 'Heavy';
  return 'Overloaded';
}

/** Ceiling on a term's workload score, from the student's stated preference. */
export function workloadCeiling(preference: WorkloadPreference): number {
  switch (preference) {
    case 'light':
      return 85;
    case 'intense':
      return 135;
    default:
      return 110;
  }
}

function normalise(value: string): string[] {
  return value
    .toLowerCase()
    .split(/[^a-z0-9+#]+/)
    .filter((token) => token.length > 2);
}

const STOPWORDS = new Set([
  'and', 'the', 'for', 'with', 'into', 'that', 'from', 'want', 'like', 'work',
  'working', 'career', 'job', 'jobs', 'interested', 'interest', 'about',
]);

/**
 * Interest match in [0, 1]. Purely lexical overlap between the student's stated
 * interests and the course's curated topic tags plus its title. This only ever
 * changes WHICH elective is chosen among options that are all equally valid —
 * it can never change whether a requirement is satisfied.
 */
export function interestMatch(course: Course, profile: StudentProfile): number {
  const wanted = new Set(
    [...profile.interests, profile.careerGoal ?? '']
      .flatMap(normalise)
      .filter((token) => !STOPWORDS.has(token)),
  );
  if (wanted.size === 0) return 0;

  const haystack = new Set([
    ...course.topics.flatMap(normalise),
    ...normalise(course.title),
  ]);

  let hits = 0;
  for (const token of wanted) {
    for (const candidate of haystack) {
      if (tokensMatch(token, candidate)) {
        hits += 1;
        break;
      }
    }
  }
  return Math.min(1, hits / Math.min(wanted.size, 4));
}

/** Which of the student's interests this course actually touched. */
export function matchedInterests(course: Course, profile: StudentProfile): string[] {
  const haystack = new Set([...course.topics.flatMap(normalise), ...normalise(course.title)]);
  return profile.interests.filter((interest) =>
    normalise(interest).some((token) => [...haystack].some((c) => tokensMatch(token, c))),
  );
}

/**
 * Prefix matching only kicks in for reasonably long stems. Without the length
 * floor, "databases" matched the "data" in "data analysis" and pulled a
 * spreadsheets course into a computer science plan.
 */
function tokensMatch(a: string, b: string): boolean {
  if (a === b) return true;
  const [shorter, longer] = a.length <= b.length ? [a, b] : [b, a];
  return shorter.length >= 5 && longer.startsWith(shorter);
}

export function standardDeviation(values: number[]): number {
  if (values.length === 0) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}
