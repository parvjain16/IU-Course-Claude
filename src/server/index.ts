import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import compression from 'compression';
import cors from 'cors';
import express from 'express';
import { z } from 'zod';
import { iuDataset } from '../core/load.js';
import { generatePlan, PlannerError } from '../core/planner.js';
import { diffPlans } from '../core/whatif.js';
import { aiStatus, deterministicNarrative, generateNarrative } from './ai.js';
import type { StudentProfile } from '../core/types.js';

const here = dirname(fileURLToPath(import.meta.url));
const webDist = resolve(here, '../../dist/web');

const app = express();
app.use(cors());
app.use(compression());
app.use(express.json({ limit: '2mb' }));

const { dataset, issues } = iuDataset();

/* ------------------------------------------------------------- validation */

const termSchema = z.object({
  year: z.number().int().min(2000).max(2100),
  season: z.enum(['Fall', 'Spring', 'Summer']),
});

const profileSchema = z.object({
  name: z.string().max(120).optional(),
  programId: z.string(),
  catalogYear: z.string(),
  optionId: z.string().optional(),
  minorIds: z.array(z.string()).max(4).default([]),
  completed: z
    .array(
      z.object({
        courseId: z.string(),
        grade: z.string().max(3).optional(),
        credits: z.number().min(0).max(20).optional(),
        term: termSchema.optional(),
      }),
    )
    .max(200)
    .default([]),
  inProgress: z.array(z.string()).max(20).default([]),
  startTerm: termSchema,
  targetGraduation: termSchema,
  creditsMin: z.number().min(1).max(24),
  creditsPreferred: z.number().min(1).max(24),
  creditsMax: z.number().min(1).max(24),
  workloadPreference: z.enum(['light', 'balanced', 'intense']),
  summerPolicy: z.enum(['never', 'if-needed', 'prefer']),
  interests: z.array(z.string().max(80)).max(20).default([]),
  careerGoal: z.string().max(200).optional(),
  pinned: z.array(z.object({ courseId: z.string(), term: termSchema })).max(40).default([]),
  excluded: z.array(z.string()).max(100).default([]),
  additionalCredits: z.number().min(0).max(120).optional(),
});

function coerceProfile(input: unknown): StudentProfile {
  const parsed = profileSchema.parse(input);
  return {
    ...parsed,
    creditsMax: Math.max(parsed.creditsMax, parsed.creditsMin),
    creditsPreferred: Math.min(Math.max(parsed.creditsPreferred, parsed.creditsMin), parsed.creditsMax),
  } as StudentProfile;
}

/* ----------------------------------------------------------------- routes */

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, courses: dataset.courses.length, ai: aiStatus() });
});

/** Metadata, provenance and the pick-lists the UI needs to render a form. */
app.get('/api/catalog', (_req, res) => {
  res.json({
    meta: dataset.meta,
    integrity: issues,
    ai: aiStatus(),
    programs: dataset.programs.map((p) => ({
      id: p.id,
      name: p.name,
      degree: p.degree,
      school: p.school,
      catalogYears: p.catalogYears,
      totalCredits: p.totalCredits,
      optionRequired: p.optionRequired,
      optionLabel: p.optionLabel,
      options: p.options.map((o) => ({
        id: o.id,
        name: o.name,
        kind: o.kind,
        description: o.description,
        topics: o.topics,
      })),
      sources: p.sources,
    })),
    minors: dataset.minors.map((m) => ({
      id: m.id,
      name: m.name,
      school: m.school,
      credits: m.credits,
      topics: m.topics,
      sources: m.sources,
    })),
  });
});

/** The whole dataset, so the browser can run the same engine offline. */
app.get('/api/dataset', (_req, res) => {
  res.json(dataset);
});

app.post('/api/plan', (req, res) => {
  try {
    const profile = coerceProfile(req.body?.profile);
    res.json({ plan: generatePlan(dataset, profile) });
  } catch (error) {
    respondWithError(res, error);
  }
});

app.post('/api/whatif', (req, res) => {
  try {
    const profile = coerceProfile(req.body?.profile);
    const changed = coerceProfile({ ...req.body?.profile, ...req.body?.change });
    const before = generatePlan(dataset, profile);
    const after = generatePlan(dataset, changed);
    res.json({ before, after, diff: diffPlans(before, after) });
  } catch (error) {
    respondWithError(res, error);
  }
});

app.post('/api/narrative', async (req, res) => {
  try {
    const profile = coerceProfile(req.body?.profile);
    const plan = generatePlan(dataset, profile);
    const useAi = req.body?.ai !== false;
    const narrative = useAi ? await generateNarrative(plan) : deterministicNarrative(plan);
    res.json({ narrative });
  } catch (error) {
    respondWithError(res, error);
  }
});

function respondWithError(res: express.Response, error: unknown): void {
  if (error instanceof z.ZodError) {
    res.status(400).json({ error: 'Invalid profile', details: error.issues });
    return;
  }
  if (error instanceof PlannerError) {
    res.status(400).json({ error: error.message });
    return;
  }
  console.error(error);
  res.status(500).json({ error: 'Internal error' });
}

/* ---------------------------------------------------------- static assets */

if (existsSync(webDist)) {
  app.use(express.static(webDist));
  app.get('*', (_req, res) => res.sendFile(resolve(webDist, 'index.html')));
}

const port = Number(process.env.PORT ?? 8787);
app.listen(port, () => {
  console.log(`CourseFinder API on http://127.0.0.1:${port}`);
  console.log(`  dataset: ${dataset.courses.length} courses, catalog ${dataset.meta.catalogYear}`);
  console.log(`  AI narration: ${aiStatus().enabled ? `enabled (${aiStatus().model})` : 'disabled — deterministic explanations'}`);
  const errors = issues.filter((i) => i.level === 'error');
  if (errors.length > 0) console.warn(`  ${errors.length} dataset integrity error(s)!`);
});

export { app };
