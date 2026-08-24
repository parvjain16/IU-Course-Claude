import { useMemo, useRef, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import { searchCourses } from '../lib/engine';
import type { Course } from '@core/types';

export function CoursePicker({
  onPick,
  placeholder = 'Search by code, title or topic…',
  exclude = [],
}: {
  onPick: (course: Course) => void;
  placeholder?: string;
  exclude?: string[];
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const excludeSet = useMemo(() => new Set(exclude), [exclude]);
  const results = useMemo(
    () => searchCourses(query).filter((c) => !excludeSet.has(c.id)).slice(0, 12),
    [query, excludeSet],
  );
  const inputRef = useRef<HTMLInputElement>(null);

  const choose = (course: Course) => {
    onPick(course);
    setQuery('');
    setOpen(false);
    inputRef.current?.focus();
  };

  return (
    <div className="relative">
      <div className="relative">
        <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
        <input
          ref={inputRef}
          className="field !pl-8"
          value={query}
          placeholder={placeholder}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
            setHighlight(0);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 150)}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              setHighlight((h) => Math.min(h + 1, results.length - 1));
            } else if (event.key === 'ArrowUp') {
              event.preventDefault();
              setHighlight((h) => Math.max(h - 1, 0));
            } else if (event.key === 'Enter' && results[highlight]) {
              event.preventDefault();
              choose(results[highlight]);
            } else if (event.key === 'Escape') {
              setOpen(false);
            }
          }}
          aria-label={placeholder}
          aria-expanded={open}
          role="combobox"
          aria-controls="course-picker-results"
        />
        {query && (
          <button
            type="button"
            className="btn btn-ghost !absolute right-1 top-1/2 !-translate-y-1/2 !p-1"
            onClick={() => setQuery('')}
            aria-label="Clear search"
          >
            <X size={13} />
          </button>
        )}
      </div>

      {open && results.length > 0 && (
        <ul
          id="course-picker-results"
          role="listbox"
          className="card absolute z-30 mt-1 max-h-72 w-full overflow-y-auto p-1"
          style={{ boxShadow: 'var(--shadow-2)' }}
        >
          {results.map((course, index) => (
            <li key={course.id}>
              <button
                type="button"
                role="option"
                aria-selected={index === highlight}
                className="flex w-full items-start gap-2 rounded-[var(--radius-sm)] px-2 py-1.5 text-left"
                style={{ background: index === highlight ? 'var(--surface-2)' : 'transparent' }}
                onMouseEnter={() => setHighlight(index)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(course)}
              >
                <Plus size={13} className="mt-0.5 shrink-0 text-ink-3" />
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-ink-1">{course.id}</span>
                  <span className="block truncate text-[0.6875rem] text-ink-3">
                    {course.title} · {course.credits} cr
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
