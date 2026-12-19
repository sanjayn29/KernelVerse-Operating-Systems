import { create } from 'zustand';
import type { ModuleId } from '@/content/modules';

/** Context that simulators publish so KernelGuide can explain what is on screen. */
export interface GuideContext {
  module: ModuleId | null;
  simulation?: string;
  stepDecision?: string;
  stepExplanation?: string;
  /** Simulation-specific facts used by deterministic "why" answers */
  facts?: Record<string, string | number | boolean | null>;
}

interface GuideState {
  open: boolean;
  context: GuideContext;
  setOpen: (v: boolean) => void;
  setModule: (m: ModuleId | null) => void;
  publish: (c: Partial<GuideContext>) => void;
}

export const useGuide = create<GuideState>()((set, get) => ({
  open: false,
  context: { module: null },
  setOpen: (open) => set({ open }),
  setModule: (module) => set({ context: { module } }),
  publish: (c) => set({ context: { ...get().context, ...c, facts: { ...(get().context.facts ?? {}), ...(c.facts ?? {}) } } }),
}));
