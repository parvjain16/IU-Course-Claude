import { describe, expect, it } from 'vitest';
import { assignCourses, buildProgress, collectLeaves } from '../src/core/requirements.js';
import type { Course, Requirement, SourceRef } from '../src/core/types.js';

const source: SourceRef = {
  url: 'https://bulletins.iu.edu/test',
  label: 'test',
  retrievedAt: '2026-08-24',
  verification: 'needs-verification',
};

const course = (id: string, credits = 3, attributes: string[] = []): Course => ({
  id,
  subject: id.split('-')[0],
  catalogNumber: id.split('-')[1],
  number: Number(id.slice(-3)),
  title: id,
  credits,
  prereq: { op: 'none' },
  coreq: { op: 'none' },
  typicalTerms: ['Fall', 'Spring'],
  attributes,
  excludes: [],
  topics: [],
  workloadIndex: 3,
  source,
});

const courses = [
  course('CSCI-C 211', 4),
  course('CSCI-C 212', 4),
  course('CSCI-C 241', 3),
  course('CSCI-C 343', 4),
  course('MATH-M 211', 4, ['GENED:MM']),
  course('PHIL-P 100', 3, ['GENED:AH']),
  course('MUS-M 174', 3, ['GENED:AH']),
];

describe('requirement assignment', () => {
  it('does not let one course fill two requirements in the same pool', () => {
    const reqs: Requirement[] = [
      { kind: 'course', id: 'a', title: 'A', pool: 'major', source, course: 'CSCI-C 212' },
      {
        kind: 'chooseCourses',
        id: 'b',
        title: 'B',
        pool: 'major',
        source,
        count: 1,
        from: { kind: 'list', courses: ['CSCI-C 212', 'CSCI-C 241'] },
      },
    ];
    const leaves = collectLeaves(reqs, courses);
    const assignments = assignCourses(leaves, [
      { courseId: 'CSCI-C 212', credits: 4, status: 'completed' },
      { courseId: 'CSCI-C 241', credits: 3, status: 'completed' },
    ]);
    expect(assignments.get('a')).toEqual([{ courseId: 'CSCI-C 212', status: 'completed', credits: 4 }]);
    expect(assignments.get('b')).toEqual([{ courseId: 'CSCI-C 241', status: 'completed', credits: 3 }]);
  });

  it('lets one course count once per pool, which is how double counting works', () => {
    const reqs: Requirement[] = [
      { kind: 'course', id: 'major', title: 'Major', pool: 'major', source, course: 'MATH-M 211' },
      {
        kind: 'chooseCourses',
        id: 'gened',
        title: 'GenEd math',
        pool: 'gened',
        source,
        count: 1,
        from: { kind: 'attribute', attribute: 'GENED:MM' },
      },
    ];
    const leaves = collectLeaves(reqs, courses);
    const assignments = assignCourses(leaves, [
      { courseId: 'MATH-M 211', credits: 4, status: 'completed' },
    ]);
    expect(assignments.get('major')).toHaveLength(1);
    expect(assignments.get('gened')).toHaveLength(1);
  });

  it('finds a maximum matching rather than a greedy one', () => {
    // The greedy order would waste C 212 on the wide requirement and leave the
    // narrow one unmet; augmenting paths must recover.
    const reqs: Requirement[] = [
      {
        kind: 'chooseCourses',
        id: 'wide',
        title: 'Wide',
        pool: 'major',
        source,
        count: 1,
        from: { kind: 'list', courses: ['CSCI-C 212', 'CSCI-C 241', 'CSCI-C 343'] },
      },
      {
        kind: 'chooseCourses',
        id: 'narrow',
        title: 'Narrow',
        pool: 'major',
        source,
        count: 1,
        from: { kind: 'list', courses: ['CSCI-C 212'] },
      },
    ];
    const leaves = collectLeaves(reqs, courses);
    const assignments = assignCourses(leaves, [
      { courseId: 'CSCI-C 212', credits: 4, status: 'completed' },
      { courseId: 'CSCI-C 343', credits: 4, status: 'completed' },
    ]);
    expect(assignments.get('narrow')![0].courseId).toBe('CSCI-C 212');
    expect(assignments.get('wide')![0].courseId).toBe('CSCI-C 343');
  });

  it('fills credit requirements and reports what is left', () => {
    const req: Requirement = {
      kind: 'credits',
      id: 'ah',
      title: 'Arts and Humanities',
      pool: 'gened',
      source,
      credits: 6,
      from: { kind: 'attribute', attribute: 'GENED:AH' },
    };
    const leaves = collectLeaves([req], courses);
    const partial = assignCourses(leaves, [
      { courseId: 'PHIL-P 100', credits: 3, status: 'completed' },
    ]);
    expect(buildProgress(req, partial, courses).remaining).toBe(3);

    const full = assignCourses(leaves, [
      { courseId: 'PHIL-P 100', credits: 3, status: 'completed' },
      { courseId: 'MUS-M 174', credits: 3, status: 'planned' },
    ]);
    const progress = buildProgress(req, full, courses);
    expect(progress.remaining).toBe(0);
    expect(progress.status).toBe('planned');
    expect(progress.completedCredits).toBe(3);
    expect(progress.plannedCredits).toBe(3);
  });

  it('counts only the best N branches of a choose-groups requirement', () => {
    const req: Requirement = {
      kind: 'chooseGroups',
      id: 'pick',
      title: 'Pick one area',
      pool: 'major',
      source,
      count: 1,
      children: [
        { kind: 'course', id: 'x', title: 'X', pool: 'major', source, course: 'CSCI-C 241' },
        { kind: 'course', id: 'y', title: 'Y', pool: 'major', source, course: 'CSCI-C 343' },
      ],
    };
    const leaves = collectLeaves([req], courses);
    const assignments = assignCourses(leaves, [
      { courseId: 'CSCI-C 343', credits: 4, status: 'completed' },
    ]);
    const progress = buildProgress(req, assignments, courses);
    expect(progress.remaining).toBe(0);
    expect(progress.status).toBe('complete');
  });
});
