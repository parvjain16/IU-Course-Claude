import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpenCheck,
  Download,
  FileDown,
  GraduationCap,
  Layers,
  Printer,
  Settings2,
  Sparkles,
  UserRound,
} from 'lucide-react';
import { buildPlan, dataset, datasetIssues } from './lib/engine';
import { saveFile } from './lib/download';
import { useProfile, sampleProfile, defaultProfile } from './state/profile';
import { useSettings, type Settings } from './state/settings';
import { ProfilePanel } from './components/ProfilePanel';
import { AppearancePanel } from './components/AppearancePanel';
import { PlanBoard } from './components/PlanBoard';
import { CourseDrawer } from './components/CourseDrawer';
import { ProgressMeter, WorkloadChart } from './components/Charts';
import { RequirementTree, SourcesList } from './components/ProgressPanel';
import { WhatIfPanel } from './components/WhatIfPanel';
import { SectionCard, Segmented, StatusNote } from './components/ui';
import { explainPlan } from '@core/narrative';
import { termLabel } from '@core/terms';
import type { PlannedCourse, TermRef } from '@core/types';

interface Narrative {
  source: 'ai' | 'deterministic';
  summary: string;
  terms: { label: string; note: string }[];
  courses: { courseId: string; why: string }[];
  advice: string[];
  note?: string;
  model?: string;
}

