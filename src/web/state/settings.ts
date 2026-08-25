import { useCallback, useEffect, useState } from 'react';

export type ThemeMode = 'light' | 'dark' | 'system';
export type Density = 'compact' | 'cozy' | 'spacious';
export type Corners = 'sharp' | 'default' | 'round';
export type FontChoice = 'sans' | 'serif' | 'mono';
export type PlanView = 'timeline' | 'board' | 'table';
export type ColorBy = 'requirement' | 'subject' | 'workload' | 'interest' | 'none';

export interface Settings {
  theme: ThemeMode;
  accent: string;
  density: Density;
  corners: Corners;
  font: FontChoice;
  fontScale: number;
  reduceMotion: boolean;
  planView: PlanView;
  colorBy: ColorBy;
  showReasons: boolean;
  showCredits: boolean;
  showWorkload: boolean;
  showSources: boolean;
  showUnverifiedBanner: boolean;
  sidebarOpen: boolean;
  compactCards: boolean;
  panels: { progress: boolean; workload: boolean; requirements: boolean; whatIf: boolean };
}

export const ACCENTS = [
  { id: 'crimson', label: 'IU Crimson' },
  { id: 'blue', label: 'Blue' },
  { id: 'teal', label: 'Teal' },
  { id: 'violet', label: 'Violet' },
  { id: 'amber', label: 'Amber' },
  { id: 'forest', label: 'Forest' },
  { id: 'rose', label: 'Rose' },
  { id: 'slate', label: 'Slate' },
] as const;

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  accent: 'crimson',
  density: 'cozy',
  corners: 'default',
  font: 'sans',
  fontScale: 16,
  reduceMotion: false,
  planView: 'timeline',
  colorBy: 'requirement',
  showReasons: true,
  showCredits: true,
  showWorkload: true,
  showSources: true,
  showUnverifiedBanner: true,
  sidebarOpen: true,
  compactCards: false,
  panels: { progress: true, workload: true, requirements: true, whatIf: true },
};

const KEY = 'coursefinder.settings.v1';

function read(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<Settings>;
    return { ...DEFAULT_SETTINGS, ...parsed, panels: { ...DEFAULT_SETTINGS.panels, ...parsed.panels } };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

/**
 * The theme stamp a host page put on <html> before we booted. When CourseFinder
 * is embedded somewhere that manages its own light/dark state, "System" means
 * "follow the host", not "ignore the host and read the OS".
 */
const hostTheme = typeof document === 'undefined' ? null : document.documentElement.getAttribute('data-theme');

export function applySettings(settings: Settings): void {
  const root = document.documentElement;
  if (settings.theme === 'system') {
    if (hostTheme) root.setAttribute('data-theme', hostTheme);
    else root.removeAttribute('data-theme');
  } else {
    root.setAttribute('data-theme', settings.theme);
  }
  root.dataset.accent = settings.accent;
  root.dataset.density = settings.density;
  root.dataset.corners = settings.corners;
  root.dataset.font = settings.font;
  root.dataset.motion = settings.reduceMotion ? 'reduced' : 'full';
  root.style.setProperty('--root-font-size', `${settings.fontScale}px`);
}

export function useSettings() {
  const [settings, setSettings] = useState<Settings>(read);

  useEffect(() => {
    applySettings(settings);
    try {
      localStorage.setItem(KEY, JSON.stringify(settings));
    } catch {
      /* storage can be unavailable; the UI still works, it just will not persist */
    }
  }, [settings]);

  const update = useCallback((patch: Partial<Settings>) => {
    setSettings((current) => ({ ...current, ...patch }));
  }, []);

  const reset = useCallback(() => setSettings(DEFAULT_SETTINGS), []);

  return { settings, update, reset, setSettings };
}
