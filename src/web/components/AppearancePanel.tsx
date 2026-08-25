import { Download, RotateCcw, Upload } from 'lucide-react';
import { ACCENTS, type Settings } from '../state/settings';
import { Segmented, SliderField, Toggle } from './ui';

export function AppearancePanel({
  settings,
  update,
  reset,
  onImport,
}: {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  reset: () => void;
  onImport: (settings: Settings) => void;
}) {
  const exportSettings = () => {
    const blob = new Blob([JSON.stringify(settings, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'coursefinder-appearance.json';
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const importSettings = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        onImport(JSON.parse(String(reader.result)) as Settings);
      } catch {
        /* ignore malformed files */
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="stack">
      <Segmented
        label="Theme"
        value={settings.theme}
        onChange={(theme) => update({ theme })}
        options={[
          { value: 'light', label: 'Light' },
          { value: 'dark', label: 'Dark' },
          { value: 'system', label: 'System' },
        ]}
      />

      <div>
        <span className="label">Accent</span>
        <div className="flex flex-wrap gap-1.5">
          {ACCENTS.map((accent) => (
            <button
              key={accent.id}
              type="button"
              className="flex items-center gap-1.5 rounded-full border px-2 py-1 text-[0.6875rem] font-medium"
              aria-pressed={settings.accent === accent.id}
              onClick={() => update({ accent: accent.id })}
              style={{
                borderColor: settings.accent === accent.id ? 'var(--accent)' : 'var(--line)',
                background: settings.accent === accent.id ? 'var(--accent-soft)' : 'var(--surface-2)',
                color: settings.accent === accent.id ? 'var(--accent)' : 'var(--ink-2)',
              }}
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                data-accent-swatch={accent.id}
                style={{ background: swatch(accent.id) }}
                aria-hidden
              />
              {accent.label}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-[0.6875rem] leading-snug text-ink-3">
          The accent styles the interface only. Chart colours come from a fixed, colour-vision-tested palette
          and are deliberately not themeable.
        </p>
      </div>

      <Segmented
        label="Density"
        value={settings.density}
        onChange={(density) => update({ density })}
        options={[
          { value: 'compact', label: 'Compact' },
          { value: 'cozy', label: 'Cozy' },
          { value: 'spacious', label: 'Spacious' },
        ]}
      />

      <Segmented
        label="Corners"
        value={settings.corners}
        onChange={(corners) => update({ corners })}
        options={[
          { value: 'sharp', label: 'Sharp' },
          { value: 'default', label: 'Default' },
          { value: 'round', label: 'Round' },
        ]}
      />

      <Segmented
        label="Typeface"
        value={settings.font}
        onChange={(font) => update({ font })}
        options={[
          { value: 'sans', label: 'Sans' },
          { value: 'serif', label: 'Serif' },
          { value: 'mono', label: 'Mono' },
        ]}
      />

      <SliderField
        label="Base text size"
        value={settings.fontScale}
        min={13}
        max={20}
        suffix="px"
        onChange={(fontScale) => update({ fontScale })}
      />

      <hr className="border-line" />

      <Segmented
        label="Plan layout"
        value={settings.planView}
        onChange={(planView) => update({ planView })}
        options={[
          { value: 'timeline', label: 'Timeline' },
          { value: 'board', label: 'Board' },
          { value: 'table', label: 'Table' },
        ]}
      />

      <Segmented
        label="Colour courses by"
        value={settings.colorBy}
        onChange={(colorBy) => update({ colorBy })}
        options={[
          { value: 'requirement', label: 'Requirement' },
          { value: 'subject', label: 'Subject' },
          { value: 'workload', label: 'Workload' },
          { value: 'interest', label: 'Interest' },
        ]}
      />

      <div>
        <span className="label">Show on course cards</span>
        <Toggle label="Reason for the recommendation" checked={settings.showReasons} onChange={(showReasons) => update({ showReasons })} />
        <Toggle label="Credit hours" checked={settings.showCredits} onChange={(showCredits) => update({ showCredits })} />
        <Toggle label="Workload per term" checked={settings.showWorkload} onChange={(showWorkload) => update({ showWorkload })} />
        <Toggle
          label="Condensed cards"
          hint="Course code and credits only"
          checked={settings.compactCards}
          onChange={(compactCards) => update({ compactCards })}
        />
      </div>

      <div>
        <span className="label">Panels</span>
        <Toggle
          label="Degree progress"
          checked={settings.panels.progress}
          onChange={(value) => update({ panels: { ...settings.panels, progress: value } })}
        />
        <Toggle
          label="Workload chart"
          checked={settings.panels.workload}
          onChange={(value) => update({ panels: { ...settings.panels, workload: value } })}
        />
        <Toggle
          label="Requirement audit"
          checked={settings.panels.requirements}
          onChange={(value) => update({ panels: { ...settings.panels, requirements: value } })}
        />
        <Toggle
          label="What If?"
          checked={settings.panels.whatIf}
          onChange={(value) => update({ panels: { ...settings.panels, whatIf: value } })}
        />
        <Toggle label="Sources" checked={settings.showSources} onChange={(showSources) => update({ showSources })} />
        <Toggle
          label="Data-confidence banner"
          hint="Keep this on unless you have verified the dataset yourself"
          checked={settings.showUnverifiedBanner}
          onChange={(showUnverifiedBanner) => update({ showUnverifiedBanner })}
        />
      </div>

      <Toggle
        label="Reduce motion"
        hint="Removes transitions and animation"
        checked={settings.reduceMotion}
        onChange={(reduceMotion) => update({ reduceMotion })}
      />

      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn" onClick={exportSettings}>
          <Download size={13} /> Export
        </button>
        <label className="btn cursor-pointer">
          <Upload size={13} /> Import
          <input
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) importSettings(file);
            }}
          />
        </label>
        <button type="button" className="btn" onClick={reset}>
          <RotateCcw size={13} /> Reset
        </button>
      </div>
    </div>
  );
}

function swatch(id: string): string {
  const map: Record<string, string> = {
    crimson: '#990000',
    blue: '#1c5cab',
    teal: '#0f766e',
    violet: '#4a3aa7',
    amber: '#a35a00',
    forest: '#1f6b34',
    rose: '#a82352',
    slate: '#3f4650',
  };
  return map[id] ?? '#990000';
}
