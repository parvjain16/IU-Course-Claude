import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { Plan, PlannedTerm } from '@core/types';
import { workloadCeiling } from '@core/scoring';

/**
 * Charts here follow one rule that is not negotiable: the data marks use the
 * validated visualisation palette, not the user's accent. The accent is chrome.
 * Recolouring a chart on a whim is how a chart stops being readable for people
 * with colour-vision deficiency.
 */

/* ------------------------------------------------------ degree progress */

const SEGMENTS = [
  { key: 'completed', label: 'Completed', color: 'var(--series-1)' },
  { key: 'inProgress', label: 'In progress', color: 'var(--series-2)' },
  { key: 'planned', label: 'Planned', color: 'var(--series-3)' },
] as const;

export function ProgressMeter({ plan }: { plan: Plan }) {
  const { progress } = plan;
  const total = progress.totalCreditsRequired;
  const values = {
    completed: progress.creditsCompleted,
    inProgress: progress.creditsInProgress,
    planned: progress.creditsPlanned,
  };
  const accounted = values.completed + values.inProgress + values.planned;
  const remaining = Math.max(0, total - accounted);
  const pct = (value: number) => (total > 0 ? (value / Math.max(total, accounted)) * 100 : 0);

  return (
    <div>
      <div className="flex items-end justify-between gap-4">
        <div>
          <div className="tabular text-4xl font-semibold leading-none text-ink-1">
            {progress.percentComplete}
            <span className="text-xl text-ink-3">%</span>
          </div>
          <p className="mt-1 text-xs text-ink-3">
            of {total} credit hours earned or under way
          </p>
        </div>
        <div className="text-right">
          <div className="tabular text-lg font-semibold text-ink-1">{accounted}</div>
          <p className="text-xs text-ink-3">credits accounted for</p>
        </div>
      </div>

      {/* Segmented bar. 2px surface gaps keep adjacent fills from touching. */}
      <div
        className="mt-3 flex h-3 w-full overflow-hidden rounded-full"
        style={{ background: 'var(--surface-3)' }}
        role="img"
        aria-label={`${values.completed} credits completed, ${values.inProgress} in progress, ${values.planned} planned, ${remaining} still unassigned, out of ${total}`}
      >
        {SEGMENTS.map((segment) => {
          const width = pct(values[segment.key]);
          if (width <= 0) return null;
          return (
            <div
              key={segment.key}
              style={{
                width: `${width}%`,
                background: segment.color,
                borderRight: '2px solid var(--surface-1)',
              }}
            />
          );
        })}
      </div>

      {/* Legend + direct labels: identity is never colour alone. */}
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-4">
        {SEGMENTS.map((segment) => (
          <div key={segment.key} className="flex items-center gap-2">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
              style={{ background: segment.color }}
              aria-hidden
            />
            <dt className="text-[0.6875rem] text-ink-3">{segment.label}</dt>
            <dd className="tabular ml-auto text-xs font-semibold text-ink-1">{values[segment.key]}</dd>
          </div>
        ))}
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: 'var(--surface-3)' }} aria-hidden />
          <dt className="text-[0.6875rem] text-ink-3">Unassigned</dt>
          <dd className="tabular ml-auto text-xs font-semibold text-ink-1">{remaining}</dd>
        </div>
      </dl>
    </div>
  );
}

/* --------------------------------------------------- workload per term */

/** Ordinal ramp: one hue, light→dark with workload. Never a rainbow. */
function workloadColor(label: PlannedTerm['workloadLabel']): string {
  switch (label) {
    case 'Light':
      return 'var(--seq-250)';
    case 'Moderate':
      return 'var(--seq-350)';
    case 'Full':
      return 'var(--seq-450)';
    case 'Heavy':
      return 'var(--seq-550)';
    default:
      return 'var(--seq-650)';
  }
}

