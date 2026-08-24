import { useMemo, useState } from 'react';
import { ArrowRight, Check, RotateCcw, Wand2 } from 'lucide-react';
import type { Plan, StudentProfile, TermRef } from '@core/types';
import { applyWhatIf, diffPlans, type WhatIfChange } from '@core/whatif';
import { buildPlan, dataset } from '../lib/engine';
import { compareTerms, nextTerm, termLabel } from '@core/terms';
import { Segmented, SliderField } from './ui';

function shiftTerm(term: TermRef, steps: number): TermRef {
  let cursor = { ...term };
  for (let i = 0; i < Math.abs(steps); i += 1) {
    if (steps > 0) {
      cursor = nextTerm(cursor);
      if (cursor.season === 'Summer') cursor = nextTerm(cursor);
    } else {
      cursor =
        cursor.season === 'Spring'
          ? { year: cursor.year - 1, season: 'Fall' }
          : { year: cursor.year, season: 'Spring' };
    }
  }
  return cursor;
}

/**
 * What If? re-runs the SAME deterministic engine on a modified profile. There is
 * no separate approximation and no server round trip, so the answer you see is
 * the answer you would get by committing the change.
 */
export function WhatIfPanel({
  baseline,
  profile,
  onApply,
}: {
  baseline: Plan;
  profile: StudentProfile;
  onApply: (profile: StudentProfile) => void;
}) {
  const [change, setChange] = useState<WhatIfChange>({});

  const dirty = Object.keys(change).length > 0;
  const candidateProfile = useMemo(() => applyWhatIf(profile, change), [profile, change]);
  const candidate = useMemo(
    () => (dirty ? buildPlan(candidateProfile) : baseline),
    [candidateProfile, dirty, baseline],
  );
  const diff = useMemo(() => diffPlans(baseline, candidate), [baseline, candidate]);

  const target = change.targetGraduation ?? profile.targetGraduation;
  const creditsMax = change.creditsMax ?? profile.creditsMax;

  return (
    <div className="stack">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="btn"
          onClick={() => setChange((c) => ({ ...c, targetGraduation: shiftTerm(target, -1) }))}
        >
          Graduate a term earlier
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => setChange((c) => ({ ...c, targetGraduation: shiftTerm(target, 1) }))}
        >
          Take a term longer
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => setChange((c) => ({ ...c, summerPolicy: 'prefer' }))}
        >
          Use summers
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => setChange((c) => ({ ...c, workloadPreference: 'light', creditsMax: 15 }))}
        >
          Lighten every term
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <span className="label">Target graduation</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="btn !px-2"
              aria-label="One term earlier"
              onClick={() => setChange((c) => ({ ...c, targetGraduation: shiftTerm(target, -1) }))}
            >
              −
            </button>
            <span className="tabular flex-1 text-center text-xs font-semibold text-ink-1">
              {termLabel(target)}
            </span>
            <button
              type="button"
              className="btn !px-2"
              aria-label="One term later"
              onClick={() => setChange((c) => ({ ...c, targetGraduation: shiftTerm(target, 1) }))}
            >
              +
            </button>
          </div>
        </div>

        <SliderField
          label="Max credits per term"
          value={creditsMax}
          min={6}
          max={21}
          suffix=" cr"
          onChange={(value) => setChange((c) => ({ ...c, creditsMax: value }))}
        />

        <Segmented
          label="Workload"
          value={change.workloadPreference ?? profile.workloadPreference}
          onChange={(value) => setChange((c) => ({ ...c, workloadPreference: value }))}
          options={[
            { value: 'light', label: 'Lighter' },
            { value: 'balanced', label: 'Balanced' },
            { value: 'intense', label: 'Intense' },
          ]}
        />

        <Segmented
          label="Summer"
          value={change.summerPolicy ?? profile.summerPolicy}
          onChange={(value) => setChange((c) => ({ ...c, summerPolicy: value }))}
          options={[
            { value: 'never', label: 'Never' },
            { value: 'if-needed', label: 'If needed' },
            { value: 'prefer', label: 'Prefer' },
          ]}
        />
      </div>

      <div>
        <span className="label">Minors</span>
        <div className="flex flex-wrap gap-1.5">
          {dataset.minors.map((minor) => {
            const selected = (change.minorIds ?? profile.minorIds).includes(minor.id);
            return (
              <button
                key={minor.id}
                type="button"
                className="chip"
                aria-pressed={selected}
                style={
                  selected
                    ? { background: 'var(--accent-soft)', color: 'var(--accent)', borderColor: 'transparent' }
                    : undefined
                }
                onClick={() => {
                  const current = change.minorIds ?? profile.minorIds;
                  setChange((c) => ({
                    ...c,
                    minorIds: selected ? current.filter((id) => id !== minor.id) : [...current, minor.id],
                  }));
                }}
              >
                {minor.name.replace('Minor in ', '')}
              </button>
            );
          })}
        </div>
      </div>

      {/* ------------------------------------------------------------ result */}
      <div className="rounded-[var(--radius-sm)] border border-line bg-surface-2 p-3">
        {!dirty ? (
          <p className="text-xs text-ink-3">
            Change anything above and the plan is recomputed instantly, with a diff against your current plan.
          </p>
        ) : (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-ink-3">Graduation</span>
              <span className="font-semibold text-ink-1">{diff.graduationChange.from ?? '—'}</span>
              <ArrowRight size={12} className="text-ink-3" />
              <span
                className="font-semibold"
                style={{
                  color: diff.graduationChange.earlier
                    ? 'var(--status-good)'
                    : diff.graduationChange.later
                      ? 'var(--status-critical)'
                      : 'var(--ink-1)',
                }}
              >
                {diff.graduationChange.to ?? 'not reachable'}
              </span>
              {!candidate.feasibility.meetsTarget && (
                <span className="chip" style={{ color: 'var(--status-critical)' }}>
                  target missed
                </span>
              )}
            </div>

            <div className="tabular grid grid-cols-3 gap-2 text-xs">
              <div>
                <div className="text-ink-3">Moved</div>
                <div className="font-semibold text-ink-1">{diff.moved.length}</div>
              </div>
              <div>
                <div className="text-ink-3">Added</div>
                <div className="font-semibold text-ink-1">{diff.added.length}</div>
              </div>
              <div>
                <div className="text-ink-3">Removed</div>
                <div className="font-semibold text-ink-1">{diff.removed.length}</div>
              </div>
            </div>

            {candidate.feasibility.blockers.length > 0 && (
              <ul className="space-y-1">
                {candidate.feasibility.blockers.slice(0, 3).map((blocker) => (
                  <li key={blocker} className="text-[0.6875rem] leading-snug" style={{ color: 'var(--status-critical)' }}>
                    {blocker}
                  </li>
                ))}
              </ul>
            )}

            {(diff.added.length > 0 || diff.removed.length > 0 || diff.moved.length > 0) && (
              <details className="text-[0.6875rem] text-ink-2">
                <summary className="cursor-pointer text-ink-3">See every change</summary>
                <ul className="mt-1 space-y-0.5">
                  {diff.added.map((entry) => (
                    <li key={`a-${entry.courseId}`}>
                      <span style={{ color: 'var(--status-good)' }}>+</span> {entry.courseId} in {entry.term}
                    </li>
                  ))}
                  {diff.removed.map((entry) => (
                    <li key={`r-${entry.courseId}`}>
                      <span style={{ color: 'var(--status-critical)' }}>−</span> {entry.courseId} from {entry.term}
                    </li>
                  ))}
                  {diff.moved.map((entry) => (
                    <li key={`m-${entry.courseId}`}>
                      <span className="text-ink-3">→</span> {entry.courseId}: {entry.from} → {entry.to}
                    </li>
                  ))}
                </ul>
              </details>
            )}

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  onApply(candidateProfile);
                  setChange({});
                }}
              >
                <Check size={13} /> Apply this scenario
              </button>
              <button type="button" className="btn" onClick={() => setChange({})}>
                <RotateCcw size={13} /> Discard
              </button>
            </div>
          </div>
        )}
      </div>

      <p className="flex items-start gap-1.5 text-[0.6875rem] leading-snug text-ink-3">
        <Wand2 size={12} className="mt-0.5 shrink-0" />
        Scenarios run the same deterministic engine as your live plan — nothing here is estimated.
      </p>
    </div>
  );
}

export { compareTerms };
