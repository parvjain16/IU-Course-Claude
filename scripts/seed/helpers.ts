import type { CourseSelector, Requirement, SourceRef } from '../../src/core/types.js';

export const list = (...courses: string[]): CourseSelector => ({ kind: 'list', courses });
export const attr = (attribute: string): CourseSelector => ({ kind: 'attribute', attribute });
export const union = (...of: CourseSelector[]): CourseSelector => ({ kind: 'union', of });
export const pattern = (spec: {
  subjects?: string[];
  prefixes?: string[];
  minNumber?: number;
  maxNumber?: number;
  exclude?: string[];
}): CourseSelector => ({ kind: 'pattern', ...spec });

interface Opts {
  notes?: string;
  minGrade?: string;
  tags?: string[];
}

export const req = {
  course(id: string, title: string, pool: string, source: SourceRef, course: string, opts: Opts = {}): Requirement {
    return { kind: 'course', id, title, pool, source, course, ...opts };
  },
  choose(
    id: string,
    title: string,
    pool: string,
    source: SourceRef,
    count: number,
    from: CourseSelector,
    minCredits?: number,
    opts: Opts = {},
  ): Requirement {
    return { kind: 'chooseCourses', id, title, pool, source, count, from, minCredits, ...opts };
  },
  credits(
    id: string,
    title: string,
    pool: string,
    source: SourceRef,
    credits: number,
    from: CourseSelector,
    opts: Opts = {},
  ): Requirement {
    return { kind: 'credits', id, title, pool, source, credits, from, ...opts };
  },
  all(id: string, title: string, pool: string, source: SourceRef, children: Requirement[], opts: Opts = {}): Requirement {
    return { kind: 'all', id, title, pool, source, children, ...opts };
  },
  chooseGroups(
    id: string,
    title: string,
    pool: string,
    source: SourceRef,
    count: number,
    children: Requirement[],
    opts: Opts = {},
  ): Requirement {
    return { kind: 'chooseGroups', id, title, pool, source, count, children, ...opts };
  },
};
