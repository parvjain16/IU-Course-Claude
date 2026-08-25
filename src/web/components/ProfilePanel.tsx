import { useMemo, useState } from 'react';
import { GraduationCap, Sparkles, Trash2, X } from 'lucide-react';
import { dataset, allTopics, courseIndex } from '../lib/engine';
import { CoursePicker } from './CoursePicker';
import { Segmented, SliderField } from './ui';
import { termLabel } from '@core/terms';
import type { StudentProfile, TermRef, TermSeason } from '@core/types';

const GRADES = ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'D-', 'P', 'F'];
const SEASONS: TermSeason[] = ['Spring', 'Summer', 'Fall'];

function TermSelect({
  value,
  onChange,
  label,
  years,
}: {
  value: TermRef;
  onChange: (term: TermRef) => void;
  label: string;
  years: number[];
}) {
  return (
    <div>
      <span className="label">{label}</span>
      <div className="flex gap-1.5">
        <select
          className="field"
          value={value.season}
          aria-label={`${label} season`}
          onChange={(event) => onChange({ ...value, season: event.target.value as TermSeason })}
        >
          {SEASONS.map((season) => (
            <option key={season} value={season}>
              {season}
            </option>
          ))}
        </select>
        <select
          className="field"
          value={value.year}
          aria-label={`${label} year`}
          onChange={(event) => onChange({ ...value, year: Number(event.target.value) })}
        >
          {years.map((year) => (
            <option key={year} value={year}>
              {year}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

export function ProfilePanel({
  profile,
  update,
}: {
  profile: StudentProfile;
  update: (patch: Partial<StudentProfile>) => void;
}) {
  const [interestDraft, setInterestDraft] = useState('');
  const program = dataset.programs.find((p) => p.id === profile.programId);
  const years = useMemo(() => {
    const base = new Date().getFullYear();
    return Array.from({ length: 10 }, (_, i) => base + i - 1);
  }, []);

  const heldIds = [...profile.completed.map((c) => c.courseId), ...profile.inProgress];

  const topicSuggestions = useMemo(() => {
    const q = interestDraft.trim().toLowerCase();
    if (!q) return [];
    return allTopics
      .filter((t) => t.includes(q) && !profile.interests.includes(t))
      .slice(0, 6);
  }, [interestDraft, profile.interests]);

  const addInterest = (value: string) => {
    const clean = value.trim().toLowerCase();
    if (!clean || profile.interests.includes(clean)) return;
    update({ interests: [...profile.interests, clean] });
    setInterestDraft('');
  };

  return (
    <div className="stack">
      {/* ---------------------------------------------------------- program */}
      <div className="stack">
        <div>
          <span className="label">Your name (optional)</span>
          <input
            className="field"
            value={profile.name ?? ''}
            placeholder="Only used to personalise the plan"
            onChange={(event) => update({ name: event.target.value })}
          />
        </div>

        <div>
          <span className="label">Major</span>
          <select
            className="field"
            value={profile.programId}
            onChange={(event) => {
              const next = dataset.programs.find((p) => p.id === event.target.value);
              update({ programId: event.target.value, optionId: next?.options[0]?.id });
            }}
          >
            {dataset.programs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} — {p.school.replace('Luddy School of Informatics, Computing, and Engineering', 'Luddy')}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <span className="label">Catalog year</span>
            <select
              className="field"
              value={profile.catalogYear}
              onChange={(event) => update({ catalogYear: event.target.value })}
            >
              {(program?.catalogYears ?? ['2025-2026']).map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </div>
          <div>
            <span className="label">Transfer / AP credits</span>
            <input
              className="field tabular"
              type="number"
              min={0}
              max={90}
              value={profile.additionalCredits ?? 0}
              onChange={(event) => update({ additionalCredits: Number(event.target.value) })}
            />
          </div>
        </div>

        {program && program.options.length > 0 && (
          <div>
            <span className="label">{program.optionLabel ?? 'Specialization'}</span>
            <select
              className="field"
              value={profile.optionId ?? ''}
              onChange={(event) => update({ optionId: event.target.value || undefined })}
            >
              <option value="">Not chosen yet</option>
              {program.options.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
            </select>
            {profile.optionId && (
              <p className="mt-1 text-[0.6875rem] leading-snug text-ink-3">
                {program.options.find((o) => o.id === profile.optionId)?.description}
              </p>
            )}
          </div>
        )}

        <div>
          <span className="label">Minors</span>
          <div className="flex flex-wrap gap-1.5">
            {dataset.minors.map((minor) => {
              const on = profile.minorIds.includes(minor.id);
              return (
                <button
                  key={minor.id}
                  type="button"
                  className="chip"
                  aria-pressed={on}
                  style={
                    on
                      ? { background: 'var(--accent-soft)', color: 'var(--accent)', borderColor: 'transparent' }
                      : undefined
                  }
                  onClick={() =>
                    update({
                      minorIds: on
                        ? profile.minorIds.filter((id) => id !== minor.id)
                        : [...profile.minorIds, minor.id],
                    })
                  }
                >
                  {minor.name.replace('Minor in ', '')}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <hr className="border-line" />

      {/* -------------------------------------------------------- coursework */}
      <div className="stack">
        <div>
          <span className="label">Courses completed</span>
          <CoursePicker
            exclude={heldIds}
            placeholder="Add a completed course…"
            onPick={(course) => update({ completed: [...profile.completed, { courseId: course.id, grade: 'A' }] })}
          />
          {profile.completed.length > 0 && (
            <ul className="mt-2 space-y-1">
              {profile.completed.map((entry, index) => (
                <li key={`${entry.courseId}-${index}`} className="flex items-center gap-1.5">
                  <span className="min-w-0 flex-1 truncate text-xs text-ink-1" title={courseIndex.get(entry.courseId)?.title}>
                    <span className="font-semibold">{entry.courseId}</span>
                    <span className="text-ink-3"> · {courseIndex.get(entry.courseId)?.credits ?? '?'} cr</span>
                  </span>
                  <select
                    className="field !w-auto !py-0.5 !text-[0.6875rem]"
                    value={entry.grade ?? ''}
                    aria-label={`Grade for ${entry.courseId}`}
                    onChange={(event) =>
                      update({
                        completed: profile.completed.map((c, i) =>
                          i === index ? { ...c, grade: event.target.value || undefined } : c,
                        ),
                      })
                    }
                  >
                    <option value="">—</option>
                    {GRADES.map((grade) => (
                      <option key={grade} value={grade}>
                        {grade}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn btn-ghost !p-1"
                    aria-label={`Remove ${entry.courseId}`}
                    onClick={() => update({ completed: profile.completed.filter((_, i) => i !== index) })}
                  >
                    <X size={13} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <span className="label">Currently taking</span>
          <CoursePicker
            exclude={heldIds}
            placeholder="Add a course you are taking now…"
            onPick={(course) => update({ inProgress: [...profile.inProgress, course.id] })}
          />
          {profile.inProgress.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {profile.inProgress.map((id) => (
                <span key={id} className="chip">
                  {id}
                  <button
                    type="button"
                    aria-label={`Remove ${id}`}
                    onClick={() => update({ inProgress: profile.inProgress.filter((c) => c !== id) })}
                  >
                    <X size={11} />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      <hr className="border-line" />

      {/* ------------------------------------------------------------ timing */}
      <div className="stack">
        <TermSelect
          label="First term to plan"
          value={profile.startTerm}
          years={years}
          onChange={(startTerm) => update({ startTerm })}
        />
        <TermSelect
          label="Target graduation"
          value={profile.targetGraduation}
          years={years}
          onChange={(targetGraduation) => update({ targetGraduation })}
        />
        <p className="flex items-center gap-1.5 text-[0.6875rem] text-ink-3">
          <GraduationCap size={12} />
          Planning {termLabel(profile.startTerm)} through {termLabel(profile.targetGraduation)}.
        </p>
      </div>

      <hr className="border-line" />

      {/* ------------------------------------------------------------- load */}
      <div className="stack">
        <SliderField
          label="Minimum credits per term"
          value={profile.creditsMin}
          min={3}
          max={18}
          suffix=" cr"
          onChange={(creditsMin) => update({ creditsMin })}
        />
        <SliderField
          label="Preferred credits per term"
          value={profile.creditsPreferred}
          min={3}
          max={21}
          suffix=" cr"
          onChange={(creditsPreferred) => update({ creditsPreferred })}
        />
        <SliderField
          label="Maximum credits per term"
          value={profile.creditsMax}
          min={3}
          max={21}
          suffix=" cr"
          onChange={(creditsMax) => update({ creditsMax })}
        />
        <Segmented
          label="Workload preference"
          value={profile.workloadPreference}
          onChange={(workloadPreference) => update({ workloadPreference })}
          options={[
            { value: 'light', label: 'Lighter', title: 'Keep every term well under a full load' },
            { value: 'balanced', label: 'Balanced', title: 'A normal full-time load, evenly spread' },
            { value: 'intense', label: 'Intense', title: 'Accept heavy terms to finish sooner' },
          ]}
        />
        <Segmented
          label="Summer courses"
          value={profile.summerPolicy}
          onChange={(summerPolicy) => update({ summerPolicy })}
          options={[
            { value: 'never', label: 'Never' },
            { value: 'if-needed', label: 'If needed' },
            { value: 'prefer', label: 'Prefer' },
          ]}
        />
      </div>

      <hr className="border-line" />

      {/* --------------------------------------------------------- interests */}
      <div className="stack">
        <div>
          <span className="label">Interests</span>
          <input
            className="field"
            value={interestDraft}
            placeholder="e.g. machine learning, security, design"
            onChange={(event) => setInterestDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                addInterest(interestDraft);
              }
            }}
          />
          {topicSuggestions.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {topicSuggestions.map((topic) => (
                <button key={topic} type="button" className="chip" onClick={() => addInterest(topic)}>
                  <Sparkles size={10} />
                  {topic}
                </button>
              ))}
            </div>
          )}
          {profile.interests.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {profile.interests.map((interest) => (
                <span key={interest} className="chip chip-accent">
                  {interest}
                  <button
                    type="button"
                    aria-label={`Remove ${interest}`}
                    onClick={() => update({ interests: profile.interests.filter((i) => i !== interest) })}
                  >
                    <X size={11} />
                  </button>
                </span>
              ))}
            </div>
          )}
          <p className="mt-1.5 text-[0.6875rem] leading-snug text-ink-3">
            Interests only decide which elective wins when several are equally valid. They can never change
            whether a requirement is satisfied.
          </p>
        </div>

        <div>
          <span className="label">Career goal</span>
          <input
            className="field"
            value={profile.careerGoal ?? ''}
            placeholder="e.g. backend engineer, data scientist, product design"
            onChange={(event) => update({ careerGoal: event.target.value })}
          />
        </div>
      </div>

      {(profile.pinned.length > 0 || profile.excluded.length > 0) && (
        <>
          <hr className="border-line" />
          <div className="stack">
            {profile.pinned.length > 0 && (
              <div>
                <span className="label">Pinned to a term</span>
                <div className="flex flex-wrap gap-1.5">
                  {profile.pinned.map((pin) => (
                    <span key={pin.courseId} className="chip chip-accent">
                      {pin.courseId} → {termLabel(pin.term)}
                      <button
                        type="button"
                        aria-label={`Unpin ${pin.courseId}`}
                        onClick={() =>
                          update({ pinned: profile.pinned.filter((p) => p.courseId !== pin.courseId) })
                        }
                      >
                        <X size={11} />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}
            {profile.excluded.length > 0 && (
              <div>
                <span className="label">Never schedule</span>
                <div className="flex flex-wrap gap-1.5">
                  {profile.excluded.map((id) => (
                    <span key={id} className="chip">
                      <Trash2 size={10} />
                      {id}
                      <button
                        type="button"
                        aria-label={`Allow ${id} again`}
                        onClick={() => update({ excluded: profile.excluded.filter((c) => c !== id) })}
                      >
                        <X size={11} />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
