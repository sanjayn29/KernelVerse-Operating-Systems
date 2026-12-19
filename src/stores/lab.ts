import { create } from 'zustand';

/** Tracks which simulations are currently animating, for the top-bar "Lab status". */
interface LabState {
  running: Record<string, boolean>;
  setRunning: (id: string, v: boolean) => void;
}

export const useLab = create<LabState>()((set, get) => ({
  running: {},
  setRunning: (id, v) => {
    if (!!get().running[id] === v) return;
    const next = { ...get().running };
    if (v) next[id] = true;
    else delete next[id];
    set({ running: next });
  },
}));
