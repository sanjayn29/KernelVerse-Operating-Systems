import type { Playback } from './usePlayback';

/** The most recently interacted theater receives global keyboard shortcuts (presentation mode). */
let active: { pb: Playback; fullscreen: () => void } | null = null;

export const setActiveTheater = (t: { pb: Playback; fullscreen: () => void } | null) => {
  active = t;
};
export const getActiveTheater = () => active;
