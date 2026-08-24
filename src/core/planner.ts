import type {
  Course,
  Dataset,
  Feasibility,
  OfferingRecord,
  Plan,
  PlanWarning,
  PlannedCourse,
  PlannedTerm,
  ProgressReport,
  Reason,
  Requirement,
  SatisfiedSlot,
  SourceRef,
  StudentProfile,
  TermRef,
} from './types.js';
import {
  assignCourses,
  buildProgress,
  collectLeaves,
  progressLeaves,
  type HeldCourse,
  type LeafDemand,
} from './requirements.js';
import {
  evaluatePrereq,
  prereqCourseIds,
  standingForCredits,
  type PrereqContext,
} from './prereq.js';
import {
  BASE_TERM_LOAD,
  courseLoad,
  difficultyMultiplier,
  interestMatch,
  matchedInterests,
  standardDeviation,
  workloadCeiling,
  workloadLabel,
  workloadScore,
} from './scoring.js';
import {
  compareTerms,
  nextTerm,
  termLabel,
  termSequence,
  termsEqual,
  toStrm,
} from './terms.js';

const MAX_EXTRA_TERMS = 9;
const MAX_FILLERS = 40;

export class PlannerError extends Error {}

/* ------------------------------------------------------------- indexing */

export interface PlanContext {
  dataset: Dataset;
  profile: StudentProfile;
  courseIndex: Map<string, Course>;
  offerings: Map<string, OfferingRecord>;
  requirements: Requirement[];
  leaves: LeafDemand[];
  warnings: PlanWarning[];
  sources: Map<string, SourceRef>;
}

function offeringKey(courseId: string, strm: number): string {
  return `${courseId}|${strm}`;
}

export function buildContext(dataset: Dataset, profile: StudentProfile): PlanContext {
  const program = dataset.programs.find((p) => p.id === profile.programId);
  if (!program) throw new PlannerError(`Unknown program: ${profile.programId}`);

  const warnings: PlanWarning[] = [];
  const sources = new Map<string, SourceRef>();
  const remember = (source: SourceRef) => {
    if (!sources.has(source.url)) sources.set(source.url, source);
  };
  program.sources.forEach(remember);

  const requirements: Requirement[] = [...program.requirements];

  if (program.options.length > 0) {
    const option = program.options.find((o) => o.id === profile.optionId);
    if (option) {
      requirements.push(option.requirement);
    } else if (program.optionRequired) {
      warnings.push({
        level: 'warning',
        code: 'OPTION_NOT_CHOSEN',
        message: `${program.name} requires a ${program.optionLabel ?? 'specialization'}. None selected, so those credits are not yet planned.`,
      });
    }
  }

  const genEd =
    dataset.genEd.find((g) => g.catalogYear === profile.catalogYear) ??
    dataset.genEd[dataset.genEd.length - 1];
  if (genEd) {
    requirements.push(genEd.requirement);
    genEd.sources.forEach(remember);
  }

  for (const minorId of profile.minorIds) {
    const minor = dataset.minors.find((m) => m.id === minorId);
    if (!minor) {
      warnings.push({
        level: 'warning',
        code: 'UNKNOWN_MINOR',
        message: `Minor "${minorId}" is not in the dataset and was skipped.`,
      });
      continue;
    }
    requirements.push(minor.requirement);
    minor.sources.forEach(remember);
  }

  collectSources(requirements, remember);

  const courseIndex = new Map(dataset.courses.map((c) => [c.id, c]));
  const offerings = new Map(
    dataset.offerings.map((o) => [offeringKey(o.courseId, o.strm), o] as const),
  );

  return {
    dataset,
    profile,
    courseIndex,
    offerings,
    requirements,
    leaves: collectLeaves(requirements, dataset.courses),
    warnings,
    sources,
  };
}

function collectSources(requirements: Requirement[], remember: (s: SourceRef) => void): void {
  for (const req of requirements) {
    remember(req.source);
    if (req.kind === 'all' || req.kind === 'chooseGroups') collectSources(req.children, remember);
  }
}

/* -------------------------------------------------------------- offerings */

export type OfferingConfidence = 'scheduled' | 'typical' | 'unknown';

export function offeringFor(
  ctx: PlanContext,
  course: Course,
  term: TermRef,
): { offered: boolean; confidence: OfferingConfidence } {
  const record = ctx.offerings.get(offeringKey(course.id, toStrm(term)));
  if (record) return { offered: record.offered, confidence: 'scheduled' };
  if (course.typicalTerms.length === 0) return { offered: true, confidence: 'unknown' };
  return { offered: course.typicalTerms.includes(term.season), confidence: 'typical' };
}

/* ------------------------------------------------------- prereq closure */

/**
 * Courses that must be added to the plan before `courseId` can be taken,
 * given what the student already holds. OR-branches resolve to the cheapest
 * branch, with course id as the tie-break, so the result is deterministic.
 */
