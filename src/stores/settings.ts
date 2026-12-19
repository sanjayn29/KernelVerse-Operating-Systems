import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface FacultyMember {
  name: string;
  role: string;
}

export interface Showcase {
  institution: string;
  department: string;
  course: string;
  faculty: FacultyMember[];
  credits: string;
}

interface SettingsState {
  theme: 'dark' | 'light';
  sidebarCollapsed: boolean;
  presentation: boolean;
  reduceMotion: 'system' | 'always';
  narration: boolean;
  defaultSpeed: number;
  revealAnswers: boolean;
  showcase: Showcase;
  setTheme: (t: 'dark' | 'light') => void;
  toggleTheme: () => void;
  toggleSidebar: () => void;
  setPresentation: (v: boolean) => void;
  set: (patch: Partial<Omit<SettingsState, 'set'>>) => void;
}

export const EMPTY_SHOWCASE: Showcase = { institution: '', department: '', course: '', faculty: [], credits: '' };

export const useSettings = create<SettingsState>()(
  persist(
    (set, get) => ({
      theme: 'dark',
      sidebarCollapsed: false,
      presentation: false,
      reduceMotion: 'system',
      narration: false,
      defaultSpeed: 1,
      revealAnswers: true,
      showcase: EMPTY_SHOWCASE,
      setTheme: (theme) => set({ theme }),
      toggleTheme: () => set({ theme: get().theme === 'dark' ? 'light' : 'dark' }),
      toggleSidebar: () => set({ sidebarCollapsed: !get().sidebarCollapsed }),
      setPresentation: (presentation) => set({ presentation }),
      set: (patch) => set(patch),
    }),
    { name: 'kv-settings', version: 1, partialize: (s) => ({ ...s, presentation: false }) },
  ),
);

export function prefersReducedMotion(): boolean {
  if (useSettings.getState().reduceMotion === 'always') return true;
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}
