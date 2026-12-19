import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { MODULES, STAGES, type ModuleId, type StageId } from '@/content/modules';
import { dateKey } from '@/utils/format';

export interface AssessmentRecord {
  id: string;
  kind: 'topic' | 'final' | 'custom';
  title: string;
  modules: ModuleId[];
  date: number;
  score: number;
  total: number;
  durationSec: number;
  perTopic: Record<string, { correct: number; total: number }>;
  answers: { qid: string; correct: boolean }[];
}

export interface SavedConfig {
  id: string;
  name: string;
  kind: string;
  data: unknown;
  savedAt: number;
}

interface ProgressState {
  stages: Partial<Record<ModuleId, StageId[]>>;
  experiments: Record<string, { runs: number; last: number }>;
  visits: { path: string; title: string; at: number }[];
  dailySeconds: Record<string, number>;
  totalSeconds: number;
  assessments: AssessmentRecord[];
  configs: SavedConfig[];
  playgroundCommands: number;
  guideQuestions: number;
  completeStage: (m: ModuleId, s: StageId) => void;
  recordExperiment: (key: string) => void;
  recordVisit: (path: string, title: string) => void;
  addSeconds: (n: number) => void;
  addAssessment: (r: AssessmentRecord) => void;
  saveConfig: (c: Omit<SavedConfig, 'id' | 'savedAt'>) => void;
  deleteConfig: (id: string) => void;
  bump: (k: 'playgroundCommands' | 'guideQuestions') => void;
  importProgress: (data: unknown) => boolean;
  reset: () => void;
}

const initial = {
  stages: {},
  experiments: {},
  visits: [],
  dailySeconds: {},
  totalSeconds: 0,
  assessments: [],
  configs: [],
  playgroundCommands: 0,
  guideQuestions: 0,
};

export const useProgress = create<ProgressState>()(
  persist(
    (set, get) => ({
      ...initial,
      completeStage: (m, s) => {
        const cur = get().stages[m] ?? [];
        if (cur.includes(s)) return;
        set({ stages: { ...get().stages, [m]: [...cur, s] } });
      },
      recordExperiment: (key) => {
        const e = get().experiments[key];
        set({ experiments: { ...get().experiments, [key]: { runs: (e?.runs ?? 0) + 1, last: Date.now() } } });
      },
      recordVisit: (path, title) => {
        const visits = [{ path, title, at: Date.now() }, ...get().visits.filter((v) => v.path !== path)].slice(0, 30);
        set({ visits });
      },
      addSeconds: (n) => {
        const k = dateKey();
        set({ totalSeconds: get().totalSeconds + n, dailySeconds: { ...get().dailySeconds, [k]: (get().dailySeconds[k] ?? 0) + n } });
      },
      addAssessment: (r) => set({ assessments: [...get().assessments, r].slice(-200) }),
      saveConfig: (c) => set({ configs: [{ ...c, id: `cfg-${Date.now()}`, savedAt: Date.now() }, ...get().configs].slice(0, 100) }),
      deleteConfig: (id) => set({ configs: get().configs.filter((c) => c.id !== id) }),
      bump: (k) => set({ [k]: get()[k] + 1 } as Partial<ProgressState>),
      importProgress: (data) => {
        if (!data || typeof data !== 'object') return false;
        const d = data as Partial<typeof initial>;
        if (typeof d.stages !== 'object' || !Array.isArray(d.assessments)) return false;
        set({ ...initial, ...d });
        return true;
      },
      reset: () => set({ ...initial }),
    }),
    { name: 'kv-progress', version: 1 },
  ),
);

/* ───────── Derived selectors (pure, testable) ───────── */

type P = Pick<ProgressState, 'stages' | 'experiments' | 'dailySeconds' | 'assessments' | 'playgroundCommands' | 'totalSeconds'>;

export const moduleProgress = (p: P, m: ModuleId): number => (p.stages[m]?.length ?? 0) / STAGES.length;
export const isModuleComplete = (p: P, m: ModuleId): boolean => (p.stages[m]?.length ?? 0) >= STAGES.length;
export const overallProgress = (p: P): number => MODULES.reduce((a, m) => a + moduleProgress(p, m.id), 0) / MODULES.length;
export const completedModules = (p: P): ModuleId[] => MODULES.filter((m) => isModuleComplete(p, m.id)).map((m) => m.id);
export const experimentsRun = (p: P): number => Object.keys(p.experiments).length;