export function prereqClosure(
  ctx: PlanContext,
  courseId: string,
  have: Set<string>,
  cache = new Map<string, string[]>(),
  stack = new Set<string>(),
): string[] {
  if (cache.has(courseId)) return cache.get(courseId)!;
  if (stack.has(courseId)) return [];
  stack.add(courseId);

  const course = ctx.courseIndex.get(courseId);
  if (!course) {
    stack.delete(courseId);
    return [];
  }

  const walk = (node: Course['prereq']): string[] => {
    switch (node.op) {
      case 'course': {
        if (have.has(node.course)) return [];
        if (!ctx.courseIndex.has(node.course)) return [];
        return [node.course, ...prereqClosure(ctx, node.course, have, cache, stack)];
      }
      case 'and':
        return node.of.flatMap(walk);
      case 'or': {
        const branches = node.of.map((child) => walk(child));
        const satisfied = branches.find((b) => b.length === 0);
        if (satisfied) return [];
        return branches
          .slice()
          .sort((a, b) => a.length - b.length || a.join().localeCompare(b.join()))[0] ?? [];
      }
      default:
        return [];
    }
  };

  const result = [...new Set(walk(course.prereq))];
  stack.delete(courseId);
  cache.set(courseId, result);
  return result;
}

/* ------------------------------------------------------------- selection */

interface Selection {
  courseId: string;
  slots: SatisfiedSlot[];
  reasons: Reason[];
  support: boolean;
}

interface OpenDemand {
  leaf: LeafDemand;
  remaining: number;
}

function creditsOf(course: Course): number {
  return course.credits;
}

/** True when a course needs instructor consent, placement or admission. */
function hasAdvisory(node: Course['prereq']): boolean {
  if (node.op === 'advisory') return true;
  if (node.op === 'and' || node.op === 'or') return node.of.some(hasAdvisory);
  return false;
}

