import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import type { Plan } from '../core/types.js';
import { explainCourse, explainPlan, explainTerm, planBrief } from '../core/narrative.js';

/**
 * The AI layer is strictly cosmetic.
 *
 * It receives a plan that has ALREADY been decided by the deterministic engine
 * and returns prose. It cannot add, remove, move or re-order a course; anything
 * it says about a course or term that is not in the plan is discarded before
 * the response leaves this module. If no API key is configured, or the call
 * fails, the product falls back to the template narrative and says so.
 */

const MODEL = process.env.COURSEFINDER_AI_MODEL ?? 'claude-opus-5';

const narrativeSchema = z.object({
  summary: z
    .string()
    .describe('Two to four sentences addressed to the student about this plan as a whole.'),
  terms: z
    .array(
      z.object({
        label: z.string().describe('Term label exactly as given, e.g. "Fall 2026".'),
        note: z.string().describe('One or two sentences about the shape of this term.'),
      }),
    )
    .describe('One entry per term in the plan.'),
  courses: z
    .array(
      z.object({
        courseId: z.string().describe('Course id exactly as given, e.g. "CSCI-B 403".'),
        why: z
          .string()
          .describe('One sentence tying this course to the student goals, using only the supplied facts.'),
      }),
    )
    .describe('One entry per scheduled course.'),
  advice: z.array(z.string()).describe('Two to four short, concrete next steps for the student.'),
});

export type Narrative = z.infer<typeof narrativeSchema> & {
  source: 'ai' | 'deterministic';
  model?: string;
  note?: string;
};

const SYSTEM = `You write short, warm, concrete advising notes for Indiana University Bloomington students.

You are given a course plan that a deterministic engine has already produced, plus the factual reasons it recorded for each choice. Your job is presentation only.

Hard rules:
- Never suggest adding, dropping, moving or swapping a course. The plan is fixed.
- Never state a degree requirement, prerequisite, credit count or course offering that is not in the facts you were given. If you are unsure, say nothing about it.
- Use only the course ids and term labels supplied. Do not invent IU course codes.
- Where a fact says a requirement needs verification, say so plainly rather than glossing over it.
- Write to the student, in second person, without flattery and without exclamation marks.`;

export function aiStatus(): { enabled: boolean; model: string } {
  return { enabled: Boolean(process.env.ANTHROPIC_API_KEY), model: MODEL };
}

/** Template narrative — always available, no network, no key. */
export function deterministicNarrative(plan: Plan): Narrative {
  return {
    source: 'deterministic',
    summary: explainPlan(plan),
    terms: plan.terms.map((term) => ({ label: term.label, note: explainTerm(term) })),
    courses: plan.terms.flatMap((term) =>
      term.courses.map((course) => ({ courseId: course.courseId, why: explainCourse(course) })),
    ),
    advice: buildAdvice(plan),
  };
}

function buildAdvice(plan: Plan): string[] {
  const advice: string[] = [];
  if (plan.stats.unverifiedRequirementCount > 0) {
    advice.push(
      'Confirm the requirements marked NEEDS VERIFICATION against the IU bulletin and your advisor before you register.',
    );
  }
  if (plan.terms.some((t) => t.courses.some((c) => c.offeringConfidence !== 'scheduled'))) {
    advice.push(
      'Check the IU Schedule of Classes for the next registration window — some placements use a typical offering pattern rather than a confirmed section.',
    );
  }
  for (const suggestion of plan.feasibility.suggestions.slice(0, 2)) advice.push(suggestion);
  if (plan.feasibility.blockers.length > 0) {
    advice.push('Bring the blockers listed above to your advisor; they usually have a substitution available.');
  }
  if (advice.length === 0) {
    advice.push('Register as soon as your enrollment window opens — the critical-path courses fill first.');
  }
  return advice;
}

/**
 * Ask Claude to rewrite the deterministic narrative. Everything it returns is
 * filtered back down to the courses and terms that actually exist in the plan.
 */
export async function generateNarrative(plan: Plan): Promise<Narrative> {
  if (!process.env.ANTHROPIC_API_KEY) {
    return { ...deterministicNarrative(plan), note: 'No ANTHROPIC_API_KEY configured.' };
  }

  const client = new Anthropic();
  const brief = planBrief(plan);

  try {
    const message = await client.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      system: SYSTEM,
      output_config: { format: zodOutputFormat(narrativeSchema), effort: 'medium' },
      messages: [
        {
          role: 'user',
          content: [
            'Here is the student profile and the finished plan, as JSON.',
            'Write the advising notes described by the output schema.',
            '',
            JSON.stringify(brief, null, 2),
          ].join('\n'),
        },
      ],
    });

    const parsed = message.parsed_output;
    if (!parsed) return { ...deterministicNarrative(plan), note: 'Model returned no parseable output.' };
    return { ...sanitise(parsed, plan), source: 'ai', model: MODEL };
  } catch (error) {
    const reason =
      error instanceof Anthropic.APIError ? `${error.status} ${error.message}` : String(error);
    return { ...deterministicNarrative(plan), note: `AI narration unavailable (${reason}).` };
  }
}

/**
 * Drop anything the model said about a course or term that is not in the plan,
 * and backfill anything it skipped from the deterministic narrative. This is
 * what keeps a hallucinated course code from reaching the UI.
 */
function sanitise(
  candidate: z.infer<typeof narrativeSchema>,
  plan: Plan,
): z.infer<typeof narrativeSchema> {
  const fallback = deterministicNarrative(plan);
  const termLabels = new Set(plan.terms.map((t) => t.label));
  const courseIds = new Set(plan.terms.flatMap((t) => t.courses.map((c) => c.courseId)));

  const terms = fallback.terms.map((base) => {
    const match = candidate.terms.find((t) => t.label === base.label && termLabels.has(t.label));
    return match ? { label: base.label, note: match.note } : base;
  });

  const courses = fallback.courses.map((base) => {
    const match = candidate.courses.find(
      (c) => c.courseId === base.courseId && courseIds.has(c.courseId),
    );
    return match ? { courseId: base.courseId, why: match.why } : base;
  });

  return {
    summary: candidate.summary.trim() || fallback.summary,
    terms,
    courses,
    advice: candidate.advice.length > 0 ? candidate.advice.slice(0, 5) : fallback.advice,
  };
}
