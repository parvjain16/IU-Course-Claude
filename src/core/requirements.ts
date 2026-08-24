import type {
  Course,
  Requirement,
  RequirementProgress,
  SourceRef,
  Verification,
} from './types.js';
import { coursesMatching, matchesSelector } from './selectors.js';

export type CourseStatus = 'completed' | 'in-progress' | 'planned';

export interface HeldCourse {
  courseId: string;
  credits: number;
  status: CourseStatus;
}

/** A leaf requirement flattened out of the requirement tree. */
export interface LeafDemand {
  id: string;
  title: string;
  path: string[];
  pool: string;
  unit: 'count' | 'credits';
  need: number;
  candidates: string[];
  requirement: Requirement;
}

/* ------------------------------------------------------------ flattening */

export function collectLeaves(
  requirements: Requirement[],
  courses: Course[],
  path: string[] = [],
): LeafDemand[] {
  const out: LeafDemand[] = [];
  for (const req of requirements) {
    out.push(...collectLeavesFrom(req, courses, path));
  }
  return out;
}

function collectLeavesFrom(req: Requirement, courses: Course[], path: string[]): LeafDemand[] {
  const here = [...path, req.title];
  switch (req.kind) {
    case 'all':
      return req.children.flatMap((child) => collectLeavesFrom(child, courses, here));
    case 'chooseGroups':
      // Every branch is collected; `selectGroups` decides which ones count.
      return req.children.flatMap((child) => collectLeavesFrom(child, courses, here));
    case 'course':
      return [
        {
          id: req.id,
          title: req.title,
          path,
          pool: req.pool,
          unit: 'count',
          need: 1,
          candidates: [req.course],
          requirement: req,
        },
      ];
    case 'chooseCourses':
      return [
        {
          id: req.id,
          title: req.title,
          path,
          pool: req.pool,
          unit: 'count',
          need: req.count,
          candidates: coursesMatching(courses, req.from).map((c) => c.id).sort(),
          requirement: req,
        },
      ];
    case 'credits':
      return [
        {
          id: req.id,
          title: req.title,
          path,
          pool: req.pool,
          unit: 'credits',
          need: req.credits,
          candidates: coursesMatching(courses, req.from).map((c) => c.id).sort(),
          requirement: req,
        },
      ];
    default:
      return [];
  }
}

/* ------------------------------------------------------------- assignment */

export interface Assignment {
  courseId: string;
  status: CourseStatus;
  credits: number;
}

export type AssignmentMap = Map<string, Assignment[]>;

/**
 * Assign held courses to requirement slots.
 *
 * A course may satisfy at most one requirement per sharing pool, which models
 * IU double-counting: a course can count once toward GenEd and once toward the
 * major, but not twice within the major.
 *
 * Count-based demands are solved with augmenting-path maximum bipartite
 * matching, so the result is a true maximum and does not depend on the order
 * courses were entered. Credit-based demands are then filled from whatever is
 * left, most-constrained demand first and largest course first, with course id
 * as the final tie-break so the output is fully deterministic.
 */
export function assignCourses(leaves: LeafDemand[], held: HeldCourse[]): AssignmentMap {
  const result: AssignmentMap = new Map();
  for (const leaf of leaves) result.set(leaf.id, []);

  const heldById = new Map(held.map((h) => [h.courseId, h]));
  const pools = [...new Set(leaves.map((l) => l.pool))].sort();

  for (const pool of pools) {
    const poolLeaves = leaves.filter((l) => l.pool === pool);
    const countLeaves = poolLeaves.filter((l) => l.unit === 'count');
    const creditLeaves = poolLeaves.filter((l) => l.unit === 'credits');

    // Slot expansion: one slot per required course in a count demand.
    const slots: { leafId: string; candidates: Set<string> }[] = [];
    const ordered = [...countLeaves].sort(
      (a, b) => a.candidates.length - b.candidates.length || a.id.localeCompare(b.id),
    );
    for (const leaf of ordered) {
      const candidates = new Set(leaf.candidates.filter((id) => heldById.has(id)));
      for (let i = 0; i < leaf.need; i += 1) slots.push({ leafId: leaf.id, candidates });
    }

    // Maximum bipartite matching, courses -> slots.
    const slotOfCourse = new Map<string, number>();
    const courseOfSlot = new Map<number, string>();
    const heldIds = [...heldById.keys()].sort();

    const tryAssign = (courseId: string, seen: Set<number>): boolean => {
      for (let s = 0; s < slots.length; s += 1) {
        if (seen.has(s) || !slots[s].candidates.has(courseId)) continue;
        seen.add(s);
        const occupant = courseOfSlot.get(s);
        if (occupant === undefined || tryAssign(occupant, seen)) {
          courseOfSlot.set(s, courseId);
          slotOfCourse.set(courseId, s);
          return true;
        }
      }
      return false;
    };

    for (const courseId of heldIds) {
      if (slotOfCourse.has(courseId)) continue;
      tryAssign(courseId, new Set());
    }

    const usedInPool = new Set<string>();
    for (const [slotIndex, courseId] of [...courseOfSlot.entries()].sort((a, b) => a[0] - b[0])) {
      const leafId = slots[slotIndex].leafId;
      const course = heldById.get(courseId)!;
      result.get(leafId)!.push({ courseId, status: course.status, credits: course.credits });
      usedInPool.add(courseId);
    }

    // Credit demands: most constrained first, then biggest course first.
    const creditOrdered = [...creditLeaves].sort(
      (a, b) => a.candidates.length - b.candidates.length || a.id.localeCompare(b.id),
    );
    for (const leaf of creditOrdered) {
      let remaining = leaf.need;
      const options = leaf.candidates
        .filter((id) => heldById.has(id) && !usedInPool.has(id))
        .sort((a, b) => {
          const ca = heldById.get(a)!;
          const cb = heldById.get(b)!;
          return cb.credits - ca.credits || a.localeCompare(b);
        });
      for (const courseId of options) {
        if (remaining <= 0) break;
        const course = heldById.get(courseId)!;
        result.get(leaf.id)!.push({ courseId, status: course.status, credits: course.credits });
        usedInPool.add(courseId);
        remaining -= course.credits;
      }
    }
  }

  return result;
}