export function selectCourses(ctx: PlanContext): Map<string, Selection> {
  const { profile, dataset, courseIndex } = ctx;

  const held: HeldCourse[] = [
    ...profile.completed.map((c) => ({
      courseId: c.courseId,
      credits: c.credits ?? courseIndex.get(c.courseId)?.credits ?? 3,
      status: 'completed' as const,
    })),
    ...profile.inProgress.map((id) => ({
      courseId: id,
      credits: courseIndex.get(id)?.credits ?? 3,
      status: 'in-progress' as const,
    })),
  ];
  const heldIds = new Set(held.map((h) => h.courseId));

  for (const h of held) {
    if (!courseIndex.has(h.courseId)) {
      ctx.warnings.push({
        level: 'info',
        code: 'UNKNOWN_COURSE',
        message: `${h.courseId} is not in the loaded IU dataset. Its credits count toward the total, but it cannot be matched to a specific requirement.`,
        relatedCourse: h.courseId,
      });
    }
  }

  const assignments = assignCourses(ctx.leaves, held);
  const usedPerPool = new Map<string, Set<string>>();
  for (const leaf of ctx.leaves) {
    const set = usedPerPool.get(leaf.pool) ?? new Set<string>();
    for (const a of assignments.get(leaf.id) ?? []) set.add(a.courseId);
    usedPerPool.set(leaf.pool, set);
  }

  const open: OpenDemand[] = [];
  for (const leaf of ctx.leaves) {
    const assigned = assignments.get(leaf.id) ?? [];
    const remaining =
      leaf.unit === 'credits'
        ? leaf.need - assigned.reduce((s, a) => s + a.credits, 0)
        : leaf.need - assigned.length;
    if (remaining > 0) open.push({ leaf, remaining });
  }

  const excluded = new Set(profile.excluded);
  const selected = new Map<string, Selection>();
  const closureCache = new Map<string, string[]>();
  const haveForClosure = new Set(heldIds);

  /** Credit overlap: never plan a course whose equivalent is already held or picked. */
  const blockedByOverlap = (course: Course): boolean =>
    course.excludes.some((other) => heldIds.has(other) || selected.has(other));

  const feasible = (demand: OpenDemand): Course[] => {
    const pool = usedPerPool.get(demand.leaf.pool)!;
    return demand.leaf.candidates
      .filter((id) => !heldIds.has(id) && !excluded.has(id) && !pool.has(id))
      .map((id) => courseIndex.get(id))
      .filter((c): c is Course => Boolean(c))
      .filter((c) => !blockedByOverlap(c));
  };

  const scoreCandidate = (course: Course, demand: OpenDemand): number => {
    let score = 0;
    if (selected.has(course.id)) score += 35; // reuse across pools = double counting
    score += 25 * interestMatch(course, profile);
    const missing = prereqClosure(ctx, course.id, haveForClosure, closureCache);
    score -= 9 * missing.length;
    const alsoServes = open.filter(
      (d) =>
        d !== demand &&
        d.remaining > 0 &&
        d.leaf.pool !== demand.leaf.pool &&
        d.leaf.candidates.includes(course.id),
    ).length;
    score += 8 * Math.min(alsoServes, 3);
    score += 3 * course.typicalTerms.length;
    if (profile.workloadPreference === 'light') score += (5 - course.workloadIndex) * 3;
    if (profile.workloadPreference === 'intense') score += course.workloadIndex * 2;
    if (profile.pinned.some((p) => p.courseId === course.id)) score += 60;
    return score;
  };

  // Most-constrained demand first keeps scarce requirements from being starved
  // by electives that could have been filled many other ways.
  let guard = 0;
  while (guard < 500) {
    guard += 1;
    // Feasibility is computed once per demand per pass; calling it from inside
    // the comparator made this quadratic in the size of the catalogue.
    const live = open
      .filter((d) => d.remaining > 0)
      .map((demand) => ({ demand, candidates: feasible(demand) }))
      .filter((entry) => entry.candidates.length > 0)
      .sort(
        (a, b) =>
          a.candidates.length - b.candidates.length ||
          a.demand.leaf.id.localeCompare(b.demand.leaf.id),
      );
    if (live.length === 0) break;

    const { demand, candidates } = live[0];
    candidates.sort(
      (a, b) => scoreCandidate(b, demand) - scoreCandidate(a, demand) || a.id.localeCompare(b.id),
    );
    const chosen = candidates[0];

    const slot: SatisfiedSlot = {
      requirementId: demand.leaf.id,
      requirementTitle: demand.leaf.title,
      pool: demand.leaf.pool,
      verification: demand.leaf.requirement.source.verification,
    };
    const existing = selected.get(chosen.id);
    if (existing) {
      existing.slots.push(slot);
      existing.support = false;
    } else {
      selected.set(chosen.id, { courseId: chosen.id, slots: [slot], reasons: [], support: false });
    }
    usedPerPool.get(demand.leaf.pool)!.add(chosen.id);
    demand.remaining -= demand.leaf.unit === 'credits' ? creditsOf(chosen) : 1;

    // Let the same course close out demands in other pools for free.
    for (const other of open) {
      if (other === demand || other.remaining <= 0) continue;
      if (other.leaf.pool === demand.leaf.pool) continue;
      const otherPool = usedPerPool.get(other.leaf.pool)!;
      if (otherPool.has(chosen.id)) continue;
      if (!other.leaf.candidates.includes(chosen.id)) continue;
      selected.get(chosen.id)!.slots.push({
        requirementId: other.leaf.id,
        requirementTitle: other.leaf.title,
        pool: other.leaf.pool,
        verification: other.leaf.requirement.source.verification,
      });
      otherPool.add(chosen.id);
      other.remaining -= other.leaf.unit === 'credits' ? creditsOf(chosen) : 1;
    }
  }

  // Anything still open cannot be satisfied from the dataset.
  for (const demand of open) {
    if (demand.remaining > 0) {
      ctx.warnings.push({
        level: 'error',
        code: 'REQUIREMENT_UNSATISFIABLE',
        message: `No remaining course in the dataset can satisfy "${demand.leaf.title}" (${demand.remaining} ${demand.leaf.unit === 'credits' ? 'credit hours' : 'course(s)'} short).`,
        relatedRequirement: demand.leaf.id,
      });
    }
  }

  // Pull in prerequisites that are not themselves required.
  const queue = [...selected.keys()];
  let expandGuard = 0;
  while (queue.length > 0 && expandGuard < 1000) {
    expandGuard += 1;
    const courseId = queue.shift()!;
    for (const needed of prereqClosure(ctx, courseId, haveForClosure, closureCache)) {
      if (selected.has(needed) || heldIds.has(needed)) continue;
      selected.set(needed, {
        courseId: needed,
        slots: [],
        reasons: [],
        support: true,
      });
      queue.push(needed);
    }
  }

  // Pinned courses the student insists on, even if nothing requires them.
  for (const pin of profile.pinned) {
    if (!selected.has(pin.courseId) && !heldIds.has(pin.courseId) && courseIndex.has(pin.courseId)) {
      selected.set(pin.courseId, {
        courseId: pin.courseId,
        slots: [],
        reasons: [],
        support: false,
      });
    }
  }

  // Top up to the degree's total credit hour requirement.
  const program = dataset.programs.find((p) => p.id === profile.programId)!;
  const heldCredits =
    held.reduce((sum, h) => sum + h.credits, 0) + (profile.additionalCredits ?? 0);
  const plannedCredits = () =>
    [...selected.keys()].reduce((sum, id) => sum + (courseIndex.get(id)?.credits ?? 0), 0);
  const upperDivisionHeld = held
    .filter((h) => (courseIndex.get(h.courseId)?.number ?? 0) >= 300)
    .reduce((sum, h) => sum + h.credits, 0);

  // Subjects the degree itself leans on — a free elective in the student's own
  // field is usually a better filler than an arbitrary one.
  const majorSubjects = new Set(
    ctx.leaves
      .filter((leaf) => leaf.pool === 'major' || leaf.pool === 'specialization' || leaf.pool === 'cognate')
      .flatMap((leaf) => leaf.candidates)
      .map((id) => id.split('-')[0]),
  );

  let fillers = 0;
  while (heldCredits + plannedCredits() < program.totalCredits && fillers < MAX_FILLERS) {
    fillers += 1;
    // Reachability is measured against what the plan already contains, so an
    // interest-matching 400-level course is not rejected just because its
    // prerequisite is scheduled rather than already completed.
    const haveNow = new Set([...heldIds, ...selected.keys()]);
    const reachCache = new Map<string, string[]>();
    const upperShort =
      (program.upperDivisionCredits ?? 0) >
      upperDivisionHeld +
        [...selected.keys()]
          .map((id) => courseIndex.get(id))
          .filter((c): c is Course => Boolean(c) && (c as Course).number >= 300)
          .reduce((sum, c) => sum + c.credits, 0);

    const pool = dataset.courses
      .filter(
        (c) =>
          !selected.has(c.id) &&
          !heldIds.has(c.id) &&
          !excluded.has(c.id) &&
          !blockedByOverlap(c) &&
          prereqClosure(ctx, c.id, haveNow, reachCache).length === 0,
      )
      .sort((a, b) => {
        const scoreOf = (c: Course) =>
          30 * interestMatch(c, profile) +
          (upperShort && c.number >= 300 ? 18 : 0) +
          // A junior does not need an introduction-to-computers course as filler.
          (c.number < 200 ? -14 : 0) +
          (c.number >= 300 ? 6 : 0) +
          (majorSubjects.has(c.subject) ? 4 : 0) +
          // A plan made entirely of the hardest courses in the major is not a
          // balanced plan, so difficulty is discounted unless the student asked
          // for an intense schedule.
          (profile.workloadPreference === 'light'
            ? (5 - c.workloadIndex) * 3
            : profile.workloadPreference === 'balanced'
              ? (5 - c.workloadIndex) * 1.5
              : 0) +
          (hasAdvisory(c.prereq) ? -10 : 0) +
          3 * c.typicalTerms.length;
        return scoreOf(b) - scoreOf(a) || a.id.localeCompare(b.id);
      });
    const filler = pool[0];
    if (!filler) break;
    selected.set(filler.id, { courseId: filler.id, slots: [], reasons: [], support: false });
  }

  if (heldCredits + plannedCredits() < program.totalCredits) {
    ctx.warnings.push({
      level: 'warning',
      code: 'CREDIT_SHORTFALL',
      message: `The dataset does not contain enough unused courses to reach ${program.totalCredits} credit hours. Add elective credit manually or refresh the course data.`,
    });
  }

  return selected;
}

