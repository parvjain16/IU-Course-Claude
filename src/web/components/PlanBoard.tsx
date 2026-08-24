import { useMemo, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { AlertTriangle, CalendarClock, GripVertical, Info, Pin, Ban, CircleCheck } from 'lucide-react';
import type { Plan, PlannedCourse, PlannedTerm, StudentProfile, TermRef } from '@core/types';
import { termLabel } from '@core/terms';
import type { ColorBy, Settings } from '../state/settings';
import { courseIndex } from '../lib/engine';
import { EmptyState } from './ui';

/* ------------------------------------------------------------- colouring */

const SUBJECT_SLOTS = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)', 'var(--series-5)'];

export function courseAccent(course: PlannedCourse, colorBy: ColorBy): string {
  if (colorBy === 'none') return 'var(--surface-3)';
  if (colorBy === 'interest') return course.interestMatch > 0 ? 'var(--series-3)' : 'var(--surface-3)';
  if (colorBy === 'workload') {
    const ramp = ['var(--seq-250)', 'var(--seq-250)', 'var(--seq-350)', 'var(--seq-450)', 'var(--seq-550)', 'var(--seq-650)'];
    return ramp[Math.min(course.workloadIndex, 5)];
  }
  if (colorBy === 'subject') {
    const subject = course.courseId.split('-')[0];
    let hash = 0;
    for (const ch of subject) hash = (hash * 31 + ch.charCodeAt(0)) % 997;
    return SUBJECT_SLOTS[hash % SUBJECT_SLOTS.length];
  }
  const pool = course.satisfies[0]?.pool ?? '';
  if (pool.startsWith('minor')) return 'var(--series-5)';
  if (pool === 'gened' || pool === 'case') return 'var(--series-3)';
  if (pool === 'specialization' || pool === 'cognate') return 'var(--series-2)';
  if (pool === 'major') return 'var(--series-1)';
  return 'var(--surface-3)';
}

export function poolLabel(pool: string): string {
  if (pool.startsWith('minor:')) return 'Minor';
  switch (pool) {
    case 'gened':
      return 'GenEd';
    case 'major':
      return 'Major';
    case 'specialization':
      return 'Specialization';
    case 'cognate':
      return 'Cognate';
    case 'case':
      return 'CASE';
    case 'upper-division':
    case 'cs-upper':
      return 'Upper division';
    default:
      return pool;
  }
}

/* ------------------------------------------------------------ course card */

function CourseCard({
  course,
  settings,
  onSelect,
  dragHandle,
  pinned,
}: {
  course: PlannedCourse;
  settings: Settings;
  onSelect: () => void;
  dragHandle?: React.ReactNode;
  pinned?: boolean;
}) {
  const accent = courseAccent(course, settings.colorBy);
  const primaryReason = course.reasons.find((r) => r.weight > 0);
  const unverified = course.satisfies.some((s) => s.verification === 'needs-verification');

  return (
    <article
      className="card group relative overflow-hidden text-left"
      style={{ borderLeft: `3px solid ${accent}` }}
    >
      <button type="button" onClick={onSelect} className="block w-full px-2.5 py-2 text-left">
        <div className="flex items-start gap-1.5">
          {dragHandle}
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-1.5">
              <span className="text-xs font-semibold text-ink-1">{course.courseId}</span>
              {settings.showCredits && (
                <span className="tabular text-[0.6875rem] text-ink-3">{course.credits} cr</span>
              )}
              {pinned && <Pin size={10} style={{ color: 'var(--accent)' }} aria-label="Pinned" />}
            </div>
            {!settings.compactCards && (
              <p className="truncate text-[0.6875rem] leading-snug text-ink-2" title={course.title}>
                {course.title}
              </p>
            )}
            {settings.showReasons && primaryReason && !settings.compactCards && (
              <p className="mt-1 line-clamp-2 text-[0.625rem] leading-snug text-ink-3">{primaryReason.text}</p>
            )}
            <div className="mt-1 flex flex-wrap items-center gap-1">
              {course.satisfies.slice(0, 2).map((slot) => (
                <span key={slot.requirementId} className="chip !px-1.5 !py-0 !text-[0.5625rem]">
                  {poolLabel(slot.pool)}
                </span>
              ))}
              {course.criticalPathDepth >= 2 && (
                <span
                  className="chip !px-1.5 !py-0 !text-[0.5625rem]"
                  style={{ color: 'var(--status-serious)' }}
                  title={`${course.criticalPathDepth} courses depend on this one`}
                >
                  critical path
                </span>
              )}
              {unverified && (
                <span
                  className="chip !px-1.5 !py-0 !text-[0.5625rem]"
                  style={{ color: 'var(--status-critical)' }}
                  title="Satisfies a requirement that has not been verified against IU sources"
                >
                  <AlertTriangle size={9} />
                  unverified
                </span>
              )}
              {course.offeringConfidence !== 'scheduled' && (
                <span
                  className="chip !px-1.5 !py-0 !text-[0.5625rem]"
                  title={
                    course.offeringConfidence === 'typical'
                      ? 'Placed from the typical offering pattern, not a confirmed section'
                      : 'No offering pattern on file for this course'
                  }
                >
                  <Info size={9} />
                  {course.offeringConfidence}
                </span>
              )}
            </div>
          </div>
        </div>
      </button>
    </article>
  );
}

