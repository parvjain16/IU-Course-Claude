/**
 * CourseFinder core domain model.
 *
 * Everything academic in this file is DATA-DRIVEN and DETERMINISTIC. No part of
 * the planner infers a degree requirement, a prerequisite, or a course offering.
 * If a fact is not present in the dataset with a source attached, the engine
 * treats it as unknown and says so, rather than guessing.
 */

/* ------------------------------------------------------------------ terms */

export type TermSeason = 'Fall' | 'Spring' | 'Summer';

/** A specific academic term, identified by the calendar year in which it runs. */
export interface TermRef {
  year: number;
  season: TermSeason;
}

/* ---------------------------------------------------------------- sources */

/**
 * How much we actually know about a fact.
 *
 * - `source-quoted`      the value was parsed directly out of the cited IU page
 *                        by the ingest pipeline (scripts/ingest).
 * - `search-corroborated` the value appeared in indexed content from the cited
 *                        IU page, but the page itself was not parsed end-to-end.
 * - `needs-verification` the value is a structural placeholder. It is shaped
 *                        like the real requirement so the engine can run, but it
 *                        has NOT been confirmed against the cited page. The UI
 *                        surfaces this loudly and the planner flags any plan
 *                        that depends on it.
 */
export type Verification = 'source-quoted' | 'search-corroborated' | 'needs-verification';

export interface SourceRef {
  /** Canonical public IU URL this fact comes from. */
  url: string;
  label: string;
  /** ISO date the value was last pulled or last reviewed. */
  retrievedAt: string;
  /** IU catalog / bulletin year, e.g. "2025-2026". */
  catalogYear?: string;
  verification: Verification;
  /** Optional verbatim snippet supporting the encoded value. */
  quote?: string;
}

/* --------------------------------------------------------------- courses */

export type PrereqNode =
  | { op: 'none' }
  | { op: 'course'; course: string; minGrade?: string; concurrent?: boolean }
  | { op: 'and'; of: PrereqNode[] }
  | { op: 'or'; of: PrereqNode[] }
  /** Any course matching a selector, e.g. "any 200+ CSCI course". */
  | { op: 'anyFrom'; from: CourseSelector }
  | { op: 'credits'; min: number }
  | { op: 'standing'; min: 'Freshman' | 'Sophomore' | 'Junior' | 'Senior' }
  /** Placement exam, department consent, admission to a major, etc. */
  | { op: 'advisory'; note: string };

export interface Course {
  /** Canonical IU id, e.g. "CSCI-C 343". */
  id: string;
  subject: string;
  /** e.g. "C 343" */
  catalogNumber: string;
  /** Numeric part, used for level rules. */
  number: number;
  title: string;
  credits: number;
  /** Set when the course carries variable credit (e.g. 1–3). */
  creditsMax?: number;
  description?: string;
  prereq: PrereqNode;
  coreq: PrereqNode;
  /**
   * Terms in which the course is typically offered. Used only when no
   * term-specific offering record exists for the term being planned.
   */
  typicalTerms: TermSeason[];
  /** GenEd / campus attributes, e.g. "GENED:AH", "CASE:AH", "GENED:WC". */
  attributes: string[];
  /**
   * Courses whose credit overlaps this one ("credit given for only one of...").
   * The planner will never schedule a course whose exclusion is already held or
   * already in the plan.
   */
  excludes: string[];
  /** Topic tags used for interest matching. Never used for requirement logic. */
  topics: string[];
  /**
   * 1 (light) – 5 (very heavy). Relative workload weight per credit hour.
   * Used only for balancing; never for requirement satisfaction.
   */
  workloadIndex: number;
  source: SourceRef;
}

/* -------------------------------------------------------------- selectors */

export type CourseSelector =
  | { kind: 'list'; courses: string[] }
  | {
      kind: 'pattern';
      subjects?: string[];
      /** Letter prefixes within the subject, e.g. ["B", "C", "P"] for CSCI. */
      prefixes?: string[];
      minNumber?: number;
      maxNumber?: number;
      exclude?: string[];
    }
  | { kind: 'attribute'; attribute: string }
  | { kind: 'union'; of: CourseSelector[] };