/* ------------------------------------------------------------ scheduling */

interface ScheduleResult {
  terms: PlannedTerm[];
  unplaced: string[];
}

function criticalPathDepths(ctx: PlanContext, ids: string[]): Map<string, number> {
  const set = new Set(ids);
  const dependents = new Map<string, string[]>();
  for (const id of ids) dependents.set(id, []);
  for (const id of ids) {
    const course = ctx.courseIndex.get(id);
    if (!course) continue;
    for (const prereqId of prereqCourseIds(course.prereq)) {
      if (set.has(prereqId)) dependents.get(prereqId)!.push(id);
    }
  }
  const depth = new Map<string, number>();
  const visit = (id: string, stack: Set<string>): number => {
    if (depth.has(id)) return depth.get(id)!;
    if (stack.has(id)) return 0;
    stack.add(id);
    const children = dependents.get(id) ?? [];
    const value = children.length === 0 ? 0 : 1 + Math.max(...children.map((c) => visit(c, stack)));
    stack.delete(id);
    depth.set(id, value);
    return value;
  };
  for (const id of ids) visit(id, new Set());
  return depth;
}

function targetCreditsFor(
  profile: StudentProfile,
  term: TermRef,
  remainingCredits: number,
  remainingTerms: number,
): number {
  if (term.season === 'Summer') {
    return Math.min(profile.summerPolicy === 'prefer' ? 7 : 6, profile.creditsMax);
  }
  if (remainingTerms <= 0) return profile.creditsMax;
  const even = Math.ceil(remainingCredits / remainingTerms);
  return Math.max(profile.creditsMin, Math.min(profile.creditsMax, Math.max(even, profile.creditsMin)));
}