function DraggableCourse(props: Parameters<typeof CourseCard>[0] & { id: string }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: props.id });
  return (
    <div ref={setNodeRef} className={isDragging ? 'dragging' : undefined}>
      <CourseCard
        {...props}
        dragHandle={
          <span
            {...attributes}
            {...listeners}
            className="mt-0.5 cursor-grab text-ink-3 opacity-0 transition-opacity group-hover:opacity-100"
            aria-label={`Drag ${props.course.courseId} to another term`}
          >
            <GripVertical size={12} />
          </span>
        }
      />
    </div>
  );
}

/* ------------------------------------------------------------ term column */

function TermColumn({
  term,
  settings,
  onSelect,
  profile,
  wide,
}: {
  term: PlannedTerm;
  settings: Settings;
  onSelect: (course: PlannedCourse) => void;
  profile: StudentProfile;
  wide?: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `term:${term.term.year}:${term.term.season}` });

  return (
    <div
      ref={setNodeRef}
      className={`flex shrink-0 flex-col ${isOver ? 'drop-target' : ''}`}
      style={{ width: wide ? '100%' : 'clamp(220px, 22vw, 280px)' }}
    >
      <header className="mb-2 flex items-baseline justify-between gap-2 border-b border-line pb-1.5">
        <div className="min-w-0">
          <h3 className="truncate text-xs font-semibold text-ink-1">{term.label}</h3>
          {settings.showWorkload && (
            <p className="text-[0.625rem] text-ink-3">
              {term.workloadLabel} · {term.workloadScore}% of a full term
            </p>
          )}
        </div>
        <span className="tabular shrink-0 text-xs font-semibold text-ink-2">{term.credits} cr</span>
      </header>

      <div className="flex flex-col gap-1.5">
        {term.courses.length === 0 && (
          <p className="rounded-[var(--radius-sm)] border border-dashed border-line px-2 py-4 text-center text-[0.6875rem] text-ink-3">
            Nothing scheduled
          </p>
        )}
        {term.courses.map((course) => (
          <DraggableCourse
            key={course.courseId}
            id={course.courseId}
            course={course}
            settings={settings}
            onSelect={() => onSelect(course)}
            pinned={profile.pinned.some((p) => p.courseId === course.courseId)}
          />
        ))}
      </div>

      {term.notes.length > 0 && (
        <p className="mt-2 text-[0.625rem] leading-snug text-ink-3">{term.notes.join(' ')}</p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------ table view */

function TableView({
  plan,
  onSelect,
  settings,
}: {
  plan: Plan;
  onSelect: (course: PlannedCourse) => void;
  settings: Settings;
}) {
  const rows = plan.terms.flatMap((term) => term.courses.map((course) => ({ term, course })));
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-line-strong text-[0.625rem] uppercase tracking-wide text-ink-3">
            <th className="py-1.5 pr-3 font-semibold">Term</th>
            <th className="py-1.5 pr-3 font-semibold">Course</th>
            <th className="py-1.5 pr-3 font-semibold">Title</th>
            <th className="py-1.5 pr-3 text-right font-semibold">Cr</th>
            <th className="py-1.5 pr-3 font-semibold">Counts toward</th>
            <th className="py-1.5 pr-3 font-semibold">Why</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ term, course }) => (
            <tr
              key={`${term.label}-${course.courseId}`}
              className="cursor-pointer border-b border-line align-top hover:bg-surface-2"
              onClick={() => onSelect(course)}
            >
              <td className="py-1.5 pr-3 whitespace-nowrap text-ink-3">{term.label}</td>
              <td className="py-1.5 pr-3 whitespace-nowrap font-semibold text-ink-1">
                <span
                  className="mr-1.5 inline-block h-2 w-2 rounded-[2px] align-middle"
                  style={{ background: courseAccent(course, settings.colorBy) }}
                  aria-hidden
                />
                {course.courseId}
              </td>
              <td className="py-1.5 pr-3 text-ink-2">{course.title}</td>
              <td className="tabular py-1.5 pr-3 text-right text-ink-2">{course.credits}</td>
              <td className="py-1.5 pr-3 text-ink-3">
                {course.satisfies.length > 0
                  ? course.satisfies.map((s) => s.requirementTitle).join('; ')
                  : 'Elective credit'}
              </td>
              <td className="py-1.5 pr-3 text-ink-3">{course.reasons[0]?.text ?? ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ------------------------------------------------------------------ board */

export function PlanBoard({
  plan,
  settings,
  profile,
  onSelect,
  onPin,
}: {
  plan: Plan;
  settings: Settings;
  profile: StudentProfile;
  onSelect: (course: PlannedCourse) => void;
  onPin: (courseId: string, term: TermRef) => void;
}) {
  const [dragging, setDragging] = useState<PlannedCourse | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  const byId = useMemo(() => {
    const map = new Map<string, PlannedCourse>();
    plan.terms.forEach((term) => term.courses.forEach((course) => map.set(course.courseId, course)));
    return map;
  }, [plan]);

  if (plan.terms.length === 0) {
    return (
      <EmptyState
        title="Nothing left to plan"
        hint="Every modelled requirement is already satisfied by the coursework you entered."
      />
    );
  }

  const handleDragStart = (event: DragStartEvent) => setDragging(byId.get(String(event.active.id)) ?? null);

  const handleDragEnd = (event: DragEndEvent) => {
    setDragging(null);
    const overId = event.over?.id;
    if (typeof overId !== 'string' || !overId.startsWith('term:')) return;
    const [, year, season] = overId.split(':');
    onPin(String(event.active.id), { year: Number(year), season: season as TermRef['season'] });
  };

  if (settings.planView === 'table') {
    return <TableView plan={plan} onSelect={onSelect} settings={settings} />;
  }

  return (
    <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
      <div
        className={
          settings.planView === 'timeline'
            ? 'flex gap-4 overflow-x-auto pb-2'
            : 'grid gap-4 sm:grid-cols-2 xl:grid-cols-3'
        }
      >
        {plan.terms.map((term) => (
          <TermColumn
            key={term.label}
            term={term}
            settings={settings}
            profile={profile}
            onSelect={onSelect}
            wide={settings.planView === 'board'}
          />
        ))}
      </div>
      <DragOverlay>
        {dragging && (
          <div style={{ width: 240 }}>
            <CourseCard course={dragging} settings={settings} onSelect={() => undefined} />
          </div>
        )}
      </DragOverlay>
      <p className="mt-3 flex items-center gap-1.5 text-[0.6875rem] text-ink-3">
        <CalendarClock size={12} />
        Drag a course to another term to pin it there. The planner re-runs and tells you if the move breaks a
        prerequisite.
      </p>
    </DndContext>
  );
}

export { CourseCard };
export const Icons = { Ban, CircleCheck };
