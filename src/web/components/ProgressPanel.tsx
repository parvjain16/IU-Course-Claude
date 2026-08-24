import { useState } from 'react';
import { CheckCircle2, ChevronRight, CircleDashed, CircleDot, ExternalLink, XCircle } from 'lucide-react';
import type { Plan, RequirementProgress } from '@core/types';
import { MiniBar } from './Charts';
import { VerificationBadge } from './ui';
import { poolLabel } from './PlanBoard';

const STATUS = {
  complete: { icon: CheckCircle2, color: 'var(--status-good)', label: 'Complete' },
  'in-progress': { icon: CircleDot, color: 'var(--series-1)', label: 'In progress' },
  planned: { icon: CircleDashed, color: 'var(--status-warning)', label: 'Planned' },
  unmet: { icon: XCircle, color: 'var(--status-critical)', label: 'Not yet met' },
} as const;

function RequirementNode({ node, depth = 0 }: { node: RequirementProgress; depth?: number }) {
  const [open, setOpen] = useState(depth < 1);
  const status = STATUS[node.status];
  const Icon = status.icon;
  const hasChildren = Boolean(node.children && node.children.length > 0);
  const done = node.completedCredits + node.inProgressCredits + node.plannedCredits;

  return (
    <li>
      <div
        className="flex items-start gap-2 rounded-[var(--radius-sm)] px-1.5 py-1.5 hover:bg-surface-2"
        style={{ paddingLeft: `${depth * 14 + 6}px` }}
      >
        {hasChildren ? (
          <button
            type="button"
            className="btn btn-ghost !mt-0.5 !p-0.5"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-label={open ? `Collapse ${node.title}` : `Expand ${node.title}`}
          >
            <ChevronRight
              size={13}
              style={{ transform: open ? 'rotate(90deg)' : 'none', transition: 'transform 120ms ease' }}
            />
          </button>
        ) : (
          <span className="w-[18px]" aria-hidden />
        )}

        {/* Status is icon + word + colour, never colour alone. */}
        <Icon size={14} className="mt-0.5 shrink-0" style={{ color: status.color }} aria-hidden />

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-xs font-medium text-ink-1">{node.title}</span>
            <span className="chip !px-1.5 !py-0 !text-[0.5625rem]">{poolLabel(node.pool)}</span>
            <span className="sr-only">{status.label}</span>
            {node.verification === 'needs-verification' && (
              <VerificationBadge level={node.verification} compact />
            )}
          </div>

          <div className="mt-1 flex items-center gap-2">
            <MiniBar done={done} total={Math.max(node.requiredCredits, done)} color={status.color} />
            <span className="tabular shrink-0 text-[0.625rem] text-ink-3">
              {done}/{node.requiredCredits} cr
            </span>
          </div>

          {node.satisfiedBy.length > 0 && !hasChildren && (
            <div className="mt-1 flex flex-wrap gap-1">
              {node.satisfiedBy.map((entry) => (
                <span
                  key={entry.courseId}
                  className="chip !px-1.5 !py-0 !text-[0.5625rem]"
                  title={entry.status}
                  style={
                    entry.status === 'planned'
                      ? { borderStyle: 'dashed' }
                      : entry.status === 'completed'
                        ? { color: 'var(--status-good)' }
                        : undefined
                  }
                >
                  {entry.courseId}
                </span>
              ))}
            </div>
          )}

          {node.notes && (
            <p className="mt-1 text-[0.625rem] leading-snug text-ink-3">{node.notes}</p>
          )}
        </div>
      </div>

      {hasChildren && open && (
        <ul>
          {node.children!.map((child) => (
            <RequirementNode key={child.requirementId} node={child} depth={depth + 1} />
          ))}
        </ul>
      )}
    </li>
  );
}

export function RequirementTree({ plan }: { plan: Plan }) {
  return (
    <ul className="-mx-1.5">
      {plan.progress.requirements.map((node) => (
        <RequirementNode key={node.requirementId} node={node} />
      ))}
    </ul>
  );
}

export function SourcesList({ plan }: { plan: Plan }) {
  return (
    <ul className="space-y-2.5">
      {plan.sources.map((source) => (
        <li key={source.url} className="min-w-0">
          <a
            className="flex items-start gap-1.5 text-xs leading-snug underline"
            style={{ color: 'var(--accent)' }}
            href={source.url}
            target="_blank"
            rel="noreferrer noopener"
          >
            <span className="min-w-0">{source.label}</span>
            <ExternalLink size={11} className="mt-0.5 shrink-0" />
          </a>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <VerificationBadge level={source.verification} />
            <span className="text-[0.6875rem] text-ink-3">
              retrieved {source.retrievedAt}
              {source.catalogYear ? ` · catalog ${source.catalogYear}` : ''}
            </span>
          </div>
          {source.quote && (
            <blockquote className="mt-1 border-l-2 border-line pl-2 text-[0.6875rem] italic leading-snug text-ink-3">
              {source.quote}
            </blockquote>
          )}
        </li>
      ))}
    </ul>
  );
}