function scheduleCourses(
  ctx: PlanContext,
  selected: Map<string, Selection>,
  terms: TermRef[],
  horizon: TermRef,
): ScheduleResult {
  const { profile, courseIndex } = ctx;
  const ids = [...selected.keys()].filter((id) => courseIndex.has(id));
  const depths = criticalPathDepths(ctx, ids);

  const completed = new Set(
    [...profile.completed.map((c) => c.courseId), ...profile.inProgress],
  );
  const grades = new Map(profile.completed.map((c) => [c.courseId, c.grade]));
  let earnedCredits =
    profile.completed.reduce(
      (sum, c) => sum + (c.credits ?? courseIndex.get(c.courseId)?.credits ?? 3),
      0,
    ) +
    profile.inProgress.reduce((sum, id) => sum + (courseIndex.get(id)?.credits ?? 3), 0) +
    (profile.additionalCredits ?? 0);

  const pending = new Set(ids);
  const plannedTerms: PlannedTerm[] = [];

  for (let t = 0; t < terms.length; t += 1) {
    const term = terms[t];
    if (pending.size === 0) break;

    const remainingCredits = [...pending].reduce(
      (sum, id) => sum + (courseIndex.get(id)?.credits ?? 0),
      0,
    );
    // Pace against the student's own target date, not against however many
    // extra terms the search had to add. Pacing against the extended horizon
    // is self-fulfilling: every added term lowers the per-term target, which
    // guarantees the added term gets used.
    const remainingTerms =
      terms.slice(t).filter((x) => x.season !== 'Summer' && compareTerms(x, horizon) <= 0).length || 1;
    const creditTarget = targetCreditsFor(profile, term, remainingCredits, remainingTerms);
    const loadCeiling = workloadCeiling(profile.workloadPreference);

    const chosen: { course: Course; confidence: OfferingConfidence }[] = [];
    let credits = 0;

    const context = (): PrereqContext => ({
      completed,
      concurrent: new Set(chosen.map((c) => c.course.id)),
      credits: earnedCredits,
      standing: standingForCredits(earnedCredits),
      courseIndex,
      grades,
    });

    const eligible = (): { course: Course; confidence: OfferingConfidence; priority: number }[] => {
      const out: { course: Course; confidence: OfferingConfidence; priority: number }[] = [];
      for (const id of pending) {
        const course = courseIndex.get(id);
        if (!course) continue;
        const pin = profile.pinned.find((p) => p.courseId === id);
        if (pin && !termsEqual(pin.term, term)) continue;
        const offering = offeringFor(ctx, course, term);
        if (!offering.offered) continue;
        const prereqOk = evaluatePrereq(course.prereq, context());
        if (!prereqOk.satisfied) continue;
        const coreqOk = evaluatePrereq(course.coreq, context());
        if (!coreqOk.satisfied) continue;

        const scarcity = 3 - course.typicalTerms.length; // 0..2, higher = rarer
        const sameSubject = chosen.filter((c) => c.course.subject === course.subject).length;
        // Interleave hard and easy courses inside a term. Stacking five heavy
        // courses together burns the term's whole workload budget on 15 credits.
        const heavyAlready = chosen.filter((c) => c.course.workloadIndex >= 4).length;
        const difficultyClash = heavyAlready * Math.max(0, course.workloadIndex - 3) * 14;
        const priority =
          (depths.get(id) ?? 0) * 100 +
          scarcity * 40 +
          (pin ? 500 : 0) +
          interestMatch(course, profile) * 20 +
          (offering.confidence === 'scheduled' ? 5 : 0) -
          // Keep a term from turning into four courses in one department.
          sameSubject * 18 -
          difficultyClash;
        out.push({ course, confidence: offering.confidence, priority });
      }
      return out.sort((a, b) => b.priority - a.priority || a.course.id.localeCompare(b.course.id));
    };

    let placedSomething = true;
    while (placedSomething) {
      placedSomething = false;
      for (const candidate of eligible()) {
        const nextCredits = credits + candidate.course.credits;
        const nextLoad =
          chosen.reduce((sum, c) => sum + courseLoad(c.course), 0) + courseLoad(candidate.course);
        const nextScore = Math.round((nextLoad / BASE_TERM_LOAD) * 100);
        if (nextCredits > profile.creditsMax) continue;
        if (nextCredits > creditTarget && credits >= profile.creditsMin) continue;
        if (nextScore > loadCeiling && credits >= profile.creditsMin) continue;
        chosen.push({ course: candidate.course, confidence: candidate.confidence });
        credits = nextCredits;
        pending.delete(candidate.course.id);
        placedSomething = true;
        break;
      }
    }

    for (const c of chosen) {
      completed.add(c.course.id);
      earnedCredits += c.course.credits;
    }

    if (chosen.length > 0) {
      plannedTerms.push(materialiseTerm(ctx, term, chosen, selected, depths));
    } else if (pending.size > 0 && term.season !== 'Summer') {
      plannedTerms.push({
        term,
        label: termLabel(term),
        courses: [],
        credits: 0,
        workloadScore: 0,
        workloadLabel: 'Light',
        notes: ['Nothing could be scheduled this term — remaining courses are blocked by prerequisites or are not offered.'],
      });
    }
  }

  return { terms: plannedTerms, unplaced: [...pending] };
}

function materialiseTerm(
  ctx: PlanContext,
  term: TermRef,
  chosen: { course: Course; confidence: OfferingConfidence }[],
  selected: Map<string, Selection>,
  depths: Map<string, number>,
): PlannedTerm {
  const courses: PlannedCourse[] = chosen.map(({ course, confidence }) => {
    const selection = selected.get(course.id);
    const unlocks = [...selected.keys()].filter((otherId) => {
      const other = ctx.courseIndex.get(otherId);
      return other ? prereqCourseIds(other.prereq).includes(course.id) : false;
    });
    return {
      courseId: course.id,
      title: course.title,
      credits: course.credits,
      workloadIndex: course.workloadIndex,
      satisfies: selection?.slots ?? [],
      reasons: buildReasons(ctx, course, selection, unlocks, confidence, depths),
      unlocks,
      criticalPathDepth: depths.get(course.id) ?? 0,
      offeringConfidence: confidence,
      interestMatch: interestMatch(course, ctx.profile),
      prereqWarnings: [],
    };
  });

  const credits = courses.reduce((sum, c) => sum + c.credits, 0);
  const score = workloadScore(
    chosen.map(({ course }) => ({ course, credits: course.credits })),
  );

  const notes: string[] = [];
  if (term.season === 'Summer') notes.push('Summer term — shorter sessions, lighter load by design.');
  if (courses.some((c) => c.offeringConfidence !== 'scheduled')) {
    notes.push('Some placements use the typical offering pattern; confirm against the live Schedule of Classes.');
  }

  return {
    term,
    label: termLabel(term),
    courses: courses.sort((a, b) => a.courseId.localeCompare(b.courseId)),
    credits,
    workloadScore: score,
    workloadLabel: workloadLabel(score),
    notes,
  };
}