export default function App() {
  const { settings, update: updateSettings, reset: resetSettings, setSettings } = useSettings();
  const { profile, update: updateProfile, setProfile } = useProfile();
  const [sidebarTab, setSidebarTab] = useState<'profile' | 'appearance'>('profile');
  const [selected, setSelected] = useState<PlannedCourse | null>(null);
  const [narrative, setNarrative] = useState<Narrative | null>(null);
  const [narrating, setNarrating] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const plan = useMemo(() => buildPlan(profile), [profile]);

  useEffect(() => {
    setNarrative(null);
  }, [profile]);

  const unverified = plan.stats.unverifiedRequirementCount;
  const integrityErrors = datasetIssues.filter((i) => i.level === 'error');

  const pinCourse = useCallback(
    (courseId: string, term: TermRef) => {
      updateProfile({
        pinned: [...profile.pinned.filter((p) => p.courseId !== courseId), { courseId, term }],
      });
    },
    [profile.pinned, updateProfile],
  );

  const askForNarrative = async () => {
    setNarrating(true);
    try {
      const response = await fetch('/api/narrative', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ profile }),
      });
      if (!response.ok) throw new Error(String(response.status));
      const body = (await response.json()) as { narrative: Narrative };
      setNarrative(body.narrative);
    } catch {
      setNarrative({
        source: 'deterministic',
        summary: explainPlan(plan),
        terms: [],
        courses: [],
        advice: [],
        note: 'No planner API is attached to this page, so this explanation was written from the plan itself.',
      });
    } finally {
      setNarrating(false);
    }
  };

  const announce = (outcome: Awaited<ReturnType<typeof saveFile>>) => {
    setToast(
      outcome.status === 'saved'
        ? `Saved ${outcome.filename}`
        : outcome.status === 'declined'
          ? 'Save cancelled'
          : `Could not save the file (${outcome.reason})`,
    );
    window.setTimeout(() => setToast(null), 4000);
  };

  const exportJson = async () =>
    announce(await saveFile('coursefinder-plan.json', JSON.stringify(plan, null, 2), 'application/json'));

  const exportCsv = async () => {
    const rows = [
      ['Term', 'Course', 'Title', 'Credits', 'Counts toward', 'Why', 'Offering confidence'],
      ...plan.terms.flatMap((term) =>
        term.courses.map((course) => [
          term.label,
          course.courseId,
          course.title,
          String(course.credits),
          course.satisfies.map((s) => s.requirementTitle).join('; ') || 'Elective credit',
          course.reasons.map((r) => r.text).join(' '),
          course.offeringConfidence,
        ]),
      ),
    ];
    const csv = rows
      .map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(','))
      .join('\n');
    announce(await saveFile('coursefinder-plan.csv', csv, 'text/csv'));
  };

  return (
    <div className="min-h-screen">
      {/* ------------------------------------------------------------ header */}
      <header className="no-print sticky top-0 z-30 border-b border-line bg-surface-1/95 backdrop-blur">
        <div className="flex flex-wrap items-center gap-3 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <span
              className="flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)]"
              style={{ background: 'var(--accent)', color: 'var(--accent-ink)' }}
              aria-hidden
            >
              <GraduationCap size={16} />
            </span>
            <div className="leading-tight">
              <h1 className="text-sm font-semibold text-ink-1">CourseFinder</h1>
              <p className="text-[0.625rem] text-ink-3">IU Bloomington · course &amp; graduation planner</p>
            </div>
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            <Segmented
              value={settings.planView}
              onChange={(planView) => updateSettings({ planView })}
              options={[
                { value: 'timeline', label: 'Timeline' },
                { value: 'board', label: 'Board' },
                { value: 'table', label: 'Table' },
              ]}
            />
            <button type="button" className="btn" onClick={exportCsv} title="Download the plan as CSV">
              <FileDown size={13} /> CSV
            </button>
            <button type="button" className="btn" onClick={exportJson} title="Download the full plan as JSON">
              <Download size={13} /> JSON
            </button>
            <button type="button" className="btn" onClick={() => window.print()} title="Print or save as PDF">
              <Printer size={13} />
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => updateSettings({ sidebarOpen: !settings.sidebarOpen })}
              aria-pressed={settings.sidebarOpen}
            >
              <Settings2 size={13} /> Setup
            </button>
          </div>
        </div>
      </header>

      <div className="flex items-start">
        {/* ----------------------------------------------------------- aside */}
        {settings.sidebarOpen && (
          <aside className="no-print sticky top-[3.25rem] hidden max-h-[calc(100vh-3.25rem)] w-[22rem] shrink-0 overflow-y-auto border-r border-line bg-surface-1 lg:block">
            <div className="flex gap-1 border-b border-line px-3 py-2">
              <button
                type="button"
                className={`btn flex-1 ${sidebarTab === 'profile' ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setSidebarTab('profile')}
              >
                <UserRound size={13} /> Your details
              </button>
              <button
                type="button"
                className={`btn flex-1 ${sidebarTab === 'appearance' ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setSidebarTab('appearance')}
              >
                <Layers size={13} /> Appearance
              </button>
            </div>
            <div className="pad">
              {sidebarTab === 'profile' ? (
                <>
                  <ProfilePanel profile={profile} update={updateProfile} />
                  <div className="mt-4 flex gap-2">
                    <button type="button" className="btn flex-1" onClick={() => setProfile(sampleProfile())}>
                      Load sample
                    </button>
                    <button type="button" className="btn flex-1" onClick={() => setProfile(defaultProfile())}>
                      Clear
                    </button>
                  </div>
                </>
              ) : (
                <AppearancePanel
                  settings={settings}
                  update={updateSettings}
                  reset={resetSettings}
                  onImport={(imported: Settings) => setSettings(imported)}
                />
              )}
            </div>
          </aside>
        )}

        {/* ------------------------------------------------------------ main */}
        <main className="min-w-0 flex-1 space-y-4 px-4 py-4">
          {integrityErrors.length > 0 && (
            <StatusNote level="error">
              {integrityErrors.length} dataset integrity error(s). The plan below may be incomplete.
            </StatusNote>
          )}

          {settings.showUnverifiedBanner && unverified > 0 && (
            <StatusNote level="warning">
              <strong>{unverified} requirement{unverified === 1 ? '' : 's'} in this plan have not been verified
              against IU sources.</strong>{' '}
              This build ships a seed snapshot: course codes and the shape of each rule come from public IU
              pages, but the bulletin pages were not parsed by the ingest pipeline. Run{' '}
              <code className="rounded bg-surface-3 px-1">npm run data:refresh</code> from a machine that can
              reach bulletins.iu.edu, and confirm with your advisor before you register. Every requirement
              below carries its own source and confidence level.
            </StatusNote>
          )}

          {/* stat tiles */}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatTile
              label="Projected graduation"
              value={plan.feasibility.projectedGraduation ? termLabel(plan.feasibility.projectedGraduation) : 'Not reachable'}
              hint={
                plan.feasibility.meetsTarget
                  ? `Meets your target of ${termLabel(plan.feasibility.targetGraduation)}`
                  : `Target was ${termLabel(plan.feasibility.targetGraduation)}`
              }
              tone={plan.feasibility.meetsTarget ? 'good' : 'critical'}
            />
            <StatTile
              label="Credits still to take"
              value={`${plan.stats.totalPlannedCredits}`}
              hint={`Across ${plan.stats.termCount} term${plan.stats.termCount === 1 ? '' : 's'}, averaging ${plan.stats.averageCredits}`}
            />
            <StatTile
              label="Workload spread"
              value={`${plan.stats.workloadStdDev}`}
              hint="Lower is more evenly balanced across fall and spring"
            />
            <StatTile
              label="Matched to your interests"
              value={`${Math.round(plan.stats.interestCoverage * 100)}%`}
              hint="Share of scheduled courses touching something you named"
            />
          </div>

          {(plan.feasibility.blockers.length > 0 || plan.feasibility.suggestions.length > 0) && (
            <SectionCard title="Feasibility" subtitle="What stands between you and the target date">
              {plan.feasibility.blockers.length > 0 && (
                <ul className="mb-2 space-y-1">
                  {plan.feasibility.blockers.map((blocker) => (
                    <li key={blocker} className="flex gap-2 text-xs leading-relaxed text-ink-2">
                      <AlertTriangle size={13} className="mt-0.5 shrink-0" style={{ color: 'var(--status-critical)' }} />
                      {blocker}
                    </li>
                  ))}
                </ul>
              )}
              {plan.feasibility.suggestions.length > 0 && (
                <ul className="space-y-1">
                  {plan.feasibility.suggestions.map((suggestion) => (
                    <li key={suggestion} className="flex gap-2 text-xs leading-relaxed text-ink-2">
                      <Sparkles size={13} className="mt-0.5 shrink-0" style={{ color: 'var(--series-1)' }} />
                      {suggestion}
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>
          )}

          <SectionCard
            title="Your plan, term by term"
            subtitle={`${profile.name ? `${profile.name} · ` : ''}${dataset.programs.find((p) => p.id === profile.programId)?.name}`}
            actions={
              <button type="button" className="btn" onClick={askForNarrative} disabled={narrating}>
                <Sparkles size={13} /> {narrating ? 'Writing…' : 'Explain this plan'}
              </button>
            }
          >
            {narrative && (
              <div className="mb-4 rounded-[var(--radius-sm)] border border-line bg-surface-2 p-3">
                <p className="text-xs leading-relaxed text-ink-2">{narrative.summary}</p>
                {narrative.advice.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {narrative.advice.map((item) => (
                      <li key={item} className="flex gap-2 text-[0.6875rem] leading-relaxed text-ink-2">
                        <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full" style={{ background: 'var(--accent)' }} />
                        {item}
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-2 text-[0.625rem] text-ink-3">
                  {narrative.source === 'ai'
                    ? `Written by ${narrative.model ?? 'Claude'} from the deterministic plan. Course choices were not made by AI.`
                    : 'Generated from the plan itself, with no AI involved.'}
                  {narrative.note ? ` ${narrative.note}` : ''}
                </p>
              </div>
            )}

            <PlanBoard
              plan={plan}
              settings={settings}
              profile={profile}
              onSelect={setSelected}
              onPin={pinCourse}
            />
          </SectionCard>

          <div className="grid gap-4 xl:grid-cols-2">
            {settings.panels.progress && (
              <SectionCard title="Degree progress" subtitle={`${dataset.programs.find((p) => p.id === profile.programId)?.totalCredits} credit hours required`}>
                <ProgressMeter plan={plan} />
              </SectionCard>
            )}
            {settings.panels.workload && (
              <SectionCard title="Workload per term" subtitle="Balanced, not maximised">
                <WorkloadChart plan={plan} />
              </SectionCard>
            )}
          </div>

          {settings.panels.whatIf && (
            <SectionCard title="What if?" subtitle="Change anything; the plan is recomputed instantly">
              <WhatIfPanel baseline={plan} profile={profile} onApply={setProfile} />
            </SectionCard>
          )}

          {settings.panels.requirements && (
            <SectionCard
              title="Requirement audit"
              subtitle={`${plan.progress.unmet.length} requirement${plan.progress.unmet.length === 1 ? '' : 's'} still unmet after this plan`}
            >
              <RequirementTree plan={plan} />
            </SectionCard>
          )}

          {settings.showSources && (
            <SectionCard
              title="Sources"
              subtitle={`IU data snapshot generated ${dataset.meta.generatedAt} · catalog ${dataset.meta.catalogYear}`}
              actions={<BookOpenCheck size={14} className="text-ink-3" />}
            >
              <SourcesList plan={plan} />
              <details className="mt-4">
                <summary className="cursor-pointer text-xs font-medium text-ink-2">
                  How this dataset was built, and what it does not know
                </summary>
                <ul className="mt-2 space-y-1.5">
                  {dataset.meta.notes.map((note) => (
                    <li key={note} className="text-[0.6875rem] leading-relaxed text-ink-3">
                      {note}
                    </li>
                  ))}
                </ul>
              </details>
            </SectionCard>
          )}

          {plan.warnings.length > 0 && (
            <SectionCard title="Notes from the planner" subtitle="Everything the engine wanted you to know">
              <ul className="space-y-2">
                {plan.warnings.map((warning, index) => (
                  <li key={`${warning.code}-${index}`}>
                    <StatusNote level={warning.level}>{warning.message}</StatusNote>
                  </li>
                ))}
              </ul>
            </SectionCard>
          )}

          <footer className="pb-8 pt-2 text-[0.6875rem] leading-relaxed text-ink-3">
            CourseFinder is a planning aid, not an official degree audit. Indiana University&rsquo;s bulletins
            and your academic advisor are authoritative. Academic logic here is deterministic; AI is used only
            to write explanations.
          </footer>
        </main>
      </div>

      {toast && (
        <div
          className="no-print card fixed bottom-4 left-1/2 z-50 -translate-x-1/2 px-4 py-2 text-xs font-medium text-ink-1"
          style={{ boxShadow: 'var(--shadow-2)' }}
          role="status"
          aria-live="polite"
        >
          {toast}
        </div>
      )}

      <CourseDrawer
        course={selected}
        profile={profile}
        onClose={() => setSelected(null)}
        onExclude={(courseId) => updateProfile({ excluded: [...profile.excluded, courseId] })}
        onUnpin={(courseId) => updateProfile({ pinned: profile.pinned.filter((p) => p.courseId !== courseId) })}
      />
    </div>
  );
}

function StatTile({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: 'good' | 'critical';
}) {
  const color = tone === 'good' ? 'var(--status-good)' : tone === 'critical' ? 'var(--status-critical)' : 'var(--ink-1)';
  return (
    <div className="card pad-sm">
      <p className="label !mb-1">{label}</p>
      <p className="tabular text-lg font-semibold leading-tight" style={{ color }}>
        {value}
      </p>
      {hint && <p className="mt-0.5 text-[0.6875rem] leading-snug text-ink-3">{hint}</p>}
    </div>
  );
}