export function streak(p: P, today = new Date()): number {
  let n = 0;
  const d = new Date(today);
  // today counts if active; otherwise streak continues from yesterday
  if (!(p.dailySeconds[dateKey(d)] > 0)) d.setDate(d.getDate() - 1);
  while (p.dailySeconds[dateKey(d)] > 0) {
    n += 1;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

export function bestScore(p: P, title: string): number | null {
  const rs = p.assessments.filter((a) => a.title === title);
  return rs.length ? Math.max(...rs.map((r) => r.score / r.total)) : null;
}

export function topicScore(p: P, m: ModuleId): number | null {
  let c = 0;
  let t = 0;
  for (const a of p.assessments) {
    const s = a.perTopic[m];
    if (s) {
      c += s.correct;
      t += s.total;
    }
  }
  return t ? c / t : null;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  criteria: string;
  unlocked: (p: P) => boolean;
  progress: (p: P) => number;
}

const modulesDone = (p: P, ids: ModuleId[]) => ids.filter((m) => isModuleComplete(p, m)).length / ids.length;

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'kernel-explorer', title: 'Kernel Explorer', description: 'Understood how the OS boots, traps and serves system calls.', criteria: 'Complete all six stages of Module 01.', unlocked: (p) => isModuleComplete(p, 'fundamentals'), progress: (p) => moduleProgress(p, 'fundamentals') },
  { id: 'process-architect', title: 'Process Architect', description: 'Mastered the process lifecycle and context switching.', criteria: 'Complete all six stages of Module 02.', unlocked: (p) => isModuleComplete(p, 'processes'), progress: (p) => moduleProgress(p, 'processes') },
  { id: 'scheduling-master', title: 'Scheduling Master', description: 'Can predict any scheduler’s Gantt chart.', criteria: 'Complete Module 03 and score ≥ 80% on CPU-scheduling questions.', unlocked: (p) => isModuleComplete(p, 'scheduling') && (topicScore(p, 'scheduling') ?? 0) >= 0.8, progress: (p) => (moduleProgress(p, 'scheduling') + Math.min(1, (topicScore(p, 'scheduling') ?? 0) / 0.8)) / 2 },
  { id: 'thread-controller', title: 'Thread Controller', description: 'Tamed threads, races and semaphores.', criteria: 'Complete Modules 04 and 05.', unlocked: (p) => modulesDone(p, ['threads', 'synchronization']) === 1, progress: (p) => (moduleProgress(p, 'threads') + moduleProgress(p, 'synchronization')) / 2 },
  { id: 'deadlock-detective', title: 'Deadlock Detective', description: 'Spots unsafe states before they bite.', criteria: 'Complete Module 06.', unlocked: (p) => isModuleComplete(p, 'deadlocks'), progress: (p) => moduleProgress(p, 'deadlocks') },
  { id: 'memory-architect', title: 'Memory Architect', description: 'Allocates, translates and compacts memory with confidence.', criteria: 'Complete Module 07.', unlocked: (p) => isModuleComplete(p, 'memory'), progress: (p) => moduleProgress(p, 'memory') },
  { id: 'paging-expert', title: 'Paging Expert', description: 'Knows exactly why every page fault happened.', criteria: 'Complete Module 08.', unlocked: (p) => isModuleComplete(p, 'virtual-memory'), progress: (p) => moduleProgress(p, 'virtual-memory') },
  { id: 'storage-strategist', title: 'Storage Strategist', description: 'From inodes to disk arms to DMA.', criteria: 'Complete Modules 09, 10 and 11.', unlocked: (p) => modulesDone(p, ['file-systems', 'disk', 'io']) === 1, progress: (p) => (moduleProgress(p, 'file-systems') + moduleProgress(p, 'disk') + moduleProgress(p, 'io')) / 3 },
  { id: 'virtualization-engineer', title: 'Virtualization Engineer', description: 'Builds isolated worlds on shared hardware.', criteria: 'Complete Modules 12 and 13.', unlocked: (p) => modulesDone(p, ['security', 'virtualization']) === 1, progress: (p) => (moduleProgress(p, 'security') + moduleProgress(p, 'virtualization')) / 2 },
  { id: 'kernelverse-master', title: 'KernelVerse Master', description: 'Completed the entire KernelVerse journey.', criteria: 'Complete all 13 modules, score ≥ 70% on a Final Assessment and run 10 Playground commands.', unlocked: (p) => completedModules(p).length === MODULES.length && p.assessments.some((a) => a.kind === 'final' && a.score / a.total >= 0.7) && p.playgroundCommands >= 10, progress: (p) => (completedModules(p).length / MODULES.length + (p.assessments.some((a) => a.kind === 'final' && a.score / a.total >= 0.7) ? 1 : 0) + Math.min(1, p.playgroundCommands / 10)) / 3 },
];

export function recommendedNext(p: P): { module: ModuleId; stage: StageId } | null {
  for (const m of MODULES) {
    const done = p.stages[m.id] ?? [];
    const next = STAGES.find((s) => !done.includes(s.id));
    if (next) return { module: m.id, stage: next.id };
  }
  return null;
}
