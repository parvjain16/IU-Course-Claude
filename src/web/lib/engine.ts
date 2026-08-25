import datasetJson from '../../../data/iu/dataset.json';
import { loadDataset, type DatasetIssue } from '@core/dataset';
import { generatePlan } from '@core/planner';
import { diffPlans, type PlanDiff, type WhatIfChange } from '@core/whatif';
import type { Dataset, Plan, StudentProfile } from '@core/types';

/**
 * The deterministic engine runs in the browser against the bundled IU snapshot.
 * That is what makes What If? instant: no round trip, no server needed. The API
 * server exists for AI narration and for programmatic access.
 */
const loaded = loadDataset(datasetJson as unknown);

export const dataset: Dataset = loaded.dataset;
export const datasetIssues: DatasetIssue[] = loaded.issues;

export const courseIndex = new Map(dataset.courses.map((c) => [c.id, c]));

export function buildPlan(profile: StudentProfile): Plan {
  return generatePlan(dataset, profile);
}

export function comparePlans(before: Plan, after: Plan): PlanDiff {
  return diffPlans(before, after);
}

export type { WhatIfChange };

/** Every topic tag in the catalogue, for the interest picker. */
export const allTopics: string[] = [...new Set(dataset.courses.flatMap((c) => c.topics))]
  .filter((t) => t.length > 2)
  .sort();

export function searchCourses(query: string, limit = 40) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const tokens = q.split(/\s+/);
  return dataset.courses
    .map((course) => {
      const haystack = `${course.id} ${course.title} ${course.topics.join(' ')}`.toLowerCase();
      const hits = tokens.filter((t) => haystack.includes(t)).length;
      const exact = course.id.toLowerCase().startsWith(q) ? 10 : 0;
      return { course, score: hits === tokens.length ? hits + exact : 0 };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.course.id.localeCompare(b.course.id))
    .slice(0, limit)
    .map((r) => r.course);
}