function buildReasons(
  ctx: PlanContext,
  course: Course,
  selection: Selection | undefined,
  unlocks: string[],
  confidence: OfferingConfidence,
  depths: Map<string, number>,
): Reason[] {
  const reasons: Reason[] = [];
  const slots = selection?.slots ?? [];

  for (const slot of slots) {
    const code = slot.pool.startsWith('minor')
      ? 'MINOR'
      : slot.pool === 'gened'
        ? 'GENED'
        : slot.pool === 'specialization'
          ? 'SPECIALIZATION'
          : 'REQUIRED_CORE';
    reasons.push({
      code: code as Reason['code'],
      text: `Satisfies ${slot.requirementTitle}.`,
      weight: 40,
    });
    if (slot.verification === 'needs-verification') {
      reasons.push({
        code: 'UNVERIFIED_REQUIREMENT',
        text: `The requirement "${slot.requirementTitle}" is marked NEEDS VERIFICATION in the dataset — confirm it against the IU bulletin before registering.`,
        weight: 0,
      });
    }
  }

  if (slots.length === 0) {
    reasons.push({
      code: unlocks.length > 0 ? 'PREREQ_FOR' : 'CREDIT_FILLER',
      text:
        unlocks.length > 0
          ? `Prerequisite for ${unlocks.slice(0, 3).join(', ')}.`
          : 'Elective credit toward the degree total, chosen to match your interests.',
      weight: 25,
    });
  }

  if (unlocks.length > 0 && slots.length > 0) {
    reasons.push({
      code: 'PREREQ_FOR',
      text: `Unlocks ${unlocks.length} later course${unlocks.length === 1 ? '' : 's'} in this plan (${unlocks.slice(0, 3).join(', ')}).`,
      weight: 30,
    });
  }

  const depth = depths.get(course.id) ?? 0;
  if (depth >= 2) {
    reasons.push({
      code: 'CRITICAL_PATH',
      text: `On the critical path — ${depth} more course${depth === 1 ? '' : 's'} stack behind it, so delaying it delays graduation.`,
      weight: 35,
    });
  }

  if (course.typicalTerms.length === 1) {
    reasons.push({
      code: 'OFFERING_SCARCE',
      text: `Typically offered ${course.typicalTerms[0]} only, so it is placed the first term it is available.`,
      weight: 20,
    });
  }

  if (confidence === 'scheduled') {
    reasons.push({
      code: 'OFFERING_SCARCE',
      text: 'Confirmed against ingested IU schedule data for this term.',
      weight: 10,
    });
  } else if (confidence === 'unknown') {
    reasons.push({
      code: 'OFFERING_UNKNOWN',
      text: 'No offering pattern on file for this course — verify it is offered before you register.',
      weight: 0,
    });
  }

  const matched = matchedInterests(course, ctx.profile);
  if (matched.length > 0) {
    reasons.push({
      code: 'INTEREST_MATCH',
      text: `Matches your interest in ${matched.slice(0, 3).join(', ')}.`,
      weight: 25,
    });
  }

  return reasons.sort((a, b) => b.weight - a.weight);
}

/* -------------------------------------------------------------- balancing */

/**
 * Move courses from the heaviest terms to lighter ones when prerequisites and
 * offerings allow. Reduces workload spread without changing which courses are
 * taken. Runs a bounded number of passes so the output stays deterministic.
 */
function balanceWorkload(ctx: PlanContext, terms: PlannedTerm[]): PlannedTerm[] {
  const { profile, courseIndex } = ctx;
  const working = terms.map((t) => ({ ...t, courses: [...t.courses] }));

  // Summer terms are short by design, so they are balanced against each other
  // rather than against fall/spring.
  const isPrimary = (t: PlannedTerm) => t.term.season !== 'Summer';

  for (let pass = 0; pass < 12; pass += 1) {
    const scores = working.filter(isPrimary).map((t) => t.workloadScore);
    const spread = standardDeviation(scores);
    if (spread < 6) break;

    const order = working
      .map((t, i) => ({ t, i }))
      .filter((entry) => isPrimary(entry.t))
      .sort((a, b) => b.t.workloadScore - a.t.workloadScore);
    const heaviest = order[0];
    if (!heaviest) break;
    let moved = false;

    for (const planned of [...heaviest.t.courses].sort((a, b) => a.criticalPathDepth - b.criticalPathDepth)) {
      const course = courseIndex.get(planned.courseId);
      if (!course) continue;
      if (profile.pinned.some((p) => p.courseId === course.id)) continue;

      for (let target = 0; target < working.length; target += 1) {
        if (target === heaviest.i) continue;
        const dest = working[target];
        if (!isPrimary(dest)) continue;
        // Delaying a course that others depend on is never allowed; pulling it
        // earlier is fine as long as its own prerequisites still hold.
        if (target > heaviest.i && planned.unlocks.length > 0) continue;
        if (dest.workloadScore >= heaviest.t.workloadScore - 8) continue;
        if (dest.credits + course.credits > profile.creditsMax) continue;
        if (!offeringFor(ctx, course, dest.term).offered) continue;
        // Moving must not simply relocate the overload.
        const movedLoad = Math.round((courseLoad(course) / BASE_TERM_LOAD) * 100);
        const destAfter = dest.workloadScore + movedLoad;
        const sourceAfter = heaviest.t.workloadScore - movedLoad;
        if (destAfter > workloadCeiling(profile.workloadPreference)) continue;
        if (destAfter >= heaviest.t.workloadScore) continue;
        if (Math.abs(destAfter - sourceAfter) >= Math.abs(dest.workloadScore - heaviest.t.workloadScore)) continue;
        if (!offeringFor(ctx, course, dest.term).offered) continue;

        // Prereqs still satisfied, and nothing in the plan depends on it earlier.
        const before = new Set<string>([
          ...profile.completed.map((c) => c.courseId),
          ...profile.inProgress,
        ]);
        for (let k = 0; k < target; k += 1) {
          for (const c of working[k].courses) if (c.courseId !== course.id) before.add(c.courseId);
        }
        const ok = evaluatePrereq(course.prereq, {
          completed: before,
          concurrent: new Set(dest.courses.map((c) => c.courseId)),
          credits: 999,
          standing: 'Senior',
          courseIndex,
          grades: new Map(),
        }).satisfied;
        if (!ok) continue;

        heaviest.t.courses = heaviest.t.courses.filter((c) => c.courseId !== course.id);
        dest.courses = [...dest.courses, planned].sort((a, b) => a.courseId.localeCompare(b.courseId));
        recomputeTerm(ctx, heaviest.t);
        recomputeTerm(ctx, dest);
        moved = true;
        break;
      }
      if (moved) break;
    }
    if (!moved) break;
  }

  return working;
}

