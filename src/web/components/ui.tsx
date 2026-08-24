import type { ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, CircleAlert, Info } from 'lucide-react';
import type { Verification } from '@core/types';

export function SectionCard({
  title,
  subtitle,
  actions,
  children,
  collapsed,
  onToggle,
  className = '',
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  collapsed?: boolean;
  onToggle?: () => void;
  className?: string;
}) {
  return (
    <section className={`card ${className}`}>
      <header className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            {onToggle && (
              <button
                type="button"
                className="btn btn-ghost !p-1"
                onClick={onToggle}
                aria-expanded={!collapsed}
                aria-label={collapsed ? `Expand ${title}` : `Collapse ${title}`}
              >
                <ChevronDown
                  size={15}
                  style={{ transform: collapsed ? 'rotate(-90deg)' : 'none', transition: 'transform 140ms ease' }}
                />
              </button>
            )}
            <h2 className="truncate text-sm font-semibold text-ink-1">{title}</h2>
          </div>
          {subtitle && <p className="mt-0.5 text-xs text-ink-3">{subtitle}</p>}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-1.5">{actions}</div>}
      </header>
      {!collapsed && <div className="pad">{children}</div>}
    </section>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string; title?: string }[];
  onChange: (value: T) => void;
  label?: string;
}) {
  return (
    <div>
      {label && <span className="label">{label}</span>}
      <div
        role="radiogroup"
        aria-label={label}
        className="inline-flex w-full rounded-[var(--radius-sm)] border border-line bg-surface-2 p-0.5"
      >
        {options.map((option) => {
          const active = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={active}
              title={option.title}
              onClick={() => onChange(option.value)}
              className="flex-1 whitespace-nowrap rounded-[calc(var(--radius-sm)-2px)] px-2 py-1 text-xs font-medium transition-colors"
              style={{
                background: active ? 'var(--accent)' : 'transparent',
                color: active ? 'var(--accent-ink)' : 'var(--ink-2)',
              }}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-3 py-1.5">
      <span className="min-w-0">
        <span className="block text-xs font-medium text-ink-1">{label}</span>
        {hint && <span className="block text-[0.6875rem] leading-snug text-ink-3">{hint}</span>}
      </span>
      <input
        type="checkbox"
        className="mt-0.5 h-4 w-4 shrink-0"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
    </label>
  );
}

export function SliderField({
  label,
  value,
  min,
  max,
  step = 1,
  suffix,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (value: number) => void;
}) {
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between">
        <span className="label !mb-0">{label}</span>
        <span className="tabular text-xs font-semibold text-ink-1">
          {value}
          {suffix}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  );
}

/**
 * Verification is the honesty surface of this product: it says how much we
 * actually know about a requirement. It is always an icon plus a word — never
 * colour alone.
 */
export function VerificationBadge({ level, compact }: { level: Verification; compact?: boolean }) {
  const map: Record<Verification, { icon: ReactNode; text: string; color: string; title: string }> = {
    'source-quoted': {
      icon: <CheckCircle2 size={12} />,
      text: 'Verified',
      color: 'var(--status-good)',
      title: 'Parsed directly from the cited IU page by the ingest pipeline.',
    },
    'search-corroborated': {
      icon: <Info size={12} />,
      text: 'Corroborated',
      color: 'var(--status-serious)',
      title: 'Seen in indexed content from the cited IU page, but the page was not parsed end to end.',
    },
    'needs-verification': {
      icon: <AlertTriangle size={12} />,
      text: 'Needs verification',
      color: 'var(--status-critical)',
      title: 'Structural placeholder. NOT confirmed against the cited IU page — check with your advisor.',
    },
  };
  const entry = map[level];
  return (
    <span className="chip" style={{ color: entry.color, borderColor: 'var(--line)' }} title={entry.title}>
      {entry.icon}
      {!compact && entry.text}
    </span>
  );
}

export function StatusNote({
  level,
  children,
}: {
  level: 'info' | 'warning' | 'error';
  children: ReactNode;
}) {
  const color =
    level === 'error' ? 'var(--status-critical)' : level === 'warning' ? 'var(--status-serious)' : 'var(--series-1)';
  const Icon = level === 'error' ? CircleAlert : level === 'warning' ? AlertTriangle : Info;
  return (
    <div
      className="flex items-start gap-2 rounded-[var(--radius-sm)] border px-3 py-2 text-xs leading-relaxed"
      style={{ borderColor: color, background: 'var(--surface-2)', color: 'var(--ink-2)' }}
      role={level === 'error' ? 'alert' : undefined}
    >
      <Icon size={14} style={{ color, flexShrink: 0, marginTop: 1 }} />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="rounded-[var(--radius-sm)] border border-dashed border-line px-4 py-8 text-center">
      <p className="text-sm font-medium text-ink-2">{title}</p>
      {hint && <p className="mt-1 text-xs text-ink-3">{hint}</p>}
    </div>
  );
}
