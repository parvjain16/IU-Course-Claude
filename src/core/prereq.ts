import type { Course, PrereqNode } from './types.js';
import { matchesSelector } from './selectors.js';

const GRADE_POINTS: Record<string, number> = {
  'A+': 4.3, A: 4.0, 'A-': 3.7,
  'B+': 3.3, B: 3.0, 'B-': 2.7,
  'C+': 2.3, C: 2.0, 'C-': 1.7,
  'D+': 1.3, D: 1.0, 'D-': 0.7,
  F: 0.0, P: 2.0, S: 2.0,
};

export function gradePoints(grade?: string): number | null {
  if (!grade) return null;
  const value = GRADE_POINTS[grade.trim().toUpperCase()];
  return value === undefined ? null : value;
}

export function meetsMinGrade(grade: string | undefined, minGrade?: string): boolean {
  if (!minGrade) return true;
  const earned = gradePoints(grade);
  const needed = gradePoints(minGrade);
  if (needed === null) return true;
  // No grade recorded (transfer credit, in-progress) is treated as satisfying;
  // the UI flags it rather than the planner silently failing the student.
  if (earned === null) return true;
  return earned >= needed;
}

export interface PrereqContext {
  /** Courses finished strictly before the term being evaluated. */
  completed: Set<string>;
  /** Courses being taken in the same term (satisfies `concurrent` prereqs and coreqs). */
  concurrent: Set<string>;
  /** Credit hours earned before the term. */
  credits: number;
  /** Class standing derived from credits. */
  standing: 'Freshman' | 'Sophomore' | 'Junior' | 'Senior';
  courseIndex: Map<string, Course>;
  grades: Map<string, string | undefined>;
}

export interface PrereqResult {
  satisfied: boolean;
  /** Hard blockers: real course/credit requirements that are not met. */
  missing: string[];
  /** Soft notes: consent, placement, admission — advisor-resolvable. */
  advisories: string[];
}

const STANDING_ORDER = { Freshman: 0, Sophomore: 1, Junior: 2, Senior: 3 } as const;

export function standingForCredits(credits: number): PrereqContext['standing'] {
  if (credits >= 86) return 'Senior';
  if (credits >= 56) return 'Junior';
  if (credits >= 26) return 'Sophomore';
  return 'Freshman';
}

export function evaluatePrereq(node: PrereqNode, ctx: PrereqContext): PrereqResult {
  switch (node.op) {
    case 'none':
      return { satisfied: true, missing: [], advisories: [] };

    case 'course': {
      const done = ctx.completed.has(node.course);
      const together = node.concurrent && ctx.concurrent.has(node.course);
      if (!done && !together) {
        return { satisfied: false, missing: [node.course], advisories: [] };
      }
      if (done && !meetsMinGrade(ctx.grades.get(node.course), node.minGrade)) {
        return {
          satisfied: false,
          missing: [`${node.course} (min grade ${node.minGrade})`],
          advisories: [],
        };
      }
      return { satisfied: true, missing: [], advisories: [] };
    }

    case 'and': {
      const results = node.of.map((child) => evaluatePrereq(child, ctx));
      return {
        satisfied: results.every((r) => r.satisfied),
        missing: results.flatMap((r) => r.missing),
        advisories: results.flatMap((r) => r.advisories),
      };
    }

    case 'or': {
      const results = node.of.map((child) => evaluatePrereq(child, ctx));
      if (results.some((r) => r.satisfied)) {
        return { satisfied: true, missing: [], advisories: [] };
      }
      // Report the branch that is closest to being satisfied.
      const best = results.reduce((a, b) => (a.missing.length <= b.missing.length ? a : b));
      return {
        satisfied: false,
        missing: [results.map((r) => r.missing.join(' + ')).join(' or ')].filter(Boolean),
        advisories: best.advisories,
      };
    }

    case 'anyFrom': {
      for (const id of ctx.completed) {
        const course = ctx.courseIndex.get(id);
        if (course && matchesSelector(course, node.from)) {
          return { satisfied: true, missing: [], advisories: [] };
        }
      }
      return { satisfied: false, missing: ['one qualifying prior course'], advisories: [] };
    }

    case 'credits':
      return ctx.credits >= node.min
        ? { satisfied: true, missing: [], advisories: [] }
        : { satisfied: false, missing: [`${node.min} credit hours`], advisories: [] };

    case 'standing':
      return STANDING_ORDER[ctx.standing] >= STANDING_ORDER[node.min]
        ? { satisfied: true, missing: [], advisories: [] }
        : { satisfied: false, missing: [`${node.min} standing`], advisories: [] };

    case 'advisory':
      // Never blocks a plan; surfaced as a note so the student talks to an advisor.
      return { satisfied: true, missing: [], advisories: [node.note] };

    default:
      return { satisfied: true, missing: [], advisories: [] };
  }
}

/** Every concrete course id referenced anywhere in a prerequisite expression. */
export function prereqCourseIds(node: PrereqNode): string[] {
  switch (node.op) {
    case 'course':
      return [node.course];
    case 'and':
    case 'or':
      return node.of.flatMap(prereqCourseIds);
    default:
      return [];
  }
}

/** Courses that MUST be taken (present in every satisfying assignment). */
export function requiredPrereqCourseIds(node: PrereqNode): string[] {
  switch (node.op) {
    case 'course':
      return node.concurrent ? [] : [node.course];
    case 'and':
      return node.of.flatMap(requiredPrereqCourseIds);
    case 'or': {
      // Only the intersection is genuinely required.
      const sets = node.of.map((child) => new Set(requiredPrereqCourseIds(child)));
      if (sets.length === 0) return [];
      return [...sets[0]].filter((id) => sets.every((s) => s.has(id)));
    }
    default:
      return [];
  }
}

export function describePrereq(node: PrereqNode): string {
  switch (node.op) {
    case 'none':
      return 'None';
    case 'course':
      return node.minGrade
        ? `${node.course} (min ${node.minGrade})`
        : node.concurrent
          ? `${node.course} (may be concurrent)`
          : node.course;
    case 'and':
      return node.of.map(describePrereq).join(' and ');
    case 'or':
      return `(${node.of.map(describePrereq).join(' or ')})`;
    case 'anyFrom':
      return 'one qualifying prior course';
    case 'credits':
      return `${node.min}+ credit hours`;
    case 'standing':
      return `${node.min} standing`;
    case 'advisory':
      return node.note;
    default:
      return '';
  }
}