function recomputeTerm(ctx: PlanContext, term: PlannedTerm): void {
  const entries = term.courses
    .map((c) => ctx.courseIndex.get(c.courseId))
    .filter((c): c is Course => Boolean(c))
    .map((course) => ({ course, credits: course.credits }));
  term.credits = entries.reduce((sum, e) => sum + e.credits, 0);
  term.workloadScore = workloadScore(entries);
  term.workloadLabel = workloadLabel(term.workloadScore);
}

/**
 * A summer term carrying one or two courses is rarely worth the tuition and the
 * lost break. If everything in a thin summer can be absorbed by a later term
 * without breaking prerequisites or the credit cap, the summer is dissolved.
 */
function compactThinSummers(ctx: PlanContext, terms: PlannedTerm[]): PlannedTerm[] {
  const working = terms.map((t) => ({ ...t, courses: [...t.courses] }));
  const { profile, courseIndex } = ctx;

  for (let i = 0; i < working.length; i += 1) {
    const summer = working[i];
    if (summer.term.season !== 'Summer' || summer.courses.length === 0) continue;
    if (summer.credits >= 6) continue;

    const relocations: { course: PlannedCourse; target: number }[] = [];
    for (const planned of summer.courses) {
      const course = courseIndex.get(planned.courseId);
      if (!course) break;
      if (profile.pinned.some((p) => p.courseId === course.id)) break;
      let placed = -1;
      for (let target = i + 1; target < working.length; target += 1) {
        const dest = working[target];
        if (dest.term.season === 'Summer') continue;
        const pending = relocations.filter((r) => r.target === target);
        const destCredits =
          dest.credits + pending.reduce((sum, r) => sum + r.course.credits, 0) + course.credits;
        if (destCredits > profile.creditsMax) continue;
        const destLoad =
          dest.workloadScore +
          Math.round(
            ((pending.reduce(
              (sum, r) => sum + r.course.credits * difficultyMultiplier(r.course.workloadIndex),
              0,
            ) +
              courseLoad(course)) /
              BASE_TERM_LOAD) *
              100,
          );
        if (destLoad > workloadCeiling(profile.workloadPreference)) continue;
        if (!offeringFor(ctx, course, dest.term).offered) continue;
        placed = target;
        break;
      }
      if (placed === -1) {
        relocations.length = 0;
        break;
      }
      relocations.push({ course: planned, target: placed });
    }

    if (relocations.length === summer.courses.length && relocations.length > 0) {
      for (const move of relocations) {
        working[move.target].courses = [...working[move.target].courses, move.course].sort((a, b) =>
          a.courseId.localeCompare(b.courseId),
        );
        recomputeTerm(ctx, working[move.target]);
      }
      summer.courses = [];
      summer.notes = [];
      recomputeTerm(ctx, summer);
    }
  }

  return working;
}

/* ------------------------------------------------------------------ plan */

