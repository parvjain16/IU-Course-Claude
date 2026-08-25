import { z } from 'zod';
import type { Dataset, Verification } from './types.js';

/* ------------------------------------------------------------- primitives */

export const termRefSchema = z.object({
  year: z.number().int().min(1900).max(2100),
  season: z.enum(['Fall', 'Spring', 'Summer']),
});

export const sourceSchema = z.object({
  url: z.string().url(),
  label: z.string().min(1),
  retrievedAt: z.string().min(4),
  catalogYear: z.string().optional(),
  verification: z.enum(['source-quoted', 'search-corroborated', 'needs-verification']),
  quote: z.string().optional(),
});

export const courseSelectorSchema: z.ZodType<any> = z.lazy(() =>
  z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('list'), courses: z.array(z.string()) }),
    z.object({
      kind: z.literal('pattern'),
      subjects: z.array(z.string()).optional(),
      prefixes: z.array(z.string()).optional(),
      minNumber: z.number().optional(),
      maxNumber: z.number().optional(),
      exclude: z.array(z.string()).optional(),
    }),
    z.object({ kind: z.literal('attribute'), attribute: z.string() }),
    z.object({ kind: z.literal('union'), of: z.array(courseSelectorSchema) }),
  ]),
);

export const prereqSchema: z.ZodType<any> = z.lazy(() =>
  z.discriminatedUnion('op', [
    z.object({ op: z.literal('none') }),
    z.object({
      op: z.literal('course'),
      course: z.string(),
      minGrade: z.string().optional(),
      concurrent: z.boolean().optional(),
    }),
    z.object({ op: z.literal('and'), of: z.array(prereqSchema) }),
    z.object({ op: z.literal('or'), of: z.array(prereqSchema) }),
    z.object({ op: z.literal('anyFrom'), from: courseSelectorSchema }),
    z.object({ op: z.literal('credits'), min: z.number() }),
    z.object({
      op: z.literal('standing'),
      min: z.enum(['Freshman', 'Sophomore', 'Junior', 'Senior']),
    }),
    z.object({ op: z.literal('advisory'), note: z.string() }),
  ]),
);

export const courseSchema = z.object({
  id: z.string().min(3),
  subject: z.string().min(2),
  catalogNumber: z.string().min(2),
  number: z.number().int(),
  title: z.string().min(1),
  credits: z.number().min(0).max(20),
  creditsMax: z.number().optional(),
  description: z.string().optional(),
  prereq: prereqSchema,
  coreq: prereqSchema,
  typicalTerms: z.array(z.enum(['Fall', 'Spring', 'Summer'])),
  attributes: z.array(z.string()),
  excludes: z.array(z.string()).default([]),
  topics: z.array(z.string()),
  workloadIndex: z.number().min(1).max(5),
  source: sourceSchema,
});

const requirementBase = {
  id: z.string().min(1),
  title: z.string().min(1),
  notes: z.string().optional(),
  pool: z.string().min(1),
  minGrade: z.string().optional(),
  source: sourceSchema,
  tags: z.array(z.string()).optional(),
};

export const requirementSchema: z.ZodType<any> = z.lazy(() =>
  z.discriminatedUnion('kind', [
    z.object({ ...requirementBase, kind: z.literal('course'), course: z.string() }),
    z.object({
      ...requirementBase,
      kind: z.literal('chooseCourses'),
      count: z.number().int().positive(),
      from: courseSelectorSchema,
      minCredits: z.number().optional(),
    }),
    z.object({
      ...requirementBase,
      kind: z.literal('credits'),
      credits: z.number().positive(),
      from: courseSelectorSchema,
    }),
    z.object({
      ...requirementBase,
      kind: z.literal('all'),
      children: z.array(requirementSchema),
    }),
    z.object({
      ...requirementBase,
      kind: z.literal('chooseGroups'),
      count: z.number().int().positive(),
      children: z.array(requirementSchema),
    }),
  ]),
);

export const programSchema = z.object({
  id: z.string(),
  name: z.string(),
  degree: z.enum(['BS', 'BA']),
  school: z.string(),
  catalogYears: z.array(z.string()).min(1),
  totalCredits: z.number().positive(),
  minCumulativeGpa: z.number(),
  upperDivisionCredits: z.number().optional(),
  requirements: z.array(requirementSchema),
  options: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      kind: z.enum(['specialization', 'cognate', 'track']),
      description: z.string().optional(),
      topics: z.array(z.string()),
      requirement: requirementSchema,
    }),
  ),
  optionRequired: z.boolean(),
  optionLabel: z.string().optional(),
  sources: z.array(sourceSchema),
});