/* ----------------------------------------------------------- requirements */

export interface RequirementBase {
  id: string;
  title: string;
  notes?: string;
  /**
   * Sharing pool. A single course may satisfy at most one requirement per pool,
   * which is how IU double-counting between GenEd, major and minor is modelled.
   */
  pool: string;
  minGrade?: string;
  source: SourceRef;
  /** Free tags for UI grouping, e.g. "core", "elective", "capstone". */
  tags?: string[];
}

export type Requirement =
  | (RequirementBase & { kind: 'course'; course: string })
  | (RequirementBase & {
      kind: 'chooseCourses';
      count: number;
      from: CourseSelector;
      /** Optional floor on credits contributed by the chosen courses. */
      minCredits?: number;
    })
  | (RequirementBase & { kind: 'credits'; credits: number; from: CourseSelector })
  | (RequirementBase & { kind: 'all'; children: Requirement[] })
  | (RequirementBase & { kind: 'chooseGroups'; count: number; children: Requirement[] });

/* -------------------------------------------------------------- programs */

export interface ProgramOption {
  id: string;
  name: string;
  kind: 'specialization' | 'cognate' | 'track';
  description?: string;
  topics: string[];
  requirement: Requirement;
}

export interface Program {
  id: string;
  name: string;
  degree: 'BS' | 'BA';
  school: string;
  catalogYears: string[];
  totalCredits: number;
  minCumulativeGpa: number;
  /** Minimum credit hours that must be at the 300–400 level. */
  upperDivisionCredits?: number;
  requirements: Requirement[];
  options: ProgramOption[];
  /** Whether an option must be chosen (CS requires a specialization). */
  optionRequired: boolean;
  optionLabel?: string;
  sources: SourceRef[];
}

export interface Minor {
  id: string;
  name: string;
  school: string;
  credits: number;
  topics: string[];
  requirement: Requirement;
  sources: SourceRef[];
}

/* -------------------------------------------------------------- offerings */

export interface OfferingRecord {
  courseId: string;
  term: TermRef;
  /** IU term code (strm), e.g. 4268 = Fall 2026. */
  strm: number;
  offered: boolean;
  sections?: number;
  source: SourceRef;
}

/* ------------------------------------------------------------- gen ed */

export interface GenEdSpec {
  id: string;
  name: string;
  catalogYear: string;
  requirement: Requirement;
  sources: SourceRef[];
}

/* ---------------------------------------------------------------- dataset */

export interface DatasetMeta {
  campus: string;
  generatedAt: string;
  /** Most recent catalog year covered by this snapshot. */
  catalogYear: string;
  /** Terms for which term-specific schedule data was ingested. */
  scheduleTerms: TermRef[];
  ingestPipeline: string;
  notes: string[];
  /** Count of records at each verification level; computed at load time. */
  verificationSummary?: Record<Verification, number>;
}

export interface Dataset {
  meta: DatasetMeta;
  courses: Course[];
  programs: Program[];
  minors: Minor[];
  genEd: GenEdSpec[];
  offerings: OfferingRecord[];
}

/* ---------------------------------------------------------------- student */

export type WorkloadPreference = 'light' | 'balanced' | 'intense';
export type SummerPolicy = 'never' | 'if-needed' | 'prefer';

export interface CompletedCourse {
  courseId: string;
  grade?: string;
  /** Override for variable-credit courses or transfer credit. */
  credits?: number;
  term?: TermRef;
}

export interface StudentProfile {
  name?: string;
  programId: string;
  catalogYear: string;
  optionId?: string;
  minorIds: string[];
  completed: CompletedCourse[];
  inProgress: string[];
  /** First term the plan may schedule into. */
  startTerm: TermRef;
  targetGraduation: TermRef;
  creditsMin: number;
  creditsPreferred: number;
  creditsMax: number;
  workloadPreference: WorkloadPreference;
  summerPolicy: SummerPolicy;
  /** Free-text interests, matched against course topics. */
  interests: string[];
  careerGoal?: string;
  /** Courses the student insists on taking in a particular term. */
  pinned: { courseId: string; term: TermRef }[];
  /** Courses the student never wants scheduled. */
  excluded: string[];
  /** Extra credits already earned that carry no course record (AP, transfer). */
  additionalCredits?: number;
}