export function generatePlan(dataset: Dataset, profile: StudentProfile): Plan {
  const ctx = buildContext(dataset, profile);
  const program = dataset.programs.find((p) => p.id === profile.programId)!;
  const selected = selectCourses(ctx);

  const runSchedule = (summerPolicy: StudentProfile['summerPolicy']) => {
    const horizon = { ...profile.targetGraduation };
    const scoped = { ...ctx, profile: { ...profile, summerPolicy } };
    let terms = termSequence(profile.startTerm, horizon, summerPolicy);
    let result = scheduleCourses(scoped, selected, terms, horizon);
    let extra = 0;
    let cursor = { ...horizon };
    while (result.unplaced.length > 0 && extra < MAX_EXTRA_TERMS) {
      cursor = nextTerm(cursor);
      extra += 1;
      terms = termSequence(profile.startTerm, cursor, summerPolicy);
      result = scheduleCourses(scoped, selected, terms, horizon);
    }
    return result;
  };

  let scheduled = runSchedule(profile.summerPolicy === 'never' ? 'never' : profile.summerPolicy);
  let usedSummerFallback = false;

  if (profile.summerPolicy === 'if-needed') {
    const withoutSummer = runSchedule('never');
    const lastWithout = withoutSummer.terms.filter((t) => t.courses.length > 0).at(-1)?.term;
    const meetsWithout =
      withoutSummer.unplaced.length === 0 &&
      lastWithout !== undefined &&
      compareTerms(lastWithout, profile.targetGraduation) <= 0;
    if (meetsWithout) {
      scheduled = withoutSummer;
    } else {
      usedSummerFallback = true;
    }
  }

  const balanced = balanceWorkload(
    ctx,
    compactThinSummers(ctx, balanceWorkload(ctx, scheduled.terms)),
  ).filter((t) => t.courses.length > 0 || t.notes.length > 0);

  if (usedSummerFallback && balanced.some((t) => t.term.season === 'Summer')) {
    ctx.warnings.push({
      level: 'info',
      code: 'SUMMER_USED',
      message: 'Summer courses were added because the target graduation date is not reachable with fall and spring terms alone.',
    });
  }

  /* progress, including planned courses */
  const held: HeldCourse[] = [
    ...profile.completed.map((c) => ({
      courseId: c.courseId,
      credits: c.credits ?? ctx.courseIndex.get(c.courseId)?.credits ?? 3,
      status: 'completed' as const,
    })),
    ...profile.inProgress.map((id) => ({
      courseId: id,
      credits: ctx.courseIndex.get(id)?.credits ?? 3,
      status: 'in-progress' as const,
    })),
    ...balanced.flatMap((t) =>
      t.courses.map((c) => ({ courseId: c.courseId, credits: c.credits, status: 'planned' as const })),
    ),
  ];

  const assignments = assignCourses(ctx.leaves, held);
  const requirementProgress = ctx.requirements.map((req) =>
    buildProgress(req, assignments, dataset.courses),
  );
  const leaves = progressLeaves(requirementProgress);

  const creditsCompleted =
    profile.completed.reduce(
      (sum, c) => sum + (c.credits ?? ctx.courseIndex.get(c.courseId)?.credits ?? 3),
      0,
    ) + (profile.additionalCredits ?? 0);
  const creditsInProgress = profile.inProgress.reduce(
    (sum, id) => sum + (ctx.courseIndex.get(id)?.credits ?? 3),
    0,
  );
  const creditsPlanned = balanced.reduce((sum, t) => sum + t.credits, 0);

  const progress: ProgressReport = {
    totalCreditsRequired: program.totalCredits,
    creditsCompleted,
    creditsInProgress,
    creditsPlanned,
    percentComplete: Math.min(
      100,
      Math.round(((creditsCompleted + creditsInProgress) / program.totalCredits) * 100),
    ),
    requirements: requirementProgress,
    unmet: leaves.filter((l) => l.status === 'unmet'),
  };

  /* feasibility */
  const lastTerm = balanced.filter((t) => t.courses.length > 0).at(-1)?.term ?? null;
  const projected =
    scheduled.unplaced.length > 0
      ? null
      : lastTerm ?? (creditsCompleted >= program.totalCredits ? profile.startTerm : null);
  const meetsTarget =
    projected !== null && compareTerms(projected, profile.targetGraduation) <= 0 &&
    progress.unmet.length === 0 &&
    creditsCompleted + creditsInProgress + creditsPlanned >= program.totalCredits;

  const blockers: string[] = [];
  const suggestions: string[] = [];

  for (const id of scheduled.unplaced) {
    const course = ctx.courseIndex.get(id);
    blockers.push(
      `${id}${course ? ` (${course.title})` : ''} could not be placed in any term before the horizon — check its prerequisites and offering pattern.`,
    );
  }
  for (const unmet of progress.unmet) {
    blockers.push(`"${unmet.title}" is still unmet (${unmet.remaining} short).`);
  }
  if (projected && compareTerms(projected, profile.targetGraduation) > 0) {
    blockers.push(
      `The plan runs through ${termLabel(projected)}, past your target of ${termLabel(profile.targetGraduation)}.`,
    );
    suggestions.push(`Raise your maximum credits per semester above ${profile.creditsMax}.`);
    if (profile.summerPolicy === 'never') suggestions.push('Allow summer courses.');
    suggestions.push(`Move your target graduation to ${termLabel(projected)}.`);
  }
  if (meetsTarget && projected && compareTerms(projected, profile.targetGraduation) < 0) {
    suggestions.push(
      `You could finish as early as ${termLabel(projected)} — a full term ahead of your target.`,
    );
  }

  const feasibility: Feasibility = {
    feasible: scheduled.unplaced.length === 0 && progress.unmet.length === 0,
    projectedGraduation: projected,
    targetGraduation: profile.targetGraduation,
    meetsTarget,
    blockers,
    suggestions,
  };

  /* stats */
  const scores = balanced
    .filter((t) => t.courses.length > 0 && t.term.season !== 'Summer')
    .map((t) => t.workloadScore);
  const unverified = leaves.filter(
    (l) => l.verification === 'needs-verification' && l.status !== 'complete',
  ).length;
  const plannedCourses = balanced.flatMap((t) => t.courses);
  const interestCoverage =
    plannedCourses.length === 0
      ? 0
      : plannedCourses.filter((c) => c.interestMatch > 0).length / plannedCourses.length;

  if (unverified > 0) {
    ctx.warnings.push({
      level: 'warning',
      code: 'UNVERIFIED_REQUIREMENTS',
      message: `${unverified} requirement(s) in this plan are marked NEEDS VERIFICATION. Run \`npm run data:refresh\` from a network-enabled machine to replace them with parsed bulletin data, and confirm with your advisor before registering.`,
    });
  }

  return {
    generatedAt: new Date().toISOString(),
    profile,
    terms: balanced,
    progress,
    feasibility,
    warnings: ctx.warnings,
    sources: [...ctx.sources.values()].sort((a, b) => a.url.localeCompare(b.url)),
    stats: {
      totalPlannedCredits: creditsPlanned,
      termCount: balanced.filter((t) => t.courses.length > 0).length,
      averageCredits: balanced.filter((t) => t.courses.length > 0).length
        ? Math.round(
            (creditsPlanned / balanced.filter((t) => t.courses.length > 0).length) * 10,
          ) / 10
        : 0,
      workloadStdDev: Math.round(standardDeviation(scores) * 10) / 10,
      unverifiedRequirementCount: unverified,
      interestCoverage: Math.round(interestCoverage * 100) / 100,
    },
  };
}