export const minorSchema = z.object({
  id: z.string(),
  name: z.string(),
  school: z.string(),
  credits: z.number(),
  topics: z.array(z.string()),
  requirement: requirementSchema,
  sources: z.array(sourceSchema),
});

export const genEdSchema = z.object({
  id: z.string(),
  name: z.string(),
  catalogYear: z.string(),
  requirement: requirementSchema,
  sources: z.array(sourceSchema),
});

export const offeringSchema = z.object({
  courseId: z.string(),
  term: termRefSchema,
  strm: z.number().int(),
  offered: z.boolean(),
  sections: z.number().optional(),
  source: sourceSchema,
});

export const datasetSchema = z.object({
  meta: z.object({
    campus: z.string(),
    generatedAt: z.string(),
    catalogYear: z.string(),
    scheduleTerms: z.array(termRefSchema),
    ingestPipeline: z.string(),
    notes: z.array(z.string()),
    verificationSummary: z.record(z.string(), z.number()).optional(),
  }),
  courses: z.array(courseSchema),
  programs: z.array(programSchema),
  minors: z.array(minorSchema),
  genEd: z.array(genEdSchema),
  offerings: z.array(offeringSchema),
});

/* ---------------------------------------------------------------- loading */

export interface DatasetIssue {
  level: 'error' | 'warning';
  message: string;
}

/**
 * Parse and cross-check a dataset. Referential integrity matters more than
 * anything here: a requirement that points at a course we do not have is a
 * silent way to under-count a degree, so it is reported loudly.
 */
export function loadDataset(raw: unknown): { dataset: Dataset; issues: DatasetIssue[] } {
  const parsed = datasetSchema.parse(raw) as unknown as Dataset;
  const issues: DatasetIssue[] = [];
  const ids = new Set(parsed.courses.map((c) => c.id));

  const checkSelector = (selector: any, where: string): void => {
    if (!selector) return;
    if (selector.kind === 'list') {
      for (const id of selector.courses) {
        if (!ids.has(id)) {
          issues.push({ level: 'error', message: `${where} references unknown course ${id}` });
        }
      }
    } else if (selector.kind === 'union') {
      selector.of.forEach((s: any) => checkSelector(s, where));
    }
  };

  const walkRequirement = (req: any, where: string): void => {
    if (req.kind === 'course' && !ids.has(req.course)) {
      issues.push({ level: 'error', message: `${where} → "${req.title}" references unknown course ${req.course}` });
    }
    if (req.kind === 'chooseCourses' || req.kind === 'credits') {
      checkSelector(req.from, `${where} → "${req.title}"`);
    }
    if (req.children) req.children.forEach((child: any) => walkRequirement(child, where));
  };

  for (const program of parsed.programs) {
    program.requirements.forEach((r) => walkRequirement(r, program.name));
    program.options.forEach((o) => walkRequirement(o.requirement, `${program.name} / ${o.name}`));
  }
  for (const minor of parsed.minors) walkRequirement(minor.requirement, minor.name);
  for (const gened of parsed.genEd) walkRequirement(gened.requirement, gened.name);

  for (const course of parsed.courses) {
    for (const referenced of collectPrereqIds(course.prereq)) {
      if (!ids.has(referenced)) {
        issues.push({
          level: 'warning',
          message: `${course.id} lists prerequisite ${referenced}, which is not in the course table`,
        });
      }
    }
  }

  parsed.meta.verificationSummary = summariseVerification(parsed);
  return { dataset: parsed, issues };
}

function collectPrereqIds(node: any): string[] {
  if (!node) return [];
  if (node.op === 'course') return [node.course];
  if (node.op === 'and' || node.op === 'or') return node.of.flatMap(collectPrereqIds);
  return [];
}

export function summariseVerification(dataset: Dataset): Record<Verification, number> {
  const counts: Record<Verification, number> = {
    'source-quoted': 0,
    'search-corroborated': 0,
    'needs-verification': 0,
  };
  const bump = (v: Verification) => {
    counts[v] += 1;
  };
  dataset.courses.forEach((c) => bump(c.source.verification));
  const walk = (req: any): void => {
    bump(req.source.verification);
    if (req.children) req.children.forEach(walk);
  };
  dataset.programs.forEach((p) => {
    p.sources.forEach((s) => bump(s.verification));
    p.requirements.forEach(walk);
    p.options.forEach((o) => walk(o.requirement));
  });
  dataset.minors.forEach((m) => {
    m.sources.forEach((s) => bump(s.verification));
    walk(m.requirement);
  });
  dataset.genEd.forEach((g) => {
    g.sources.forEach((s) => bump(s.verification));
    walk(g.requirement);
  });
  dataset.offerings.forEach((o) => bump(o.source.verification));
  return counts;
}
