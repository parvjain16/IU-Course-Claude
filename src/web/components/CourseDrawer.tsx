import { useEffect } from 'react';
import { Ban, ExternalLink, Pin, X } from 'lucide-react';
import type { PlannedCourse, StudentProfile } from '@core/types';
import { courseIndex } from '../lib/engine';
import { describePrereq } from '@core/prereq';
import { VerificationBadge } from './ui';

export function CourseDrawer({
  course,
  profile,
  onClose,
  onExclude,
  onUnpin,
}: {
  course: PlannedCourse | null;
  profile: StudentProfile;
  onClose: () => void;
  onExclude: (courseId: string) => void;
  onUnpin: (courseId: string) => void;
}) {
  useEffect(() => {
    if (!course) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [course, onClose]);

  if (!course) return null;
  const detail = courseIndex.get(course.courseId);
  const pinned = profile.pinned.find((p) => p.courseId === course.courseId);

  return (
    <>
      <button
        type="button"
        className="fixed inset-0 z-30 cursor-default bg-black/20"
        onClick={onClose}
        aria-label="Close course details"
        tabIndex={-1}
      />
      <aside
        className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col border-l border-line bg-surface-1 shadow-[var(--shadow-2)]"
        role="dialog"
        aria-modal="true"
        aria-label={`${course.courseId} details`}
      >
        <header className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-ink-1">{course.courseId}</h2>
            <p className="text-xs text-ink-2">{course.title}</p>
            <p className="tabular mt-0.5 text-[0.6875rem] text-ink-3">
              {course.credits} credit hours · workload weight {course.workloadIndex}/5
            </p>
          </div>
          <button type="button" className="btn btn-ghost !p-1.5" onClick={onClose} aria-label="Close details">
            <X size={15} />
          </button>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {detail?.description && (
            <p className="text-xs leading-relaxed text-ink-2">{detail.description}</p>
          )}

          <section>
            <h3 className="label">Why this course is here</h3>
            <ul className="space-y-1.5">
              {course.reasons.map((reason, index) => (
                <li key={`${reason.code}-${index}`} className="flex gap-2 text-xs leading-relaxed text-ink-2">
                  <span
                    className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{
                      background:
                        reason.code === 'UNVERIFIED_REQUIREMENT'
                          ? 'var(--status-critical)'
                          : reason.weight > 25
                            ? 'var(--series-1)'
                            : 'var(--surface-3)',
                    }}
                    aria-hidden
                  />
                  <span>{reason.text}</span>
                </li>
              ))}
            </ul>
          </section>

          {course.satisfies.length > 0 && (
            <section>
              <h3 className="label">Requirements it satisfies</h3>
              <ul className="space-y-1.5">
                {course.satisfies.map((slot) => (
                  <li key={slot.requirementId} className="flex flex-wrap items-start justify-between gap-1.5">
                    <span className="min-w-0 flex-1 text-xs text-ink-2">{slot.requirementTitle}</span>
                    <VerificationBadge level={slot.verification} />
                  </li>
                ))}
              </ul>
            </section>
          )}

          {detail && (
            <section>
              <h3 className="label">Prerequisites</h3>
              <p className="text-xs text-ink-2">{describePrereq(detail.prereq)}</p>
              {detail.coreq.op !== 'none' && (
                <p className="mt-1 text-xs text-ink-2">Corequisite: {describePrereq(detail.coreq)}</p>
              )}
            </section>
          )}

          {course.unlocks.length > 0 && (
            <section>
              <h3 className="label">Unlocks in this plan</h3>
              <div className="flex flex-wrap gap-1.5">
                {course.unlocks.map((id) => (
                  <span key={id} className="chip">
                    {id}
                  </span>
                ))}
              </div>
            </section>
          )}

          {detail && (
            <section>
              <h3 className="label">Offering</h3>
              <p className="text-xs text-ink-2">
                {detail.typicalTerms.length > 0
                  ? `Typically offered ${detail.typicalTerms.join(', ')}.`
                  : 'No offering pattern on file.'}{' '}
                {course.offeringConfidence === 'scheduled'
                  ? 'Confirmed against ingested IU schedule data for this term.'
                  : 'Not confirmed against a live section — check the Schedule of Classes.'}
              </p>
            </section>
          )}

          {detail && (
            <section>
              <h3 className="label">Source</h3>
              <a
                className="inline-flex items-center gap-1.5 text-xs underline"
                style={{ color: 'var(--accent)' }}
                href={detail.source.url}
                target="_blank"
                rel="noreferrer noopener"
              >
                {detail.source.label}
                <ExternalLink size={11} />
              </a>
              <div className="mt-1.5 flex items-center gap-2">
                <VerificationBadge level={detail.source.verification} />
                <span className="text-[0.6875rem] text-ink-3">retrieved {detail.source.retrievedAt}</span>
              </div>
              {detail.source.quote && (
                <blockquote className="mt-2 border-l-2 border-line pl-2 text-[0.6875rem] italic leading-snug text-ink-3">
                  {detail.source.quote}
                </blockquote>
              )}
            </section>
          )}
        </div>

        <footer className="flex gap-2 border-t border-line px-4 py-3">
          {pinned ? (
            <button type="button" className="btn flex-1" onClick={() => onUnpin(course.courseId)}>
              <Pin size={13} /> Unpin from term
            </button>
          ) : (
            <span className="flex-1 text-[0.6875rem] leading-snug text-ink-3">
              Drag this card onto another term to pin it there.
            </span>
          )}
          <button
            type="button"
            className="btn"
            onClick={() => {
              onExclude(course.courseId);
              onClose();
            }}
          >
            <Ban size={13} /> Never schedule
          </button>
        </footer>
      </aside>
    </>
  );
}
