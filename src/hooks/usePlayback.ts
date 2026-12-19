import { useCallback, useEffect, useRef, useState } from 'react';

export interface Playback {
  index: number;
  playing: boolean;
  speed: number;
  atEnd: boolean;
  play: () => void;
  pause: () => void;
  toggle: () => void;
  next: () => void;
  prev: () => void;
  seek: (i: number) => void;
  replay: () => void;
  setSpeed: (s: number) => void;
}

/**
 * Drives step-by-step playback of an execution trace.
 * The interval is derived from the speed (1× = baseMs per step).
 */
export function usePlayback(length: number, opts: { baseMs?: number; initialSpeed?: number; autoPlay?: boolean; onEnd?: () => void } = {}): Playback {
  const { baseMs = 1000, initialSpeed = 1, autoPlay = false } = opts;
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(autoPlay);
  const [speed, setSpeed] = useState(initialSpeed);
  const onEnd = useRef(opts.onEnd);
  onEnd.current = opts.onEnd;
  const last = Math.max(0, length - 1);

  // Clamp when the trace changes length (new simulation)
  const [prevLength, setPrevLength] = useState(length);
  if (prevLength !== length) {
    setPrevLength(length);
    setIndex(0);
    setPlaying(autoPlay && length > 1);
  }

  useEffect(() => {
    if (!playing) return;
    if (index >= last) {
      setPlaying(false);
      onEnd.current?.();
      return;
    }
    const id = window.setTimeout(() => {
      setIndex((i) => Math.min(last, i + 1));
    }, baseMs / speed);
    return () => window.clearTimeout(id);
  }, [playing, index, last, speed, baseMs]);

  const play = useCallback(() => {
    setIndex((i) => (i >= last ? 0 : i));
    setPlaying(length > 1);
  }, [last, length]);
  const pause = useCallback(() => setPlaying(false), []);
  const toggle = useCallback(() => (playing ? pause() : play()), [playing, pause, play]);
  const next = useCallback(() => {
    setPlaying(false);
    setIndex((i) => {
      const n = Math.min(last, i + 1);
      if (n === last && i !== last) onEnd.current?.();
      return n;
    });
  }, [last]);
  const prev = useCallback(() => {
    setPlaying(false);
    setIndex((i) => Math.max(0, i - 1));
  }, []);
  const seek = useCallback((i: number) => {
    setIndex(Math.max(0, Math.min(last, i)));
    if (i >= last) onEnd.current?.();
  }, [last]);
  const replay = useCallback(() => {
    setIndex(0);
    setPlaying(length > 1);
  }, [length]);

  return { index: Math.min(index, last), playing, speed, atEnd: index >= last, play, pause, toggle, next, prev, seek, replay, setSpeed };
}