export function WorkloadChart({ plan }: { plan: Plan }) {
  const [hovered, setHovered] = useState<string | null>(null);
  const terms = plan.terms.filter((term) => term.courses.length > 0);
  const ceiling = workloadCeiling(plan.profile.workloadPreference);
  const peak = Math.max(ceiling + 15, ...terms.map((t) => t.workloadScore), 100);

  if (terms.length === 0) {
    return <p className="text-xs text-ink-3">Nothing scheduled yet.</p>;
  }

  return (
    <div>
      <div className="relative overflow-x-auto pb-1">
        <div className="relative flex min-w-full items-end gap-[2px]" style={{ height: 168 }}>
          {/* Reference line for the student's own workload ceiling. */}
          <div
            className="pointer-events-none absolute inset-x-0 flex items-center"
            style={{ bottom: `${(ceiling / peak) * 100}%` }}
            aria-hidden
          >
            <div className="h-px w-full" style={{ background: 'var(--grid)' }} />
            <span className="ml-1 shrink-0 text-[0.625rem] text-ink-3">your cap</span>
          </div>

          {terms.map((term) => {
            const height = Math.max(2, (term.workloadScore / peak) * 100);
            const over = term.workloadScore > ceiling;
            return (
              <div
                key={term.label}
                className="group relative flex min-w-[44px] flex-1 flex-col items-center justify-end"
                style={{ height: '100%' }}
                onMouseEnter={() => setHovered(term.label)}
                onMouseLeave={() => setHovered(null)}
                onFocus={() => setHovered(term.label)}
                onBlur={() => setHovered(null)}
                tabIndex={0}
                aria-label={`${term.label}: ${term.credits} credits, ${term.workloadLabel} load, ${term.workloadScore} percent of a typical full semester`}
              >
                {hovered === term.label && (
                  <div
                    className="card pointer-events-none absolute bottom-full z-20 mb-2 w-52 p-2 text-left"
                    style={{ boxShadow: 'var(--shadow-2)' }}
                  >
                    <p className="text-xs font-semibold text-ink-1">{term.label}</p>
                    <p className="tabular text-[0.6875rem] text-ink-2">
                      {term.credits} credits · {term.courses.length} courses · {term.workloadLabel} (
                      {term.workloadScore}%)
                    </p>
                    <ul className="mt-1 space-y-0.5">
                      {term.courses.map((course) => (
                        <li key={course.courseId} className="text-[0.6875rem] text-ink-3">
                          {course.courseId}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <div
                  className="w-full"
                  style={{
                    height: `${height}%`,
                    background: workloadColor(term.workloadLabel),
                    borderRadius: '4px 4px 0 0',
                    transition: 'height 180ms ease',
                  }}
                />
                {over && (
                  <AlertTriangle
                    size={12}
                    className="absolute"
                    style={{ color: 'var(--status-critical)', bottom: `calc(${height}% + 4px)` }}
                    aria-hidden
                  />
                )}
              </div>
            );
          })}
        </div>
        <div className="h-px w-full" style={{ background: 'var(--line-strong)' }} />
        <div className="flex min-w-full gap-[2px]">
          {terms.map((term) => (
            <div key={term.label} className="min-w-[44px] flex-1 pt-1 text-center">
              <div className="tabular text-[0.6875rem] font-semibold text-ink-1">{term.credits}</div>
              <div className="truncate text-[0.625rem] text-ink-3" title={term.label}>
                {term.label.replace(/(\w{3})\w*\s(\d{2})(\d{2})/, '$1 $3')}
              </div>
            </div>
          ))}
        </div>
      </div>

      <p className="mt-2 text-[0.6875rem] leading-relaxed text-ink-3">
        Bars show workload, not credits: each course contributes credit hours weighted by how demanding it
        is, against a typical full semester. Terms above your cap are flagged.
      </p>

      {terms.some((t) => t.workloadScore > ceiling) && (
        <p
          className="mt-1.5 flex items-center gap-1.5 text-[0.6875rem] font-medium"
          style={{ color: 'var(--status-critical)' }}
        >
          <AlertTriangle size={12} />
          {terms.filter((t) => t.workloadScore > ceiling).map((t) => t.label).join(', ')} exceed your stated
          workload comfort.
        </p>
      )}
    </div>
  );
}

/* ------------------------------------------------------- requirement bar */

export function MiniBar({ done, total, color = 'var(--series-1)' }: { done: number; total: number; color?: string }) {
  const pct = total > 0 ? Math.min(100, (done / total) * 100) : 0;
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ background: 'var(--surface-3)' }}>
      <div style={{ width: `${pct}%`, background: color, height: '100%', borderRadius: 999 }} />
    </div>
  );
}