/* --------------------------------------------------------------- progress */

function requiredCreditsFor(req: Requirement, courses: Course[]): number {
  switch (req.kind) {
    case 'course': {
      const course = courses.find((c) => c.id === req.course);
      return course?.credits ?? 3;
    }
    case 'chooseCourses': {
      if (req.minCredits) return req.minCredits;
      const candidates = coursesMatching(courses, req.from);
      const typical = candidates.length ? median(candidates.map((c) => c.credits)) : 3;
      return req.count * typical;
    }
    case 'credits':
      return req.credits;
    case 'all':
      return req.children.reduce((sum, child) => sum + requiredCreditsFor(child, courses), 0);
    case 'chooseGroups': {
      const sizes = req.children
        .map((child) => requiredCreditsFor(child, courses))
        .sort((a, b) => a - b);
      return sizes.slice(0, req.count).reduce((a, b) => a + b, 0);
    }
    default:
      return 0;
  }
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 3;
}

export function buildProgress(
  req: Requirement,
  assignments: AssignmentMap,
  courses: Course[],
): RequirementProgress {
  const base = {
    requirementId: req.id,
    title: req.title,
    pool: req.pool,
    notes: req.notes,
    kind: req.kind,
    verification: req.source.verification as Verification,
    source: req.source as SourceRef,
  };

  if (req.kind === 'all' || req.kind === 'chooseGroups') {
    const children = req.children.map((child) => buildProgress(child, assignments, courses));
    const counted =
      req.kind === 'all'
        ? children
        : [...children]
            .sort(
              (a, b) =>
                b.completedCredits + b.inProgressCredits + b.plannedCredits -
                  (a.completedCredits + a.inProgressCredits + a.plannedCredits) ||
                a.requirementId.localeCompare(b.requirementId),
            )
            .slice(0, req.count);
    const countedIds = new Set(counted.map((c) => c.requirementId));
    const sum = (key: 'completedCredits' | 'inProgressCredits' | 'plannedCredits' | 'requiredCredits') =>
      counted.reduce((total, child) => total + child[key], 0);
    const remaining = counted.reduce((total, child) => total + child.remaining, 0);
    return {
      ...base,
      requiredCredits: sum('requiredCredits'),
      completedCredits: sum('completedCredits'),
      inProgressCredits: sum('inProgressCredits'),
      plannedCredits: sum('plannedCredits'),
      satisfiedBy: counted.flatMap((child) => child.satisfiedBy),
      remaining,
      status: statusFrom(remaining, counted),
      children: children.map((child) =>
        countedIds.has(child.requirementId)
          ? child
          : { ...child, title: `${child.title} (not counted — another option selected)` },
      ),
    };
  }

  const assigned = assignments.get(req.id) ?? [];
  const byStatus = (status: CourseStatus) =>
    assigned.filter((a) => a.status === status).reduce((sum, a) => sum + a.credits, 0);
  const requiredCredits = requiredCreditsFor(req, courses);

  let remaining: number;
  if (req.kind === 'credits') {
    remaining = Math.max(0, req.credits - assigned.reduce((s, a) => s + a.credits, 0));
  } else {
    const need = req.kind === 'course' ? 1 : req.count;
    remaining = Math.max(0, need - assigned.length);
  }

  return {
    ...base,
    requiredCredits,
    completedCredits: byStatus('completed'),
    inProgressCredits: byStatus('in-progress'),
    plannedCredits: byStatus('planned'),
    satisfiedBy: assigned.map((a) => ({ courseId: a.courseId, status: a.status })),
    remaining,
    status: leafStatus(remaining, assigned),
  };
}

function leafStatus(remaining: number, assigned: Assignment[]): RequirementProgress['status'] {
  if (remaining > 0) {
    return assigned.some((a) => a.status === 'planned') ? 'planned' : 'unmet';
  }
  if (assigned.some((a) => a.status === 'planned')) return 'planned';
  if (assigned.some((a) => a.status === 'in-progress')) return 'in-progress';
  return 'complete';
}

function statusFrom(remaining: number, children: RequirementProgress[]): RequirementProgress['status'] {
  if (remaining > 0) {
    return children.some((c) => c.status === 'planned') ? 'planned' : 'unmet';
  }
  if (children.some((c) => c.status === 'planned')) return 'planned';
  if (children.some((c) => c.status === 'in-progress')) return 'in-progress';
  return 'complete';
}

/** Flatten a progress tree into just the leaves, for lists and counters. */
export function progressLeaves(nodes: RequirementProgress[]): RequirementProgress[] {
  return nodes.flatMap((node) => (node.children ? progressLeaves(node.children) : [node]));
}

/** Candidate courses that would advance an unmet leaf demand. */
export function openCandidates(
  leaf: LeafDemand,
  assignments: AssignmentMap,
  courses: Course[],
): Course[] {
  const used = new Set((assignments.get(leaf.id) ?? []).map((a) => a.courseId));
  return leaf.candidates
    .filter((id) => !used.has(id))
    .map((id) => courses.find((c) => c.id === id))
    .filter((c): c is Course => Boolean(c));
}

export { matchesSelector };