/* ------------------------------------------------------------------ plan */

export type ReasonCode =
  | 'REQUIRED_CORE'
  | 'REQUIRED_CHOICE'
  | 'GENED'
  | 'MINOR'
  | 'SPECIALIZATION'
  | 'PREREQ_FOR'
  | 'CRITICAL_PATH'
  | 'OFFERING_SCARCE'
  | 'OFFERING_UNKNOWN'
  | 'INTEREST_MATCH'
  | 'CAREER_MATCH'
  | 'WORKLOAD_BALANCE'
  | 'CREDIT_FILLER'
  | 'PINNED'
  | 'UNVERIFIED_REQUIREMENT';

export interface Reason {
  code: ReasonCode;
  text: string;
  /** Contribution to the course's placement score, for transparency. */
  weight: number;
}

export interface SatisfiedSlot {
  requirementId: string;
  requirementTitle: string;
  pool: string;
  verification: Verification;
}

export interface PlannedCourse {
  courseId: string;
  title: string;
  credits: number;
  workloadIndex: number;
  satisfies: SatisfiedSlot[];
  reasons: Reason[];
  /** Downstream courses in the plan that require this one. */
  unlocks: string[];
  /** Longest prerequisite chain that must follow this course. */
  criticalPathDepth: number;
  offeringConfidence: 'scheduled' | 'typical' | 'unknown';
  interestMatch: number;
  prereqWarnings: string[];
}

export interface PlannedTerm {
  term: TermRef;
  label: string;
  courses: PlannedCourse[];
  credits: number;
  /** Sum of credits × workloadIndex, normalised to a 0–100 scale. */
  workloadScore: number;
  workloadLabel: 'Light' | 'Moderate' | 'Full' | 'Heavy' | 'Overloaded';
  notes: string[];
}

export interface RequirementProgress {
  requirementId: string;
  title: string;
  pool: string;
  /** Verbatim caveat from the dataset, e.g. why a rule is a placeholder. */
  notes?: string;
  kind: Requirement['kind'];
  verification: Verification;
  source: SourceRef;
  requiredCredits: number;
  completedCredits: number;
  inProgressCredits: number;
  plannedCredits: number;
  satisfiedBy: { courseId: string; status: 'completed' | 'in-progress' | 'planned' }[];
  /** Concrete unmet slots left after completed + in-progress + planned. */
  remaining: number;
  status: 'complete' | 'in-progress' | 'planned' | 'unmet';
  children?: RequirementProgress[];
}

export interface ProgressReport {
  totalCreditsRequired: number;
  creditsCompleted: number;
  creditsInProgress: number;
  creditsPlanned: number;
  percentComplete: number;
  requirements: RequirementProgress[];
  unmet: RequirementProgress[];
}

export interface Feasibility {
  feasible: boolean;
  projectedGraduation: TermRef | null;
  targetGraduation: TermRef;
  meetsTarget: boolean;
  /** Human-readable blockers, each tied to a requirement or prerequisite. */
  blockers: string[];
  suggestions: string[];
}

export interface PlanWarning {
  level: 'info' | 'warning' | 'error';
  code: string;
  message: string;
  relatedCourse?: string;
  relatedRequirement?: string;
}

export interface Plan {
  generatedAt: string;
  profile: StudentProfile;
  terms: PlannedTerm[];
  progress: ProgressReport;
  feasibility: Feasibility;
  warnings: PlanWarning[];
  /** Everything the plan leaned on, for the Sources panel. */
  sources: SourceRef[];
  stats: {
    totalPlannedCredits: number;
    termCount: number;
    averageCredits: number;
    workloadStdDev: number;
    unverifiedRequirementCount: number;
    interestCoverage: number;
  };
}
